const {
  sequelize,
  Exam,
  ExamClassAssignment,
  ExamAttempt,
  AttemptDetail,
  ClassRoom,
  Grade,
  Teacher,
  Student,
  Subject,
  Question,
  QuestionOption,
  WalletTransaction,
  CheatLog
} = require('../models');
const { EXAM_STATUS, WALLET_TYPES } = require('../constants/examStatus');
const { emitStudentStatusUpdate, getIO } = require('../config/socket');
const {
  getExamPinConfig,
  verifyOrAcquireDeviceLock,
  getStudentRecoveryState,
  markQuestionsRecovered,
  recordStudentMistakes
} = require('../utils/examSecurityStore');
const { gradeQuestionItem, parseTrueFalseChoices } = require('../utils/questionGrader');

/**
 * Bộ sinh số giả ngẫu nhiên theo Seed (Mulberry32) & thuật toán trộn Fisher-Yates
 * Giúp mỗi học sinh (studentId + attempt started_at) nhận một bộ thứ tự câu hỏi
 * và vị trí đáp án A-B-C-D hoàn toàn khác nhau, nhưng vẫn giữ nguyên nếu F5 giữa chừng.
 */
function createSeededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  }
  return function () {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleArrayWithRng(array, rng) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatOptionsForStudent(qType, rawOptions, rng) {
  const type = qType || 'single_choice';
  if (type === 'short_answer') {
    return [];
  }
  if (type === 'true_false') {
    const tfKeys = ['a', 'b', 'c', 'd'];
    return [...(rawOptions || [])]
      .sort((a, b) => String(a.option_key || '').localeCompare(String(b.option_key || '')))
      .map((opt, idx) => ({
        id: opt.id,
        question_id: opt.question_id,
        original_option_key: opt.option_key,
        option_key: (opt.option_key || tfKeys[idx] || String.fromCharCode(97 + idx)).toLowerCase(),
        content: opt.content
      }));
  }
  const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F'];
  return shuffleArrayWithRng(rawOptions || [], rng).map((opt, optIdx) => ({
    id: opt.id,
    question_id: opt.question_id,
    original_option_key: opt.option_key,
    option_key: optionKeys[optIdx] || String.fromCharCode(65 + optIdx),
    content: opt.content
  }));
}

class StudentService {
  /**
   * Tải danh sách đề thi / đề luyện tập tương ứng với lớp học sinh được giáo viên MỞ (is_open = true)
   */
  static async getAvailableExams(studentId, classId) {
    // 1. Tìm các bài thi được giao cho lớp này và đang mở
    const assignments = await ExamClassAssignment.findAll({
      where: {
        class_id: classId,
        is_open: true
      },
      include: [
        {
          model: Exam,
          as: 'exam',
          where: { is_active: true, status: 'published' },
          include: [
            {
              model: Teacher,
              as: 'teacher',
              attributes: ['id', 'teacher_code', 'full_name']
            }
          ]
        }
      ]
    });

    if (!assignments || assignments.length === 0) {
      return [];
    }

    const examIds = assignments.map((a) => a.exam_id);

    // 2. Lấy thông tin lượt làm bài (attempts) của học sinh đối với các đề này
    const studentAttempts = await ExamAttempt.findAll({
      where: {
        student_id: studentId,
        exam_id: examIds
      }
    });

    const attemptMap = {};
    studentAttempts.forEach((attempt) => {
      attemptMap[attempt.exam_id] = attempt;
    });

    // 3. Kết hợp thông tin đề thi và trạng thái làm bài của học sinh + Cấu hình Mã PIN ca thi
    const result = assignments.map((assign) => {
      const exam = assign.exam;
      const attempt = attemptMap[exam.id];
      const pinConfig = getExamPinConfig(exam.id, classId);

      const now = new Date();
      const startDt = assign.start_time ? new Date(assign.start_time) : null;
      const endDt = assign.end_time ? new Date(assign.end_time) : null;
      let scheduleStatus = 'ongoing';
      if (endDt && now > endDt) scheduleStatus = 'ended';
      else if (startDt && now < startDt) scheduleStatus = 'upcoming';

      return {
        assignment_id: assign.id,
        exam_id: exam.id,
        code: exam.code,
        title: exam.title,
        description: exam.description,
        duration_minutes: exam.duration_minutes,
        total_questions: exam.total_questions,
        teacher: exam.teacher,
        is_open: assign.is_open,
        requires_pin: Boolean(pinConfig.isPinRequired),
        start_time: assign.start_time,
        end_time: assign.end_time,
        schedule_status: scheduleStatus,
        student_attempt: attempt
          ? {
              status: attempt.status,
              started_at: attempt.started_at,
              submitted_at: attempt.submitted_at,
              total_score: attempt.status === EXAM_STATUS.COMPLETED ? attempt.total_score : null,
              correct_answers_count:
                attempt.status === EXAM_STATUS.COMPLETED ? attempt.correct_answers_count : null,
              earned_coins: attempt.earned_coins,
              earned_points: attempt.earned_points,
              teacher_note: attempt.teacher_note || null
            }
          : {
              status: EXAM_STATUS.NOT_STARTED,
              started_at: null,
              submitted_at: null,
              total_score: null,
              correct_answers_count: null,
              earned_coins: 0,
              earned_points: 0,
              teacher_note: null
            }
      };
    });

    return result;
  }

  /**
   * Lấy đề thi để học sinh bắt đầu làm bài
   * - Kiểm tra Mã PIN của ca thi do Giáo viên cung cấp
   * - Kiểm tra Khóa 1 thiết bị duy nhất (Single-Device Anti-Proxy Lock)
   * - Đảo ngẫu nhiên câu hỏi và đáp án A-B-C-D
   */
  static async getExamForTesting(examId, studentId, classId, options = {}) {
    const { pinCode, deviceId, deviceName } = options;

    // 1. Kiểm tra đề có đang mở cho lớp của học sinh không
    const assignment = await ExamClassAssignment.findOne({
      where: {
        exam_id: examId,
        class_id: classId,
        is_open: true
      }
    });

    if (!assignment) {
      const error = new Error('Đề thi này hiện đang đóng hoặc chưa được giao cho lớp của bạn');
      error.statusCode = 403;
      throw error;
    }

    // 2. Lấy thông tin học sinh
    const student = await Student.findByPk(studentId);

    // 2.1. KIỂM TRA MÃ PIN CỦA CA THI (dùng chung cho tất cả các lớp của đề thi)
    const pinConfig = getExamPinConfig(examId, classId);
    if (pinConfig && pinConfig.isPinRequired) {
      const submittedPin = String(pinCode || '').trim();
      if (!submittedPin || submittedPin !== String(pinConfig.pinCode).trim()) {
        const error = new Error(
          !submittedPin
            ? 'Ca thi này yêu cầu nhập Mã PIN bảo mật (6 chữ số) do Giáo viên cung cấp tại phòng thi!'
            : 'Mã PIN ca thi không chính xác! Vui lòng kiểm tra lại mã PIN 6 số từ Giáo viên coi thi.'
        );
        error.statusCode = 403;
        error.code = 'INVALID_EXAM_PIN';
        throw error;
      }
    }

    // 2.2. KIỂM TRA GIỚI HẠN 1 TÀI KHOẢN TRÊN 1 THIẾT BỊ DUY NHẤT (CHỐNG LÀM HỘ BÀI TỪ BÊN NGOÀI)
    if (deviceId) {
      const lockCheck = verifyOrAcquireDeviceLock({
        studentId,
        studentCode: student ? student.student_code : `HS${studentId}`,
        studentName: student ? student.full_name : 'Học sinh',
        examId,
        classId,
        deviceId,
        deviceName: deviceName || 'Thiết bị trình duyệt'
      });

      if (!lockCheck.allowed) {
        const io = getIO();
        if (io) {
          const cheatAlert = {
            id: `device-conflict-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            examId: Number(examId),
            classId: Number(classId),
            student_id: studentId,
            student_code: student ? student.student_code : '',
            full_name: student ? student.full_name : 'Học sinh',
            reason: `🚨 CẢNH BÁO LÀM HỘ BÀI: Tài khoản đang thi trên [${lockCheck.lockedBy.deviceName}], vừa bị chặn đăng nhập làm bài từ thiết bị thứ 2 [${deviceName || 'Thiết bị lạ'}]!`,
            warningCount: 99,
            timestamp: new Date().toISOString()
          };
          if (examId && classId) {
            io.to(`exam_${examId}_class_${classId}`).to(`class_${classId}`).emit('student_cheat_warning', cheatAlert);
          } else {
            io.emit('student_cheat_warning', cheatAlert);
          }
        }

        const error = new Error(
          `Tài khoản của bạn hiện đang làm bài thi này trên một thiết bị khác (${lockCheck.lockedBy.deviceName})! Hệ thống giới hạn 1 tài khoản chỉ được thi trên 1 thiết bị duy nhất tại một thời điểm để chống làm hộ bài từ bên ngoài. Nếu bạn đổi máy tại phòng thi, vui lòng báo Giáo viên mở khóa thiết bị.`
        );
        error.statusCode = 423;
        error.code = 'DEVICE_LOCKED';
        throw error;
      }
    }

    // 3. Tìm hoặc khởi tạo lượt thi (ExamAttempt)
    let [attempt, created] = await ExamAttempt.findOrCreate({
      where: {
        exam_id: examId,
        student_id: studentId,
        class_id: classId
      },
      defaults: {
        status: EXAM_STATUS.IN_PROGRESS,
        started_at: new Date()
      }
    });

    // Nếu học sinh bắt đầu mở đề hoặc bấm "Làm lại đề thi" sau khi đã hoàn thành
    if (attempt.status === EXAM_STATUS.NOT_STARTED || attempt.status === EXAM_STATUS.COMPLETED) {
      attempt.status = EXAM_STATUS.IN_PROGRESS;
      attempt.started_at = new Date();
      await attempt.save();
    }

    // Phát tín hiệu Real-time báo giáo viên: Học sinh bắt đầu làm bài
    emitStudentStatusUpdate(examId, classId, {
      student_id: studentId,
      student_code: student ? student.student_code : '',
      full_name: student ? student.full_name : '',
      status: attempt.status,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at
    });

    // 4. Lấy câu hỏi và các phương án (ẨN cột is_correct)
    const exam = await Exam.findByPk(examId, {
      attributes: ['id', 'title', 'code', 'description', 'duration_minutes', 'total_questions', 'subject_id'],
      include: [
        {
          model: Teacher,
          as: 'teacher',
          attributes: ['id', 'full_name']
        },
        {
          model: Question,
          as: 'questions',
          attributes: ['id', 'exam_id', 'content', 'image_url', 'question_type', 'points', 'order_index'],
          include: [
            {
              model: QuestionOption,
              as: 'options',
              attributes: ['id', 'question_id', 'option_key', 'content'] // Ẩn is_correct
            }
          ]
        }
      ],
      order: [
        [{ model: Question, as: 'questions' }, 'order_index', 'ASC'],
        [{ model: Question, as: 'questions' }, { model: QuestionOption, as: 'options' }, 'option_key', 'ASC']
      ]
    });

    const examObj = exam.toJSON();

    // Nếu đề thi chưa gán câu hỏi trực tiếp, tự động kéo tất cả câu hỏi trong Ngân hàng câu hỏi của môn học đó
    if (!examObj.questions || examObj.questions.length === 0) {
      let bankWhere = {};
      if (examObj.subject_id) {
        bankWhere.subject_id = examObj.subject_id;
      }
      let bankQuestions = await Question.findAll({
        where: bankWhere,
        attributes: ['id', 'exam_id', 'content', 'image_url', 'question_type', 'points', 'order_index'],
        include: [
          {
            model: QuestionOption,
            as: 'options',
            attributes: ['id', 'question_id', 'option_key', 'content']
          }
        ],
        order: [['id', 'DESC']]
      });

      if ((!bankQuestions || bankQuestions.length === 0) && examObj.subject_id) {
        bankQuestions = await Question.findAll({
          attributes: ['id', 'exam_id', 'content', 'image_url', 'question_type', 'points', 'order_index'],
          include: [
            {
              model: QuestionOption,
              as: 'options',
              attributes: ['id', 'question_id', 'option_key', 'content']
            }
          ],
          order: [['id', 'DESC']]
        });
      }

      examObj.questions = (bankQuestions || []).map((q) => q.toJSON());
      examObj.total_questions = examObj.questions.length;
    } else {
      examObj.total_questions = examObj.questions.length;
    }

    // 5. ĐẢO NGẪU NHIÊN THỨ TỰ CÂU HỎI VÀ VỊ TRÍ ĐÁP ÁN A-B-C-D CHO TỪNG HỌC SINH
    const seedKey = `student_${studentId}_exam_${examId}_attempt_${attempt.id}_start_${
      attempt.started_at ? new Date(attempt.started_at).getTime() : Date.now()
    }`;
    const rng = createSeededRandom(seedKey);
    const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F'];

    // Trộn ngẫu nhiên danh sách câu hỏi
    const shuffledQuestions = shuffleArrayWithRng(examObj.questions || [], rng).map((q, qIdx) => {
      const qType = q.question_type || 'single_choice';
      const formattedOptions = formatOptionsForStudent(qType, q.options || [], rng);

      return {
        ...q,
        question_type: qType,
        display_order: qIdx + 1,
        options: formattedOptions
      };
    });

    const variantNumber = Math.floor(rng() * 900) + 100;
    examObj.questions = shuffledQuestions;
    examObj.is_shuffled = true;
    examObj.variant_code = `MĐ-${variantNumber}`;

    return {
      exam: examObj,
      attempt: {
        id: attempt.id,
        status: attempt.status,
        started_at: attempt.started_at,
        variant_code: examObj.variant_code
      }
    };
  }

  /**
   * Lấy lịch sử tất cả các bài thi học sinh đã nộp
   */
  static async getStudentHistory(studentId) {
    const attempts = await ExamAttempt.findAll({
      where: {
        student_id: studentId
      },
      order: [['created_at', 'DESC']],
      include: [
        {
          model: Exam,
          as: 'exam',
          attributes: ['id', 'code', 'title', 'duration_minutes', 'total_questions', 'passing_score']
        }
      ]
    });

    return attempts;
  }

  /**
   * Lấy hồ sơ học sinh kèm thông tin lớp và ví điểm/xu
   */
  static async getStudentProfile(studentId) {
    const student = await Student.findByPk(studentId, {
      include: [
        {
          model: ClassRoom,
          as: 'classroom',
          include: [
            {
              model: Grade,
              as: 'grade',
              attributes: ['id', 'name', 'code']
            }
          ]
        }
      ]
    });

    if (!student) {
      const error = new Error('Không tìm thấy học sinh');
      error.statusCode = 404;
      throw error;
    }

    return student;
  }

  /**
   * Lọc tự động các câu hỏi học sinh đã từng trả lời sai trong lịch sử
   * để tạo thành Bài luyện tập Phục hồi Kiến thức cá nhân hóa (Smart Knowledge Recovery)
   */
  static async getRecoveryQuestions(studentId) {
    const recoveryState = getStudentRecoveryState(studentId);
    const recoveredSet = new Set((recoveryState.recoveredQuestionIds || []).map(Number));

    // 1. Lấy tất cả các lượt thi của học sinh kèm AttemptDetail & Question
    const attempts = await ExamAttempt.findAll({
      where: { student_id: studentId },
      order: [['id', 'DESC']],
      include: [
        {
          model: Exam,
          as: 'exam',
          attributes: ['id', 'code', 'title', 'subject_id', 'total_questions'],
          include: [
            { model: Subject, as: 'subject', attributes: ['id', 'name', 'code'] },
            {
              model: Question,
              as: 'questions',
              include: [{ model: QuestionOption, as: 'options' }]
            }
          ]
        },
        {
          model: AttemptDetail,
          as: 'details',
          include: [
            {
              model: Question,
              as: 'question',
              include: [
                { model: QuestionOption, as: 'options' },
                { model: Subject, as: 'subject', attributes: ['id', 'name', 'code'] }
              ]
            },
            {
              model: QuestionOption,
              as: 'selected_option'
            }
          ]
        }
      ]
    });

    const mistakeMap = new Map();

    // 2. Quét toàn bộ AttemptDetail có is_correct = false
    attempts.forEach((att) => {
      const examTitle = att.exam ? att.exam.title : 'Đề kiểm tra';
      const examCode = att.exam ? att.exam.code : 'DE_THI';
      const subjectName = att.exam?.subject?.name || 'Toán học';

      if (Array.isArray(att.details) && att.details.length > 0) {
        att.details.forEach((detail) => {
          if (!detail.is_correct && detail.question) {
            const q = detail.question;
            const qType = q.question_type || 'single_choice';
            const existing = mistakeMap.get(q.id);
            const chosenOpt = detail.selected_option;
            const correctOpt = (q.options || []).find((o) => o.is_correct);

            let lastChosenKey = chosenOpt ? chosenOpt.option_key : 'Bỏ trống';
            let lastChosenContent = chosenOpt ? chosenOpt.content : 'Chưa chọn đáp án';
            let correctKey = correctOpt ? correctOpt.option_key : 'A';
            let correctContent = correctOpt ? correctOpt.content : '';

            if (qType === 'short_answer') {
              lastChosenKey = detail.answer_text ? 'Trả lời ngắn' : 'Bỏ trống';
              lastChosenContent = detail.answer_text || 'Chưa điền câu trả lời';
              correctKey = 'Đáp án';
              correctContent = q.correct_answer_text || '';
            } else if (qType === 'true_false') {
              const tfMap = parseTrueFalseChoices(detail.answer_text);
              const sortedOpts = [...(q.options || [])].sort((a, b) =>
                String(a.option_key || '').localeCompare(String(b.option_key || ''))
              );
              lastChosenKey = 'Đ/S';
              lastChosenContent =
                sortedOpts
                  .map((o, idx) => {
                    const k = (o.option_key || String.fromCharCode(97 + idx)).toLowerCase();
                    const v = tfMap[o.id] ?? tfMap[String(o.id)] ?? tfMap[k];
                    const lbl = v === true ? 'Đúng' : v === false ? 'Sai' : '—';
                    return `${k}) ${lbl}`;
                  })
                  .join(' · ') || 'Chưa chọn';
              correctKey = 'Đ/S';
              correctContent = sortedOpts
                .map((o, idx) => {
                  const k = (o.option_key || String.fromCharCode(97 + idx)).toLowerCase();
                  return `${k}) ${o.is_correct ? 'Đúng' : 'Sai'}`;
                })
                .join(' · ');
            }

            mistakeMap.set(q.id, {
              question_id: q.id,
              question_type: qType,
              content: q.content,
              image_url: q.image_url || null,
              points: Number(q.points || 2.0),
              explanation: q.explanation || null,
              explanation_image_url: q.explanation_image_url || null,
              exam_id: att.exam_id,
              exam_title: examTitle,
              exam_code: examCode,
              subject_name: q.subject?.name || subjectName,
              times_wrong: (existing ? existing.times_wrong : 0) + 1,
              last_wrong_at: att.submitted_at || att.updatedAt || new Date(),
              last_chosen_option_id: detail.selected_option_id || null,
              last_chosen_option_key: lastChosenKey,
              last_chosen_option_content: lastChosenContent,
              correct_option_key: correctKey,
              correct_option_content: correctContent,
              is_recovered: recoveredSet.has(Number(q.id)),
              raw_options: (q.options || []).map((o) => ({
                id: o.id,
                question_id: o.question_id,
                option_key: o.option_key,
                content: o.content
              }))
            });
          }
        });
      } else if (att.status === EXAM_STATUS.COMPLETED && att.exam && Array.isArray(att.exam.questions)) {
        // Nếu dữ liệu seed chỉ có ExamAttempt hoàn thành (vd 4/5 câu đúng) mà chưa tạo dòng AttemptDetail chi tiết
        const examQuestions = att.exam.questions;
        const correctCnt = Number(att.correct_answers_count ?? 0);
        if (correctCnt < examQuestions.length) {
          const missedQuestions = examQuestions.slice(correctCnt);
          missedQuestions.forEach((q) => {
            if (!mistakeMap.has(q.id)) {
              const qType = q.question_type || 'single_choice';
              const opts = q.options || [];
              const wrongOpt = opts.find((o) => !o.is_correct) || opts[0];
              const correctOpt = opts.find((o) => o.is_correct) || opts[0];
              mistakeMap.set(q.id, {
                question_id: q.id,
                question_type: qType,
                content: q.content,
                image_url: q.image_url || null,
                points: Number(q.points || 2.0),
                explanation: q.explanation || null,
                explanation_image_url: q.explanation_image_url || null,
                exam_id: att.exam_id,
                exam_title: examTitle,
                exam_code: examCode,
                subject_name: subjectName,
                times_wrong: recoveryState.mistakeCounts?.[q.id] || 1,
                last_wrong_at: att.submitted_at || new Date(),
                last_chosen_option_id: wrongOpt ? wrongOpt.id : null,
                last_chosen_option_key: qType === 'short_answer' ? 'Bỏ trống' : wrongOpt ? wrongOpt.option_key : 'B',
                last_chosen_option_content: qType === 'short_answer' ? 'Chưa điền câu trả lời' : wrongOpt ? wrongOpt.content : '',
                correct_option_key: qType === 'short_answer' ? 'Đáp án' : correctOpt ? correctOpt.option_key : 'A',
                correct_option_content: qType === 'short_answer' ? (q.correct_answer_text || '') : correctOpt ? correctOpt.content : '',
                is_recovered: recoveredSet.has(Number(q.id)),
                raw_options: opts.map((o) => ({
                  id: o.id,
                  question_id: o.question_id,
                  option_key: o.option_key,
                  content: o.content
                }))
              });
            }
          });
        }
      }
    });

    // 3. Đảo ngẫu nhiên vị trí phương án A-B-C-D cho bài luyện tập phục hồi kiến thức (giữ nguyên a,b,c,d với Đúng/Sai)
    const rng = createSeededRandom(`recovery_${studentId}_${Date.now()}`);

    const allMistakes = Array.from(mistakeMap.values()).map((item) => {
      const formattedOptions = formatOptionsForStudent(item.question_type, item.raw_options || [], rng);

      return {
        ...item,
        options: formattedOptions
      };
    });

    const pendingList = allMistakes.filter((m) => !m.is_recovered);
    const recoveredList = allMistakes.filter((m) => m.is_recovered);

    return {
      summary: {
        total_mistakes_found: allMistakes.length,
        pending_recovery_count: pendingList.length,
        recovered_count: recoveredList.length,
        sessions_completed: recoveryState.sessionsCount || 0,
        last_practiced_at: recoveryState.lastPracticedAt || null
      },
      questions: allMistakes
    };
  }

  /**
   * Chấm điểm Bài luyện tập Phục hồi Kiến thức & thưởng xu/điểm khích lệ khi học sinh sửa sai thành công
   */
  static async submitRecoveryPractice(studentId, { answers = [] }) {
    const student = await Student.findByPk(studentId);
    if (!student) {
      const error = new Error('Không tìm thấy học sinh');
      error.statusCode = 404;
      throw error;
    }

    const questionIds = answers.map((a) => Number(a.question_id)).filter(Boolean);
    const dbQuestions = await Question.findAll({
      where: { id: questionIds },
      include: [{ model: QuestionOption, as: 'options' }]
    });

    const qMap = {};
    dbQuestions.forEach((q) => {
      const correctOpt = (q.options || []).find((o) => o.is_correct);
      qMap[q.id] = {
        question: q,
        correctOptionId: correctOpt ? correctOpt.id : null
      };
    });

    let correctCount = 0;
    let rawPointsTotal = 0;
    const newlyRecoveredIds = [];
    const stillWrongIds = [];
    const evaluationResults = [];
    const maxPerQuestion = 10 / Math.max(1, answers.length);

    answers.forEach((ans) => {
      const meta = qMap[ans.question_id];
      if (!meta) return;
      const q = meta.question;
      const qType = q.question_type || 'single_choice';
      const gradeRes = gradeQuestionItem({
        question: q,
        options: q.options || [],
        answerPayload: ans,
        maxPoints: maxPerQuestion
      });

      rawPointsTotal += gradeRes.pointsEarned;
      if (gradeRes.isCorrect) {
        correctCount++;
        newlyRecoveredIds.push(q.id);
      } else {
        stillWrongIds.push(q.id);
      }

      evaluationResults.push({
        question_id: q.id,
        question_type: qType,
        content: q.content,
        image_url: q.image_url || null,
        selected_option_id: gradeRes.selectedOptionId,
        correct_option_id: meta.correctOptionId,
        answer_text: gradeRes.answerText,
        correct_answer_text: q.correct_answer_text || null,
        tf_breakdown: gradeRes.tfBreakdown,
        points_ratio: gradeRes.pointsRatio,
        is_correct: gradeRes.isCorrect,
        points_earned: Number(gradeRes.pointsEarned.toFixed(2)),
        explanation: q.explanation || null,
        explanation_image_url: q.explanation_image_url || null,
        options: q.options
      });
    });

    if (newlyRecoveredIds.length > 0) {
      markQuestionsRecovered(studentId, newlyRecoveredIds);
    }
    if (stillWrongIds.length > 0) {
      recordStudentMistakes(studentId, stillWrongIds);
    }

    const totalQuestions = Math.max(1, evaluationResults.length);
    const totalScore = Number(Math.min(10, rawPointsTotal).toFixed(2));
    const earnedCoins = correctCount * 5;
    const earnedPoints = correctCount * 3;

    // Cộng xu và điểm rèn luyện khích lệ vào ví học sinh
    const transaction = await sequelize.transaction();
    try {
      if (earnedCoins > 0 || earnedPoints > 0) {
        await student.increment(
          {
            wallet_coins: earnedCoins,
            reward_points: earnedPoints
          },
          { transaction }
        );
      }

      if (earnedCoins > 0) {
        await WalletTransaction.create(
          {
            student_id: studentId,
            type: WALLET_TYPES.COINS,
            amount: earnedCoins,
            reason: `Thưởng Luyện tập Phục hồi Kiến thức (${correctCount}/${totalQuestions} câu sửa sai thành công)`
          },
          { transaction }
        );
      }

      if (earnedPoints > 0) {
        await WalletTransaction.create(
          {
            student_id: studentId,
            type: WALLET_TYPES.POINTS,
            amount: earnedPoints,
            reason: `Điểm rèn luyện Phục hồi Kiến thức (${correctCount} câu nắm vững)`
          },
          { transaction }
        );
      }

      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      console.warn('[RecoveryPractice] Could not credit wallet:', err.message);
    }

    return {
      is_recovery_mode: true,
      exam_title: 'Bài luyện tập Phục hồi Kiến thức (Các câu từng làm sai)',
      total_score: totalScore,
      correct_answers_count: correctCount,
      total_questions: totalQuestions,
      newly_recovered_count: newlyRecoveredIds.length,
      earned_coins: earnedCoins,
      earned_points: earnedPoints,
      questions_result: evaluationResults
    };
  }

  /**
   * Dashboard học tập cá nhân cho học sinh:
   * Điểm TB, xu hướng điểm, thời gian làm bài TB, chủ đề yếu, huy hiệu thành tích, lịch thi sắp tới
   */
  static async getStudentDashboard(studentId, classId) {
    const student = await Student.findByPk(studentId, {
      include: [
        {
          model: ClassRoom,
          as: 'classroom',
          attributes: ['id', 'name', 'code'],
          include: [{ model: Grade, as: 'grade', attributes: ['id', 'name'] }]
        }
      ]
    });

    const attempts = await ExamAttempt.findAll({
      where: { student_id: studentId, status: EXAM_STATUS.COMPLETED },
      order: [['submitted_at', 'ASC'], ['id', 'ASC']],
      include: [
        {
          model: Exam,
          as: 'exam',
          attributes: ['id', 'code', 'title', 'duration_minutes', 'total_questions', 'subject_id'],
          include: [{ model: Subject, as: 'subject', attributes: ['id', 'name', 'code', 'color'] }]
        },
        {
          model: AttemptDetail,
          as: 'details',
          include: [
            {
              model: Question,
              as: 'question',
              attributes: ['id', 'topic', 'difficulty', 'subject_id'],
              include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }]
            }
          ]
        }
      ]
    });

    const normalizedAttempts = attempts.map((a) => {
      const totalQ = a.exam?.total_questions || (a.details ? a.details.length : 0) || 1;
      let score = Number(a.total_score || 0);
      if (score > 10 && a.correct_answers_count !== null) {
        score = Number(((a.correct_answers_count / totalQ) * 10).toFixed(2));
      } else if (score > 10) {
        score = 10;
      }
      let durationSec = null;
      if (a.started_at && a.submitted_at) {
        const diff = Math.round((new Date(a.submitted_at) - new Date(a.started_at)) / 1000);
        if (diff > 0 && diff < 86400) durationSec = diff;
      }
      return {
        attempt_id: a.id,
        exam_id: a.exam_id,
        exam_title: a.exam?.title || `Đề #${a.exam_id}`,
        subject_name: a.exam?.subject?.name || 'Tổng hợp',
        score,
        correct_answers_count: Number(a.correct_answers_count || 0),
        total_questions: totalQ,
        duration_seconds: durationSec,
        submitted_at: a.submitted_at || a.updatedAt,
        teacher_note: a.teacher_note || null,
        details: a.details || []
      };
    });

    const completedCount = normalizedAttempts.length;
    const avgScore =
      completedCount > 0
        ? Number((normalizedAttempts.reduce((s, a) => s + a.score, 0) / completedCount).toFixed(2))
        : 0;
    const highestScore =
      completedCount > 0 ? Math.max(...normalizedAttempts.map((a) => a.score)) : 0;

    let totalCorrect = 0;
    let totalAnswered = 0;
    let totalDurationSec = 0;
    let durationSampleCount = 0;
    let durationQuestionsCount = 0;

    const topicStatsMap = {};

    normalizedAttempts.forEach((a) => {
      totalCorrect += a.correct_answers_count;
      totalAnswered += a.total_questions;
      if (a.duration_seconds !== null) {
        totalDurationSec += a.duration_seconds;
        durationSampleCount += 1;
        durationQuestionsCount += a.total_questions;
      }

      a.details.forEach((d) => {
        const topicName =
          d.question?.topic ||
          (d.question?.subject?.name ? `Chuyên đề ${d.question.subject.name}` : null) ||
          `Chuyên đề ${a.subject_name}`;
        if (!topicStatsMap[topicName]) {
          topicStatsMap[topicName] = {
            topic: topicName,
            subject_name: d.question?.subject?.name || a.subject_name,
            total: 0,
            correct: 0,
            wrong: 0
          };
        }
        topicStatsMap[topicName].total += 1;
        if (d.is_correct) topicStatsMap[topicName].correct += 1;
        else topicStatsMap[topicName].wrong += 1;
      });
    });

    const accuracyRate = totalAnswered > 0 ? Number(((totalCorrect / totalAnswered) * 100).toFixed(1)) : 0;
    const avgDurationSeconds = durationSampleCount > 0 ? Math.round(totalDurationSec / durationSampleCount) : 0;
    const avgSecondsPerQuestion =
      durationQuestionsCount > 0 ? Math.round(totalDurationSec / durationQuestionsCount) : 0;

    const topicBreakdown = Object.values(topicStatsMap)
      .map((t) => ({
        ...t,
        accuracy: t.total > 0 ? Number(((t.correct / t.total) * 100).toFixed(1)) : 0
      }))
      .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);

    const weakTopics = topicBreakdown.filter((t) => t.accuracy < 75 || t.wrong > 0).slice(0, 6);

    // Personal Achievement Badges
    const improvedRecently =
      normalizedAttempts.length >= 2 &&
      normalizedAttempts[normalizedAttempts.length - 1].score >
        normalizedAttempts[normalizedAttempts.length - 2].score;
    const perfectScoreCount = normalizedAttempts.filter((a) => a.score >= 9.5).length;

    const achievements = [
      {
        id: 'first_exam',
        title: 'Khởi đầu vững chắc',
        desc: 'Hoàn thành bài kiểm tra đầu tiên',
        icon: 'rocket',
        unlocked: completedCount >= 1,
        progress: Math.min(completedCount, 1),
        target: 1
      },
      {
        id: 'five_exams',
        title: 'Học sinh chăm chỉ',
        desc: 'Hoàn thành ít nhất 5 bài thi / luyện tập',
        icon: 'flame',
        unlocked: completedCount >= 5,
        progress: Math.min(completedCount, 5),
        target: 5
      },
      {
        id: 'ten_exams',
        title: 'Bậc thầy luyện đề',
        desc: 'Chinh phục cột mốc 10 bài hoàn thành',
        icon: 'trophy',
        unlocked: completedCount >= 10,
        progress: Math.min(completedCount, 10),
        target: 10
      },
      {
        id: 'high_achiever',
        title: 'Học lực Xuất sắc',
        desc: 'Đạt điểm trung bình từ 8.0 trở lên',
        icon: 'star',
        unlocked: completedCount > 0 && avgScore >= 8.0,
        progress: Number(Math.min(avgScore, 8.0).toFixed(1)),
        target: 8.0
      },
      {
        id: 'score_improver',
        title: 'Tiến bộ vượt bậc',
        desc: 'Điểm bài thi gần nhất cao hơn bài trước đó',
        icon: 'trending',
        unlocked: improvedRecently,
        progress: improvedRecently ? 1 : 0,
        target: 1
      },
      {
        id: 'perfect_master',
        title: 'Chinh phục điểm tối đa',
        desc: 'Đạt từ 9.5 điểm trở lên trong 1 bài thi',
        icon: 'award',
        unlocked: perfectScoreCount >= 1,
        progress: Math.min(perfectScoreCount, 1),
        target: 1
      }
    ];

    // Upcoming & Open exams for this student's class
    const availableExams = await this.getAvailableExams(studentId, classId);
    const upcomingExams = availableExams
      .filter((ex) => ex.student_attempt?.status !== EXAM_STATUS.COMPLETED)
      .slice(0, 6);

    const recentNotes = normalizedAttempts
      .filter((a) => Boolean(a.teacher_note))
      .slice(-5)
      .reverse()
      .map((a) => ({
        exam_title: a.exam_title,
        score: a.score,
        teacher_note: a.teacher_note,
        submitted_at: a.submitted_at
      }));

    return {
      student: {
        id: student?.id || studentId,
        student_code: student?.student_code,
        full_name: student?.full_name,
        class_name: student?.classroom?.name || '',
        grade_name: student?.classroom?.grade?.name || '',
        wallet_coins: student?.wallet_coins || 0,
        reward_points: student?.reward_points || 0
      },
      overview: {
        completed_exams: completedCount,
        average_score: avgScore,
        highest_score: highestScore,
        accuracy_rate: accuracyRate,
        total_correct: totalCorrect,
        total_answered: totalAnswered,
        avg_duration_seconds: avgDurationSeconds,
        avg_seconds_per_question: avgSecondsPerQuestion,
        unlocked_badges_count: achievements.filter((b) => b.unlocked).length
      },
      score_trend: normalizedAttempts.slice(-10).map((a) => ({
        attempt_id: a.attempt_id,
        exam_title: a.exam_title,
        subject_name: a.subject_name,
        score: a.score,
        duration_seconds: a.duration_seconds,
        submitted_at: a.submitted_at
      })),
      weak_topics: weakTopics,
      topic_breakdown: topicBreakdown,
      achievements,
      upcoming_exams: upcomingExams,
      recent_teacher_notes: recentNotes
    };
  }

  /**
   * Lấy danh sách môn học, chủ đề và số lượng câu hỏi theo mức độ cho Luyện tập chủ động
   */
  static async getPracticeOptions() {
    const subjects = await Subject.findAll({
      attributes: ['id', 'name', 'code', 'color'],
      order: [['name', 'ASC']]
    });

    const rawQuestions = await Question.findAll({
      attributes: ['id', 'subject_id', 'topic', 'difficulty', 'content']
    });

    // Loại bỏ các câu hỏi trùng nội dung (do nhân bản khi tạo đề thi/ma trận) để số đếm khớp 100% lúc sinh đề luyện tập
    const seenContent = new Set();
    const questions = rawQuestions.filter((q) => {
      const cKey = (q.content || '').trim().toLowerCase();
      if (!cKey || seenContent.has(cKey)) return false;
      seenContent.add(cKey);
      return true;
    });

    const topicMap = {};
    const difficultyCounts = { nhan_biet: 0, thong_hieu: 0, van_dung: 0, van_dung_cao: 0 };

    questions.forEach((q) => {
      const diff = q.difficulty || 'thong_hieu';
      if (difficultyCounts[diff] !== undefined) difficultyCounts[diff] += 1;

      const t = (q.topic || 'Chuyên đề Tổng hợp').trim();
      const key = `${q.subject_id || 0}__${t}`;
      if (!topicMap[key]) {
        topicMap[key] = {
          subject_id: q.subject_id || null,
          topic: t,
          total: 0,
          nhan_biet: 0,
          thong_hieu: 0,
          van_dung: 0,
          van_dung_cao: 0
        };
      }
      topicMap[key].total += 1;
      if (topicMap[key][diff] !== undefined) topicMap[key][diff] += 1;
    });

    return {
      total_questions: questions.length,
      subjects,
      topics: Object.values(topicMap).sort((a, b) => b.total - a.total),
      difficulty_counts: difficultyCounts
    };
  }

  /**
   * Tự tạo bài luyện tập theo Môn / Chủ đề / Mức độ khó (không lộ đáp án đúng)
   */
  static async generateCustomPractice({ subject_id = null, topic = '', difficulty = '', count = 10 }) {
    const where = {};
    if (subject_id && subject_id !== 'all') where.subject_id = Number(subject_id);
    if (topic && topic !== 'all') where.topic = topic;
    if (difficulty && difficulty !== 'all' && ['nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao'].includes(difficulty)) {
      where.difficulty = difficulty;
    }

    let pool = await Question.findAll({
      where,
      include: [
        {
          model: QuestionOption,
          as: 'options',
          attributes: ['id', 'question_id', 'option_key', 'content']
        },
        {
          model: Subject,
          as: 'subject',
          attributes: ['id', 'name', 'code']
        }
      ]
    });

    // Deduplicate identical contents
    const seenContent = new Set();
    pool = pool.filter((q) => {
      const key = (q.content || '').trim().toLowerCase();
      if (seenContent.has(key)) return false;
      seenContent.add(key);
      return true;
    });

    if (pool.length === 0) {
      const err = new Error('Không tìm thấy câu hỏi nào khớp bộ lọc đã chọn. Hãy thử chọn chủ đề hoặc mức độ rộng hơn.');
      err.statusCode = 404;
      throw err;
    }

    const desiredCount = Math.min(Math.max(1, Number(count) || 10), pool.length, 40);
    const rng = createSeededRandom(`practice_${Date.now()}_${Math.random()}`);
    const chosen = shuffleArrayWithRng(pool, rng).slice(0, desiredCount);

    const formattedQuestions = chosen.map((q, idx) => {
      const qType = q.question_type || 'single_choice';
      const formattedOpts = formatOptionsForStudent(qType, q.options || [], rng);
      return {
        id: q.id,
        question_type: qType,
        content: q.content,
        image_url: q.image_url || null,
        topic: q.topic || null,
        difficulty: q.difficulty || 'thong_hieu',
        subject_name: q.subject?.name || null,
        points: Number((10 / desiredCount).toFixed(2)),
        order_index: idx + 1,
        options: formattedOpts
      };
    });

    const diffLabelMap = {
      nhan_biet: 'Nhận biết',
      thong_hieu: 'Thông hiểu',
      van_dung: 'Vận dụng',
      van_dung_cao: 'Vận dụng cao'
    };

    const titleParts = [];
    if (topic && topic !== 'all') titleParts.push(topic);
    if (difficulty && difficulty !== 'all') titleParts.push(`Mức ${diffLabelMap[difficulty] || difficulty}`);

    return {
      is_custom_practice: true,
      title: `Luyện tập: ${titleParts.length > 0 ? titleParts.join(' · ') : 'Tổng hợp kiến thức'}`,
      duration_minutes: Math.max(10, Math.ceil(desiredCount * 1.5)),
      total_questions: formattedQuestions.length,
      questions: formattedQuestions
    };
  }

  /**
   * Chấm điểm bài Luyện tập theo chủ đề & mức độ
   */
  static async submitCustomPractice(studentId, { title = 'Bài luyện tập chủ đề', answers = [] }) {
    const student = await Student.findByPk(studentId);
    if (!student) {
      const err = new Error('Không tìm thấy thông tin học sinh');
      err.statusCode = 404;
      throw err;
    }

    const qIds = answers.map((a) => Number(a.question_id)).filter(Boolean);
    if (qIds.length === 0) {
      const err = new Error('Vui lòng trả lời ít nhất một câu hỏi trước khi nộp bài');
      err.statusCode = 400;
      throw err;
    }

    const questions = await Question.findAll({
      where: { id: qIds },
      include: [{ model: QuestionOption, as: 'options' }]
    });

    const qMap = {};
    questions.forEach((q) => {
      const correctOpt = (q.options || []).find((o) => o.is_correct);
      qMap[q.id] = { question: q, correctOptionId: correctOpt ? correctOpt.id : null };
    });

    let correctCount = 0;
    let rawPointsTotal = 0;
    const wrongIds = [];
    const recoveredIds = [];
    const evaluationResults = [];
    const maxPerQuestion = 10 / Math.max(1, answers.length);

    answers.forEach((ans) => {
      const meta = qMap[Number(ans.question_id)];
      if (!meta) return;
      const q = meta.question;
      const qType = q.question_type || 'single_choice';
      const gradeRes = gradeQuestionItem({
        question: q,
        options: q.options || [],
        answerPayload: ans,
        maxPoints: maxPerQuestion
      });

      rawPointsTotal += gradeRes.pointsEarned;
      if (gradeRes.isCorrect) {
        correctCount++;
        recoveredIds.push(q.id);
      } else {
        wrongIds.push(q.id);
      }

      evaluationResults.push({
        question_id: q.id,
        question_type: qType,
        content: q.content,
        topic: q.topic || null,
        difficulty: q.difficulty || 'thong_hieu',
        image_url: q.image_url || null,
        selected_option_id: gradeRes.selectedOptionId,
        correct_option_id: meta.correctOptionId,
        answer_text: gradeRes.answerText,
        correct_answer_text: q.correct_answer_text || null,
        tf_breakdown: gradeRes.tfBreakdown,
        points_ratio: gradeRes.pointsRatio,
        is_correct: gradeRes.isCorrect,
        points_earned: Number(gradeRes.pointsEarned.toFixed(2)),
        explanation: q.explanation || null,
        explanation_image_url: q.explanation_image_url || null,
        options: (q.options || []).map((o) => ({
          id: o.id,
          question_id: o.question_id,
          option_key: o.option_key,
          content: o.content,
          is_correct: Boolean(o.is_correct)
        }))
      });
    });

    if (wrongIds.length > 0) recordStudentMistakes(studentId, wrongIds);
    if (recoveredIds.length > 0) markQuestionsRecovered(studentId, recoveredIds);

    const totalQuestions = Math.max(1, evaluationResults.length);
    const totalScore = Number(Math.min(10, rawPointsTotal).toFixed(2));
    const earnedCoins = correctCount * 5;
    const earnedPoints = correctCount * 3;

    const transaction = await sequelize.transaction();
    try {
      if (earnedCoins > 0 || earnedPoints > 0) {
        await student.increment({ wallet_coins: earnedCoins, reward_points: earnedPoints }, { transaction });
      }
      if (earnedCoins > 0) {
        await WalletTransaction.create(
          {
            student_id: studentId,
            type: WALLET_TYPES.COINS,
            amount: earnedCoins,
            reason: `Thưởng ${title} (${correctCount}/${totalQuestions} câu đúng)`
          },
          { transaction }
        );
      }
      if (earnedPoints > 0) {
        await WalletTransaction.create(
          {
            student_id: studentId,
            type: WALLET_TYPES.POINTS,
            amount: earnedPoints,
            reason: `Điểm rèn luyện ${title}`
          },
          { transaction }
        );
      }
      await transaction.commit();
    } catch (e) {
      await transaction.rollback();
    }

    return {
      is_custom_practice: true,
      exam_title: title,
      total_score: totalScore,
      correct_answers_count: correctCount,
      total_questions: totalQuestions,
      earned_coins: earnedCoins,
      earned_points: earnedPoints,
      questions_result: evaluationResults
    };
  }

  /**
   * Ghi nhận cảnh báo gian lận qua REST API (bổ sung song song với Socket.IO cho Web & Mobile)
   */
  static async recordCheatLog({ examId, classId, studentId, eventType = 'tab_switch', reason = '' }) {
    return await CheatLog.create({
      exam_id: Number(examId),
      class_id: classId ? Number(classId) : null,
      student_id: Number(studentId),
      event_type: String(eventType || 'tab_switch').slice(0, 60),
      reason: reason || 'Rời khỏi màn hình làm bài'
    });
  }
}

module.exports = StudentService;
