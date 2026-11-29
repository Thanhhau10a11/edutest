-- ============================================================================
-- Migration 002: Support 3 GDPT-2018 Question Types
--   1. single_choice (Trắc nghiệm 4 lựa chọn A-B-C-D)
--   2. true_false    (Trắc nghiệm Đúng/Sai 4 mệnh đề a, b, c, d chuẩn Bộ GD&ĐT)
--   3. short_answer  (Trắc nghiệm Trả lời ngắn tự động chấm)
-- Run safely via: cd BE && npm run migrate
-- ============================================================================

ALTER TABLE `questions`
  MODIFY COLUMN `question_type` ENUM('single_choice', 'multiple_choice', 'true_false', 'short_answer') NOT NULL DEFAULT 'single_choice',
  ADD COLUMN `correct_answer_text` VARCHAR(500) NULL DEFAULT NULL COMMENT 'Đáp án chuẩn cho câu trả lời ngắn (hỗ trợ nhiều đáp án cách nhau bởi |)' AFTER `question_type`;

ALTER TABLE `attempt_details`
  ADD COLUMN `answer_text` TEXT NULL DEFAULT NULL COMMENT 'Câu trả lời ngắn hoặc JSON lựa chọn Đúng/Sai 4 ý của học sinh' AFTER `selected_option_id`;
