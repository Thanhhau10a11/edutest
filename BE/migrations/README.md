# Hướng dẫn chạy Database Migrations (Local & VPS)

Thư mục này chứa các migration cập nhật cấu trúc MySQL cho bộ 10 tính năng mới của EduTest.

## Cách chạy trên Local hoặc VPS (An toàn, chạy lại nhiều lần không lỗi)

```bash
cd BE
npm run migrate
```

Hoặc chạy trực tiếp:
```bash
node migrations/run_migrations.js
```

## Những gì Migration `001_add_10_features_schema` sẽ cập nhật:
1. Bảng `questions`: thêm cột `topic` (chủ đề/chương) và `difficulty` (`nhan_biet`, `thong_hieu`, `van_dung`, `van_dung_cao`).
2. Bảng `exams`: thêm cột `status` (`draft`, `published`) và `matrix_config` (JSON cấu hình ma trận).
3. Bảng `exam_attempts`: thêm cột `teacher_note` và `teacher_note_updated_at` (ghi chú giáo viên).
4. Tạo mới bảng `cheat_logs` (lưu lịch sử cảnh báo gian lận).
5. Tạo mới bảng `audit_logs` (lưu nhật ký hoạt động hệ thống cho Admin).
6. Tạo bảng `schema_migrations` để tự động đánh dấu các migration đã chạy.

> Lưu ý: File SQL tham khảo đầy đủ nằm tại `001_add_10_features_schema.sql`. Khuyến nghị dùng `npm run migrate` vì script tự kiểm tra cột/bảng tồn tại trước khi cập nhật.
