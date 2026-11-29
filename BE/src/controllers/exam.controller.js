const ExamService = require('../services/exam.service');
const ApiResponse = require('../utils/apiResponse');
const { logAudit } = require('../utils/auditLogger');

class ExamController {
  /**
   * Tạo đề thi trực tuyến mới kèm câu hỏi và đáp án
   * POST /api/v1/exams
   */
  static async createExam(req, res, next) {
    try {
      const teacherId = req.user.id;
      const exam = await ExamService.createExam(req.body, teacherId);
      await logAudit({
        actor: req.user,
        action: 'CREATE_EXAM',
        entityType: 'exam',
        entityId: exam.id,
        details: `Tạo đề thi "${exam.title}" (${exam.code}) - Trạng thái: ${exam.status || 'published'}`,
        req
      });
      return ApiResponse.created(res, exam, 'Tạo đề thi trực tuyến thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Tạo đề thi tự động theo Ma trận (Chủ đề + Mức độ + Số câu)
   * POST /api/v1/exams/create-by-matrix
   */
  static async createExamByMatrix(req, res, next) {
    try {
      const teacherId = req.user.id;
      const result = await ExamService.createExamByMatrix(req.body, teacherId);
      await logAudit({
        actor: req.user,
        action: 'CREATE_EXAM_BY_MATRIX',
        entityType: 'exam',
        entityId: result.exam?.id,
        details: `Tạo đề thi theo ma trận "${result.exam?.title}" (${result.picked_count} câu hỏi)`,
        req
      });
      return ApiResponse.created(res, result, 'Tạo đề thi theo ma trận thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy lịch thi (sắp diễn ra, đang diễn ra, đã kết thúc)
   * GET /api/v1/exams/schedule
   */
  static async getSchedule(req, res, next) {
    try {
      const { my_exams_only } = req.query;
      const teacherId = my_exams_only === 'true' ? req.user.id : null;
      const data = await ExamService.getExamSchedule({ teacherId });
      return ApiResponse.success(res, data, 'Lấy lịch thi thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đổi trạng thái đề thi: Nháp (draft) <-> Xuất bản (published)
   * PATCH /api/v1/exams/:id/status
   */
  static async updateExamStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const exam = await ExamService.updateExamStatus(Number(id), status);
      await logAudit({
        actor: req.user,
        action: status === 'published' ? 'PUBLISH_EXAM' : 'SET_EXAM_DRAFT',
        entityType: 'exam',
        entityId: exam.id,
        details: `Chuyển đề thi "${exam.title}" sang trạng thái ${status === 'published' ? 'Xuất bản' : 'Bản nháp'}`,
        req
      });
      return ApiResponse.success(
        res,
        exam,
        status === 'published' ? 'Đã xuất bản đề thi thành công' : 'Đã chuyển đề thi về trạng thái nháp'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy danh sách đề thi (Quản lý kho đề thi)
   * GET /api/v1/exams
   */
  static async getExams(req, res, next) {
    try {
      const { search, status, page = 1, limit = 10, my_exams_only } = req.query;
      const teacherId = my_exams_only === 'true' ? req.user.id : null;

      const result = await ExamService.getExams({
        teacherId,
        search,
        status,
        page,
        limit
      });

      return ApiResponse.paginated(
        res,
        result.exams,
        { page: result.page, limit: result.limit, total: result.total },
        'Lấy danh sách kho đề thi thành công'
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy chi tiết đề thi theo ID
   * GET /api/v1/exams/:id
   */
  static async getExamById(req, res, next) {
    try {
      const { id } = req.params;
      const exam = await ExamService.getExamById(id, true);
      return ApiResponse.success(res, exam, 'Lấy chi tiết đề thi thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xóa đề thi
   * DELETE /api/v1/exams/:id
   */
  static async deleteExam(req, res, next) {
    try {
      const { id } = req.params;
      const teacherId = req.user.id;
      const result = await ExamService.deleteExam(id, teacherId);
      return ApiResponse.success(res, result, 'Xóa đề thi thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Giao đề thi theo lớp (Chọn lớp cụ thể hoặc tất cả các lớp)
   * POST /api/v1/exams/:id/assign
   */
  static async assignClasses(req, res, next) {
    try {
      const { id } = req.params;
      const { class_ids, assign_all, is_open, start_time, end_time } = req.body;

      const assignments = await ExamService.assignExamToClasses({
        examId: Number(id),
        classIds: class_ids,
        assignAll: Boolean(assign_all),
        isOpen: is_open !== undefined ? Boolean(is_open) : true,
        startTime: start_time,
        endTime: end_time
      });

      return ApiResponse.success(res, assignments, 'Giao đề thi cho lớp thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Bật / Tắt trạng thái phát đề theo lớp
   * PATCH /api/v1/exams/:id/toggle-class
   */
  static async toggleClassAssignment(req, res, next) {
    try {
      const { id } = req.params;
      const { class_id, is_open } = req.body;

      const assignment = await ExamService.toggleClassAssignment({
        examId: Number(id),
        classId: Number(class_id),
        isOpen: Boolean(is_open)
      });

      const message = is_open
        ? 'Đã bật phát đề thi cho lớp thành công'
        : 'Đã tắt phát đề thi cho lớp thành công';

      return ApiResponse.success(res, assignment, message);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy danh sách các lớp đã được giao đề này
   * GET /api/v1/exams/:id/assignments
   */
  static async getExamAssignments(req, res, next) {
    try {
      const { id } = req.params;
      const assignments = await ExamService.getExamAssignments(id);
      return ApiResponse.success(res, assignments, 'Lấy danh sách lớp được giao đề thành công');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = ExamController;
