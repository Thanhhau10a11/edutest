const { Op } = require('sequelize');
const {
  sequelize,
  Exam,
  Question,
  QuestionOption,
  ExamClassAssignment,
  ClassRoom,
  Grade,
  Teacher,
  Subject
} = require('../models');
const { emitExamAssignmentStatus } = require('../config/socket');
const { getExamPinConfig } = require('../utils/examSecurityStore');

class ExamService {
  /**
   * Tạo đề thi trực tuyến kèm câu hỏi và phương án trả lời (Dùng Transaction để đảm bảo tính toàn vẹn)
   */
  static async createExam(examData, teacherId) {
    const {
      code,
      title,
      subject_id,
      description,
      duration_minutes = 15,
      passing_score = 5.0,
      questions = [],
      question_ids = [],
      class_ids = [],
      is_open = false,
      status = 'published',
      matrix_config = null,
      start_time = null,
      end_time = null
    } = examData;

    const resolvedStatus = ['draft', 'published'].includes(status) ? status : 'published';

    // Kiểm tra trùng mã đề
    const existingExam = await Exam.findOne({ where: { code } });
    if (existingExam) {
      const error = new Error(`Mã đề thi '${code}' đã tồn tại trong hệ thống`);
      error.statusCode = 409;
      throw error;
    }

    const transaction = await sequelize.transaction();

    try {
      // 1. Tạo bản ghi đề thi
      const createdExam = await Exam.create(
        {
          teacher_id: teacherId,
          subject_id: subject_id || null,
          code,
          title,
          description,
          duration_minutes: Number(duration_minutes),
          total_questions: 0,
          passing_score: Number(passing_score),
          is_active: true,
          status: resolvedStatus,
          matrix_config: matrix_config || null
        },
        { transaction }
      );

      // 2. Tạo danh sách câu hỏi nếu FE truyền vào trực tiếp
      if (Array.isArray(questions) && questions.length > 0) {
        for (let i = 0; i < questions.length; i++) {
          const q = questions[i];
          const createdQuestion = await Question.create(
            {
              exam_id: createdExam.id,
              subject_id: subject_id || null,
              topic: q.topic || null,
              difficulty: ['nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao'].includes(q.difficulty)
                ? q.difficulty
                : 'thong_hieu',
              content: q.content,
              image_url: q.image_url || null,
              question_type: q.question_type || 'single_choice',
              correct_answer_text: q.correct_answer_text || null,
              points: q.points !== undefined ? Number(q.points) : 2.0,
              order_index: q.order_index !== undefined ? Number(q.order_index) : i + 1,
              explanation: q.explanation || null,
              explanation_image_url: q.explanation_image_url || null
            },
            { transaction }
          );

          if (Array.isArray(q.options) && q.options.length > 0) {
            const optionsData = q.options.map((opt) => ({
              question_id: createdQuestion.id,
              option_key: opt.option_key || opt.key,
              content: opt.content,
              is_correct: Boolean(opt.is_correct !== undefined ? opt.is_correct : opt.isCorrect)
            }));

            await QuestionOption.bulkCreate(optionsData, { transaction });
          }
        }
      } else if (Array.isArray(question_ids) && question_ids.length > 0) {
        // Sao chép các câu hỏi từ ngân hàng câu hỏi vào đề thi kèm options
        const bankQuestions = await Question.findAll({
          where: { id: { [Op.in]: question_ids } },
          include: [{ model: QuestionOption, as: 'options' }]
        });

        for (let i = 0; i < bankQuestions.length; i++) {
          const bq = bankQuestions[i];
          const clonedQ = await Question.create(
            {
              exam_id: createdExam.id,
              subject_id: bq.subject_id || subject_id || null,
              content: bq.content,
              image_url: bq.image_url,
              topic: bq.topic || null,
              difficulty: bq.difficulty || 'thong_hieu',
              question_type: bq.question_type || 'single_choice',
              correct_answer_text: bq.correct_answer_text || null,
              points: bq.points || 1.0,
              order_index: i + 1,
              explanation: bq.explanation,
              explanation_image_url: bq.explanation_image_url
            },
            { transaction }
          );

          if (bq.options && bq.options.length > 0) {
            const optionsData = bq.options.map((opt) => ({
              question_id: clonedQ.id,
              option_key: opt.option_key,
              content: opt.content,
              is_correct: Boolean(opt.is_correct)
            }));
            await QuestionOption.bulkCreate(optionsData, { transaction });
          }
        }
      }

      // 3. Giao đề theo các lớp nếu người dùng chọn
      if (Array.isArray(class_ids) && class_ids.length > 0) {
        for (const cId of class_ids) {
          await ExamClassAssignment.create(
            {
              exam_id: createdExam.id,
              class_id: cId,
              is_assigned: true,
              is_open: resolvedStatus === 'draft' ? false : Boolean(is_open),
              start_time: start_time ? new Date(start_time) : (is_open ? new Date() : null),
              end_time: end_time ? new Date(end_time) : null
            },
            { transaction }
          );
        }
      }

      // Cập nhật tổng số câu hỏi thực tế của đề thi
      const actualCount = await Question.count({
        where: { exam_id: createdExam.id },
        transaction
      });
      await createdExam.update({ total_questions: actualCount }, { transaction });

      await transaction.commit();

      // Lấy lại dữ liệu đầy đủ sau khi tạo thành công
      return await this.getExamById(createdExam.id, true);
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Lấy danh sách đề thi (Kho đề thi) có phân trang và tìm kiếm
   */
  static async getExams({ teacherId = null, search = '', status = '', page = 1, limit = 10 }) {
    const offset = (Number(page) - 1) * Number(limit);
    const where = {};

    if (teacherId) {
      where.teacher_id = teacherId;
    }

    if (status && ['draft', 'published'].includes(status)) {
      where.status = status;
    }

    if (search) {
      where[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { code: { [Op.like]: `%${search}%` } }
      ];
    }

    const { rows, count } = await Exam.findAndCountAll({
      where,
      limit: Number(limit),
      offset,
      order: [['created_at', 'DESC']],
      include: [
        {
          model: Teacher,
          as: 'teacher',
          attributes: ['id', 'teacher_code', 'full_name']
        },
        {
          model: Subject,
          as: 'subject',
          attributes: ['id', 'name', 'code', 'color']
        },
        {
          model: ExamClassAssignment,
          as: 'assignments',
          include: [
            {
              model: ClassRoom,
              as: 'classroom',
              attributes: ['id', 'name', 'code']
            }
          ]
        }
      ]
    });

    const enrichedExams = rows.map((row) => {
      const plain = row.toJSON ? row.toJSON() : row;
      const pinCfg = getExamPinConfig(plain.id);
      plain.pin_code = pinCfg.pinCode;
      plain.is_pin_required = pinCfg.isPinRequired;
      if (Array.isArray(plain.assignments)) {
        plain.assignments = plain.assignments.map((ass) => ({
          ...ass,
          pin_code: pinCfg.pinCode,
          is_pin_required: pinCfg.isPinRequired
        }));
      }
      return plain;
    });

    return {
      exams: enrichedExams,
      total: count,
      page: Number(page),
      limit: Number(limit)
    };
  }

  /**
   * Lấy chi tiết một đề thi theo ID
   * @param {number} examId
   * @param {boolean} includeCorrectAnswers - True nếu là giáo viên (xem đáp án đúng), False nếu là học sinh lúc làm bài
   */
  static async getExamById(examId, includeCorrectAnswers = true) {
    const optionAttributes = includeCorrectAnswers
      ? ['id', 'question_id', 'option_key', 'content', 'is_correct']
      : ['id', 'question_id', 'option_key', 'content'];

    const questionAttributes = includeCorrectAnswers
      ? ['id', 'exam_id', 'content', 'image_url', 'question_type', 'correct_answer_text', 'topic', 'difficulty', 'points', 'order_index', 'explanation', 'explanation_image_url']
      : ['id', 'exam_id', 'content', 'image_url', 'question_type', 'topic', 'difficulty', 'points', 'order_index'];

    const exam = await Exam.findByPk(examId, {
      include: [
        {
          model: Teacher,
          as: 'teacher',
          attributes: ['id', 'teacher_code', 'full_name', 'email']
        },
        {
          model: Question,
          as: 'questions',
          attributes: questionAttributes,
          include: [
            {
              model: QuestionOption,
              as: 'options',
              attributes: optionAttributes
            }
          ]
        },
        {
          model: ExamClassAssignment,
          as: 'assignments',
          include: [
            {
              model: ClassRoom,
              as: 'classroom',
              attributes: ['id', 'name', 'code'],
              include: [
                {
                  model: Grade,
                  as: 'grade',
                  attributes: ['id', 'name']
                }
              ]
            }
          ]
        }
      ],
      order: [
        [{ model: Question, as: 'questions' }, 'order_index', 'ASC'],
        [{ model: Question, as: 'questions' }, { model: QuestionOption, as: 'options' }, 'option_key', 'ASC']
      ]
    });

    if (!exam) {
      const error = new Error('Không tìm thấy đề thi này');
      error.statusCode = 404;
      throw error;
    }

    return exam;
  }

  /**
   * Xóa đề thi
   */
  static async deleteExam(examId, teacherId) {
    const exam = await Exam.findByPk(examId);
    if (!exam) {
      const error = new Error('Không tìm thấy đề thi cần xóa');
      error.statusCode = 404;
      throw error;
    }

    if (exam.teacher_id !== teacherId) {
      const error = new Error('Bạn không có quyền xóa đề thi của giáo viên khác');
      error.statusCode = 403;
      throw error;
    }

    await exam.destroy();
    return { message: 'Đã xóa đề thi thành công' };
  }

  /**
   * Giao đề thi theo lớp (Chọn danh sách lớp cụ thể hoặc tất cả các lớp)
   */
  static async assignExamToClasses({ examId, classIds = [], assignAll = false, isOpen = true, startTime = null, endTime = null }) {
    const exam = await Exam.findByPk(examId);
    if (!exam) {
      const error = new Error('Không tìm thấy đề thi');
      error.statusCode = 404;
      throw error;
    }

    let targetClassIds = classIds;

    // Nếu chọn giao cho tất cả các lớp
    if (assignAll) {
      const allClasses = await ClassRoom.findAll({ attributes: ['id'] });
      targetClassIds = allClasses.map((c) => c.id);
    }

    // Nếu người dùng bỏ chọn tất cả các lớp
    if (!assignAll && Array.isArray(classIds) && classIds.length === 0) {
      await ExamClassAssignment.destroy({
        where: { exam_id: examId }
      });
      return [];
    }

    // Xóa những lớp không còn nằm trong danh sách được chọn
    if (!assignAll && Array.isArray(classIds)) {
      await ExamClassAssignment.destroy({
        where: {
          exam_id: examId,
          class_id: { [Op.notIn]: targetClassIds }
        }
      });
    }

    if (!targetClassIds || targetClassIds.length === 0) {
      return [];
    }

    const assignments = [];
    for (const cId of targetClassIds) {
      let [assignment, created] = await ExamClassAssignment.findOrCreate({
        where: { exam_id: examId, class_id: cId },
        defaults: {
          is_assigned: true,
          is_open: Boolean(isOpen),
          start_time: startTime || new Date(),
          end_time: endTime || null
        }
      });

      if (!created) {
        assignment.is_assigned = true;
        assignment.is_open = Boolean(isOpen);
        if (startTime) assignment.start_time = startTime;
        if (endTime) assignment.end_time = endTime;
        await assignment.save();
      }

      // Thông báo real-time socket tới lớp
      emitExamAssignmentStatus(examId, cId, Boolean(isOpen));
      assignments.push(assignment);
    }

    return assignments;
  }

  /**
   * Bật / Tắt trạng thái phát đề thi cho 1 lớp cụ thể
   */
  static async toggleClassAssignment({ examId, classId, isOpen }) {
    const exam = await Exam.findByPk(examId);
    if (!exam) {
      const error = new Error('Không tìm thấy đề thi');
      error.statusCode = 404;
      throw error;
    }

    let assignment = await ExamClassAssignment.findOne({
      where: { exam_id: examId, class_id: classId }
    });

    if (!assignment) {
      // Nếu chưa có quan hệ thì tạo mới
      assignment = await ExamClassAssignment.create({
        exam_id: examId,
        class_id: classId,
        is_assigned: true,
        is_open: Boolean(isOpen),
        start_time: isOpen ? new Date() : null
      });
    } else {
      assignment.is_open = Boolean(isOpen);
      if (isOpen && !assignment.start_time) {
        assignment.start_time = new Date();
      }
      await assignment.save();
    }

    // Phát tín hiệu Real-time cập nhật trạng thái mở đề
    emitExamAssignmentStatus(examId, classId, Boolean(isOpen));

    return assignment;
  }

  /**
   * Lấy danh sách trạng thái giao đề theo các lớp của một bài thi
   */
  static async getExamAssignments(examId) {
    const assignments = await ExamClassAssignment.findAll({
      where: { exam_id: examId },
      include: [
        {
          model: ClassRoom,
          as: 'classroom',
          include: [
            {
              model: Grade,
              as: 'grade',
              attributes: ['id', 'name']
            }
          ]
        }
      ]
    });

    return assignments;
  }

  /**
   * Đổi trạng thái đề thi: Nháp (draft) <-> Xuất bản (published)
   */
  static async updateExamStatus(examId, status) {
    if (!['draft', 'published'].includes(status)) {
      const err = new Error('Trạng thái đề thi không hợp lệ (chỉ hỗ trợ draft hoặc published)');
      err.statusCode = 400;
      throw err;
    }
    const exam = await Exam.findByPk(examId);
    if (!exam) {
      const err = new Error('Không tìm thấy đề thi');
      err.statusCode = 404;
      throw err;
    }
    exam.status = status;
    await exam.save();

    // Nếu chuyển về nháp thì tự động đóng toàn bộ lớp đang mở
    if (status === 'draft') {
      await ExamClassAssignment.update({ is_open: false }, { where: { exam_id: examId } });
    }
    return exam;
  }

  /**
   * Tạo đề thi tự động theo Ma trận (Chủ đề + Mức độ khó + Số câu)
   */
  static async createExamByMatrix(data, teacherId) {
    const {
      code,
      title,
      subject_id = null,
      description = '',
      duration_minutes = 15,
      passing_score = 5.0,
      status = 'published',
      class_ids = [],
      is_open = false,
      start_time = null,
      end_time = null,
      matrix = [] // [{ topic, difficulty, count }]
    } = data;

    if (!title || !title.trim()) {
      const err = new Error('Vui lòng nhập tiêu đề đề thi');
      err.statusCode = 400;
      throw err;
    }
    if (!Array.isArray(matrix) || matrix.length === 0) {
      const err = new Error('Vui lòng cấu hình ít nhất 1 dòng ma trận đề thi');
      err.statusCode = 400;
      throw err;
    }

    const examCode = (code && code.trim()) || `MTX_${Date.now().toString().slice(-6)}`;
    const pickedIds = new Set();
    const selectedQuestions = [];
    const warnings = [];

    for (const row of matrix) {
      const countNeeded = Math.max(0, Number(row.count) || 0);
      if (countNeeded === 0) continue;

      const where = {};
      if (subject_id) where.subject_id = Number(subject_id);
      if (row.topic && row.topic !== 'all') where.topic = row.topic;
      if (row.difficulty && row.difficulty !== 'all') where.difficulty = row.difficulty;
      if (pickedIds.size > 0) {
        where.id = { [Op.notIn]: Array.from(pickedIds) };
      }

      const pool = await Question.findAll({
        where,
        include: [{ model: QuestionOption, as: 'options' }]
      });

      // Shuffle pool randomly
      const shuffled = pool.sort(() => Math.random() - 0.5);
      const chosen = shuffled.slice(0, countNeeded);

      if (chosen.length < countNeeded) {
        warnings.push(
          `Mục "${row.topic || 'Tất cả chủ đề'}" (${row.difficulty || 'mọi mức'}): yêu cầu ${countNeeded} câu nhưng kho chỉ có ${chosen.length} câu phù hợp.`
        );
      }

      chosen.forEach((q) => {
        pickedIds.add(q.id);
        selectedQuestions.push(q);
      });
    }

    if (selectedQuestions.length === 0) {
      const err = new Error('Không tìm thấy câu hỏi nào khớp với ma trận đã chọn trong Ngân hàng câu hỏi');
      err.statusCode = 400;
      throw err;
    }

    const pointsPerQ = Number((10 / selectedQuestions.length).toFixed(2));
    const formattedQuestions = selectedQuestions.map((bq, idx) => ({
      content: bq.content,
      image_url: bq.image_url,
      question_type: bq.question_type || 'single_choice',
      correct_answer_text: bq.correct_answer_text || null,
      topic: bq.topic || null,
      difficulty: bq.difficulty || 'thong_hieu',
      points: pointsPerQ,
      order_index: idx + 1,
      explanation: bq.explanation,
      explanation_image_url: bq.explanation_image_url,
      options: (bq.options || []).map((o) => ({
        option_key: o.option_key,
        content: o.content,
        is_correct: Boolean(o.is_correct)
      }))
    }));

    const exam = await this.createExam(
      {
        code: examCode,
        title: title.trim(),
        subject_id,
        description: description || `Đề thi tạo tự động từ Ma trận (${selectedQuestions.length} câu hỏi)`,
        duration_minutes,
        passing_score,
        status,
        matrix_config: matrix,
        questions: formattedQuestions,
        class_ids,
        is_open,
        start_time,
        end_time
      },
      teacherId
    );

    return { exam, warnings, picked_count: selectedQuestions.length };
  }

  /**
   * Lấy Lịch thi (sắp diễn ra / đang diễn ra / đã kết thúc)
   */
  static async getExamSchedule({ teacherId = null } = {}) {
    const examWhere = {};
    if (teacherId) examWhere.teacher_id = teacherId;

    const assignments = await ExamClassAssignment.findAll({
      include: [
        {
          model: Exam,
          as: 'exam',
          where: examWhere,
          include: [{ model: Subject, as: 'subject', attributes: ['id', 'name', 'code', 'color'] }]
        },
        {
          model: ClassRoom,
          as: 'classroom',
          attributes: ['id', 'name', 'code'],
          include: [{ model: Grade, as: 'grade', attributes: ['id', 'name'] }]
        }
      ],
      order: [['start_time', 'DESC'], ['created_at', 'DESC']]
    });

    const now = new Date();
    const upcoming = [];
    const ongoing = [];
    const ended = [];

    assignments.forEach((a) => {
      const start = a.start_time ? new Date(a.start_time) : null;
      const end = a.end_time ? new Date(a.end_time) : null;
      let scheduleStatus = 'ongoing';

      if (a.exam?.status === 'draft') {
        scheduleStatus = 'draft';
      } else if (end && now > end) {
        scheduleStatus = 'ended';
      } else if (start && now < start) {
        scheduleStatus = 'upcoming';
      } else if (a.is_open) {
        scheduleStatus = 'ongoing';
      } else {
        scheduleStatus = 'ended';
      }

      const item = {
        assignment_id: a.id,
        exam_id: a.exam_id,
        exam_code: a.exam?.code,
        exam_title: a.exam?.title,
        exam_status: a.exam?.status || 'published',
        duration_minutes: a.exam?.duration_minutes || 15,
        total_questions: a.exam?.total_questions || 0,
        subject: a.exam?.subject || null,
        class_id: a.class_id,
        class_name: a.classroom?.name || `Lớp #${a.class_id}`,
        grade_name: a.classroom?.grade?.name || '',
        is_open: Boolean(a.is_open),
        start_time: a.start_time,
        end_time: a.end_time,
        schedule_status: scheduleStatus
      };

      if (scheduleStatus === 'upcoming') upcoming.push(item);
      else if (scheduleStatus === 'ongoing') ongoing.push(item);
      else ended.push(item);
    });

    return {
      summary: {
        total: assignments.length,
        upcoming_count: upcoming.length,
        ongoing_count: ongoing.length,
        ended_count: ended.length
      },
      upcoming,
      ongoing,
      ended
    };
  }
}

module.exports = ExamService;
