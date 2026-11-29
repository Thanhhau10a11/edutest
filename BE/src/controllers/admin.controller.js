const AdminService = require('../services/admin.service');
const ApiResponse = require('../utils/apiResponse');
const { logAudit } = require('../utils/auditLogger');

class AdminController {
  /**
   * Tạo tài khoản Giáo viên
   * POST /api/v1/admin/teachers
   */
  static async createTeacher(req, res, next) {
    try {
      const result = await AdminService.createTeacher(req.body);
      await logAudit({
        actor: req.user,
        action: 'CREATE_TEACHER',
        entityType: 'teacher',
        entityId: result.id,
        details: `Tạo tài khoản giáo viên ${result.full_name} (${result.teacher_code})`,
        req
      });
      return ApiResponse.success(res, result, 'Tạo tài khoản giáo viên thành công', 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Tạo tài khoản Học sinh
   * POST /api/v1/admin/students
   */
  static async createStudent(req, res, next) {
    try {
      const result = await AdminService.createStudent(req.body);
      await logAudit({
        actor: req.user,
        action: 'CREATE_STUDENT',
        entityType: 'student',
        entityId: result.id,
        details: `Tạo tài khoản học sinh ${result.full_name} (${result.student_code})`,
        req
      });
      return ApiResponse.success(res, result, 'Tạo tài khoản học sinh thành công', 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy danh sách Giáo viên
   * GET /api/v1/admin/teachers
   */
  static async getTeachers(req, res, next) {
    try {
      const { search, page, limit } = req.query;
      const result = await AdminService.getTeachers({ search, page, limit });
      return ApiResponse.success(res, result, 'Lấy danh sách giáo viên thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy danh sách Học sinh
   * GET /api/v1/admin/students
   */
  static async getStudents(req, res, next) {
    try {
      const { search, class_id, page, limit } = req.query;
      const result = await AdminService.getStudents({ search, class_id, page, limit });
      return ApiResponse.success(res, result, 'Lấy danh sách học sinh thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xếp học sinh vào lớp
   * PATCH /api/v1/admin/students/:id/assign-class
   */
  static async assignStudentToClass(req, res, next) {
    try {
      const { id } = req.params;
      const { class_id } = req.body;
      const result = await AdminService.assignStudentToClass(Number(id), Number(class_id));
      return ApiResponse.success(res, result, 'Xếp học sinh vào lớp thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xếp nhiều học sinh vào lớp
   * POST /api/v1/admin/students/assign-class
   */
  static async assignMultipleStudentsToClass(req, res, next) {
    try {
      const { student_ids, class_id } = req.body;
      const result = await AdminService.assignMultipleStudentsToClass(student_ids, Number(class_id));
      return ApiResponse.success(res, result, 'Xếp học sinh vào lớp thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xóa giáo viên
   * DELETE /api/v1/admin/teachers/:id
   */
  static async deleteTeacher(req, res, next) {
    try {
      const id = Number(req.params.id);
      const result = await AdminService.deleteTeacher(id);
      await logAudit({ actor: req.user, action: 'DELETE_TEACHER', entityType: 'teacher', entityId: id, details: `Xóa tài khoản giáo viên #${id}`, req });
      return ApiResponse.success(res, result, 'Xóa giáo viên thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xóa học sinh
   * DELETE /api/v1/admin/students/:id
   */
  static async deleteStudent(req, res, next) {
    try {
      const id = Number(req.params.id);
      const result = await AdminService.deleteStudent(id);
      await logAudit({ actor: req.user, action: 'DELETE_STUDENT', entityType: 'student', entityId: id, details: `Xóa tài khoản học sinh #${id}`, req });
      return ApiResponse.success(res, result, 'Xóa học sinh thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cập nhật thông tin Giáo viên
   * PATCH /api/v1/admin/teachers/:id
   */
  static async updateTeacher(req, res, next) {
    try {
      const { id } = req.params;
      const result = await AdminService.updateTeacher(Number(id), req.body);
      await logAudit({ actor: req.user, action: 'UPDATE_TEACHER', entityType: 'teacher', entityId: Number(id), details: `Cập nhật thông tin giáo viên ${result.full_name || `#${id}`}`, req });
      return ApiResponse.success(res, result, 'Cập nhật thông tin giáo viên thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Khóa / Mở khóa tài khoản Giáo viên
   * PATCH /api/v1/admin/teachers/:id/toggle-status
   */
  static async toggleTeacherStatus(req, res, next) {
    try {
      const { id } = req.params;
      const result = await AdminService.toggleTeacherStatus(Number(id));
      await logAudit({ actor: req.user, action: 'TOGGLE_TEACHER_STATUS', entityType: 'teacher', entityId: Number(id), details: `${result.message} (${result.full_name})`, req });
      return ApiResponse.success(res, result, result.message);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đặt lại mật khẩu Giáo viên
   * PATCH /api/v1/admin/teachers/:id/reset-password
   */
  static async resetTeacherPassword(req, res, next) {
    try {
      const { id } = req.params;
      const { password } = req.body;
      const result = await AdminService.resetTeacherPassword(Number(id), password);
      await logAudit({ actor: req.user, action: 'RESET_TEACHER_PASSWORD', entityType: 'teacher', entityId: Number(id), details: `Đặt lại mật khẩu giáo viên #${id}`, req });
      return ApiResponse.success(res, result, 'Đổi mật khẩu giáo viên thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cập nhật thông tin Học sinh
   * PATCH /api/v1/admin/students/:id
   */
  static async updateStudent(req, res, next) {
    try {
      const { id } = req.params;
      const result = await AdminService.updateStudent(Number(id), req.body);
      await logAudit({ actor: req.user, action: 'UPDATE_STUDENT', entityType: 'student', entityId: Number(id), details: `Cập nhật thông tin học sinh ${result.full_name || `#${id}`}`, req });
      return ApiResponse.success(res, result, 'Cập nhật thông tin học sinh thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Khóa / Mở khóa tài khoản Học sinh
   * PATCH /api/v1/admin/students/:id/toggle-status
   */
  static async toggleStudentStatus(req, res, next) {
    try {
      const { id } = req.params;
      const result = await AdminService.toggleStudentStatus(Number(id));
      await logAudit({ actor: req.user, action: 'TOGGLE_STUDENT_STATUS', entityType: 'student', entityId: Number(id), details: `${result.message} (${result.full_name})`, req });
      return ApiResponse.success(res, result, result.message);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đặt lại mật khẩu Học sinh
   * PATCH /api/v1/admin/students/:id/reset-password
   */
  static async resetStudentPassword(req, res, next) {
    try {
      const { id } = req.params;
      const { password } = req.body;
      const result = await AdminService.resetStudentPassword(Number(id), password);
      await logAudit({
        actor: req.user,
        action: 'RESET_STUDENT_PASSWORD',
        entityType: 'student',
        entityId: Number(id),
        details: `Đặt lại mật khẩu cho học sinh #${id}`,
        req
      });
      return ApiResponse.success(res, result, 'Đổi mật khẩu học sinh thành công');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nhập tài khoản hàng loạt bằng Excel/CSV
   * POST /api/v1/admin/users/import
   */
  static async bulkImportUsers(req, res, next) {
    try {
      const { role = 'student', rows = [] } = req.body;
      const result = await AdminService.bulkImportUsers({ role, rows });
      await logAudit({
        actor: req.user,
        action: 'BULK_IMPORT_USERS',
        entityType: role,
        details: `Nhập hàng loạt ${role === 'student' ? 'học sinh' : 'giáo viên'}: Tạo mới ${result.created_count}/${result.total_rows} (Bỏ qua ${result.skipped_count})`,
        req
      });
      return ApiResponse.success(
        res,
        result,
        `Đã nhập thành công ${result.created_count}/${result.total_rows} tài khoản`
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xem Nhật ký hoạt động hệ thống
   * GET /api/v1/admin/audit-logs
   */
  static async getAuditLogs(req, res, next) {
    try {
      const { actor_role, action, search, limit } = req.query;
      const logs = await AdminService.getAuditLogs({ actor_role, action, search, limit });
      return ApiResponse.success(res, logs, 'Lấy nhật ký hoạt động hệ thống thành công');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AdminController;
