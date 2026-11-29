-- ============================================================================
-- Migration 001: EduTest 10 Features Schema Upgrade
-- Safe to reference or run on MySQL 8.0+ (for automatic idempotent execution
-- on both Local & VPS, run: `npm run migrate` inside BE/)
-- ============================================================================

-- 1. Tracking table for applied migrations
CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `migration_name` VARCHAR(255) NOT NULL UNIQUE,
  `applied_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Add `topic` and `difficulty` to `questions` (for Question Filters, Matrix Exam & Topic Practice)
ALTER TABLE `questions`
  ADD COLUMN `topic` VARCHAR(150) NULL DEFAULT NULL COMMENT 'Chủ đề / Chương của câu hỏi' AFTER `subject_id`,
  ADD COLUMN `difficulty` ENUM('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao') NOT NULL DEFAULT 'thong_hieu' COMMENT 'Mức độ nhận thức' AFTER `topic`;

-- 3. Add `status` (draft/published) and `matrix_config` to `exams`
ALTER TABLE `exams`
  ADD COLUMN `status` ENUM('draft', 'published') NOT NULL DEFAULT 'published' COMMENT 'Trạng thái đề: nháp hoặc đã xuất bản' AFTER `is_active`,
  ADD COLUMN `matrix_config` JSON NULL DEFAULT NULL COMMENT 'Cấu hình ma trận đề thi nếu tạo theo ma trận' AFTER `status`;

-- 4. Add `teacher_note` and `teacher_note_updated_at` to `exam_attempts`
ALTER TABLE `exam_attempts`
  ADD COLUMN `teacher_note` TEXT NULL DEFAULT NULL COMMENT 'Ghi chú nhận xét của giáo viên' AFTER `earned_points`,
  ADD COLUMN `teacher_note_updated_at` DATETIME NULL DEFAULT NULL AFTER `teacher_note`;

-- 5. Create `cheat_logs` table (Anti-cheat violation history)
CREATE TABLE IF NOT EXISTS `cheat_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `exam_id` INT NOT NULL,
  `class_id` INT NULL DEFAULT NULL,
  `student_id` INT NOT NULL,
  `event_type` VARCHAR(60) NOT NULL DEFAULT 'tab_switch',
  `reason` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_cheat_exam_class` (`exam_id`, `class_id`),
  INDEX `idx_cheat_student` (`student_id`),
  CONSTRAINT `fk_cheat_exam` FOREIGN KEY (`exam_id`) REFERENCES `exams` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cheat_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Create `audit_logs` table (System Activity Logs for Admin)
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `actor_id` INT NULL DEFAULT NULL,
  `actor_role` ENUM('admin', 'teacher', 'student', 'system') NOT NULL DEFAULT 'system',
  `actor_name` VARCHAR(120) NULL DEFAULT NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(60) NULL DEFAULT NULL,
  `entity_id` INT NULL DEFAULT NULL,
  `details` TEXT NULL,
  `ip_address` VARCHAR(64) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_role_action` (`actor_role`, `action`),
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
