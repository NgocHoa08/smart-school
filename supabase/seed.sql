-- =========================================================================================
-- DỮ LIỆU MẪU CHUẨN TRƯỜNG PHỔ THÔNG VIỆT NAM (SEED DATA CHO 2 TRƯỜNG ĐỂ KIỂM CHỨNG RLS)
-- Trường 1: THPT Chuyên Chu Văn An (school_id: 11111111-1111-4111-8111-111111111111)
-- Trường 2: THCS Nguyễn Du         (school_id: 22222222-2222-4222-8222-222222222222)
-- =========================================================================================

SET LOCAL app.system_bypass_rls = 'on';

-- 1. Khởi tạo 2 Trường học (Multi-tenant)
INSERT INTO public.schools (school_id, moet_school_code, school_name, school_level, province_name, ward_name, seal_cert_serial, wan_status, tenant_settings)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'HN-THPT-CVA-001', 'Trường THPT Chu Văn An', 'UPPER_SECONDARY', 'Thành phố Hà Nội', 'Phường Thụy Khuê', 'VNPT-CA-ORG-HN-CVA-2026-9981', 'ONLINE', '{"gradingRegulation":"TT22_2021","aiSandboxEnabled":true,"edgeNodeIp":"10.20.0.10"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'HN-THCS-ND-002', 'Trường THCS Nguyễn Du', 'LOWER_SECONDARY', 'Thành phố Hà Nội', 'Phường Hàng Gai', 'VIETTEL-CA-ORG-HN-ND-2026-4412', 'ONLINE', '{"gradingRegulation":"TT22_2021","aiSandboxEnabled":true,"edgeNodeIp":"10.20.0.20"}'::jsonb)
ON CONFLICT (school_id) DO NOTHING;

-- 2. Danh mục chuẩn ngành GDĐT (M6.1 Master Data — GDPT 2018)
INSERT INTO public.mdm_catalog_items (catalog_type, code, name, moet_external_code, grade_band, grading_type)
VALUES
  ('SUBJECT_GDPT2018', 'TOAN', 'Toán học', 'MOET_SUB_01', 'ALL', 'NUMERIC_AND_COMMENT'),
  ('SUBJECT_GDPT2018', 'NGU_VAN', 'Ngữ văn', 'MOET_SUB_02', 'ALL', 'NUMERIC_AND_COMMENT'),
  ('SUBJECT_GDPT2018', 'TIENG_ANH', 'Tiếng Anh', 'MOET_SUB_03', 'ALL', 'NUMERIC_AND_COMMENT'),
  ('SUBJECT_GDPT2018', 'TIN_AI', 'Tin học & Trí tuệ nhân tạo (QĐ 3439)', 'MOET_SUB_08', 'ALL', 'NUMERIC_AND_COMMENT'),
  ('SUBJECT_GDPT2018', 'VAT_LY', 'Vật lí', 'MOET_SUB_04', 'UPPER_SECONDARY', 'NUMERIC_AND_COMMENT'),
  ('SUBJECT_GDPT2018', 'GDTC', 'Giáo dục thể chất', 'MOET_SUB_11', 'ALL', 'COMMENT_ONLY'),
  ('ETHNICITY', '01', 'Kinh', 'DT_01', 'ALL', 'COMMENT_ONLY'),
  ('ETHNICITY', '02', 'Tày', 'DT_02', 'ALL', 'COMMENT_ONLY')
ON CONFLICT (catalog_type, code) DO NOTHING;

-- 3. Tài khoản Người dùng Đa vai trò (M2.1 IdP — Mật khẩu demo chung: Demo@2026)
INSERT INTO public.iam_users (user_id, school_id, username, password_hash, full_name, email, phone_masked, primary_role, mfa_enabled, mfa_secret)
VALUES
  -- Trường 1: THPT Chu Văn An (Đủ đại diện 5 Cổng + Văn thư + Y tế + Kế toán)
  ('a0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'hieutruong.cva', 'Demo@2026', 'TS. Nguyễn Minh Đức', 'duc.nm@chuvanan.edu.vn', '0912***889', 'PRINCIPAL', true, 'OTP-686868'),
  ('a0000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'gvcn.toan.cva', 'Demo@2026', 'ThS. Trần Thu Hà (GV Toán & GVCN 10A1)', 'ha.tt@chuvanan.edu.vn', '0988***234', 'HOMEROOM_TEACHER', true, 'OTP-123456'),
  ('a0000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'gv.van.cva', 'Demo@2026', 'Cô Lê Phương Thảo (TTCM Ngữ văn)', 'thao.lp@chuvanan.edu.vn', '0977***512', 'HEAD_OF_DEPT', true, 'OTP-123456'),
  ('a0000001-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'gv.tinai.cva', 'Demo@2026', 'Thầy Phạm Quốc Bảo (GV Tin học & AI)', 'bao.pq@chuvanan.edu.vn', '0904***771', 'SUBJECT_TEACHER', true, 'OTP-123456'),
  ('a0000001-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'vanthu.cva', 'Demo@2026', 'Bà Đỗ Thị Lan (Văn thư giữ dấu số)', 'lan.dt@chuvanan.edu.vn', '0915***330', 'CLERK_SEAL', true, 'OTP-999999'),
  ('a0000001-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'hs.an.10a1', 'Demo@2026', 'Hoàng Gia An', 'an.hg.10a1@hs.chuvanan.edu.vn', '0936***101', 'STUDENT', false, null),
  ('a0000001-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'hs.binh.10a1', 'Demo@2026', 'Vũ Minh Bình', 'binh.vm.10a1@hs.chuvanan.edu.vn', '0936***102', 'STUDENT', false, null),
  ('a0000001-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111', 'ph.hoangnam', 'Demo@2026', 'Ông Hoàng Văn Nam (PH em Gia An)', 'nam.hv@gmail.com', '0913***678', 'PARENT', false, null),
  ('a0000001-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111', 'admin.cva', 'Demo@2026', 'KS. Trương Ngọc Hoà (Quản trị CNTT Trường)', 'huy.nq@chuvanan.edu.vn', '0945***900', 'SCHOOL_ADMIN', true, 'OTP-888888'),
  ('a0000001-0000-4000-8000-000000000010', '11111111-1111-4111-8111-111111111111', 'yte.cva', 'Demo@2026', 'BS. Bùi Thanh Mai (Y tế học đường)', 'mai.bt@chuvanan.edu.vn', '0962***411', 'SCHOOL_NURSE', true, 'OTP-444444'),

  -- Trường 2: THCS Nguyễn Du (Để kiểm chứng cô lập Multi-tenant RLS school_id)
  ('b0000002-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'hieutruong.nd', 'Demo@2026', 'ThS. Phan Thanh Tùng (HT THCS Nguyễn Du)', 'tung.pt@nguyendu.edu.vn', '0919***222', 'PRINCIPAL', true, 'OTP-686868'),
  ('b0000002-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'gvcn.nd', 'Demo@2026', 'Cô Đặng Minh Châu (GVCN 8A1)', 'chau.dm@nguyendu.edu.vn', '0982***333', 'HOMEROOM_TEACHER', true, 'OTP-123456')
ON CONFLICT (user_id) DO NOTHING;

-- 4. Xác minh VNeID mẫu (M2.2) & Ủy quyền kiêm nhiệm (M2.4)
INSERT INTO public.identity_verifications (school_id, user_id, provider, assurance_level, encrypted_citizen_ref, verification_status)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000001', 'VNEID', 2, 'ENC_KMS_VNEID_001078001234', 'VERIFIED'),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000002', 'VNEID', 2, 'ENC_KMS_VNEID_001189005678', 'VERIFIED'),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000008', 'VNEID', 2, 'ENC_KMS_VNEID_001082009876', 'VERIFIED');

INSERT INTO public.authz_role_bindings (school_id, user_id, role_code, scope_json)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000002', 'SUBJECT_TEACHER', '{"subjects":["TOAN"],"classes":["10A1"]}'::jsonb),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000003', 'SUBJECT_TEACHER', '{"subjects":["NGU_VAN"],"classes":["10A1"]}'::jsonb);

-- 5. Năm học, Lớp học, Hồ sơ Học sinh, Nhân sự, Giám hộ, Phân công & Thời khóa biểu (M3.1)
INSERT INTO public.sis_academic_years (academic_year_id, school_id, year_name, current_semester, is_current)
VALUES
  ('c1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '2026-2027', 1, true),
  ('c2000002-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', '2026-2027', 1, true)
ON CONFLICT (academic_year_id) DO NOTHING;

INSERT INTO public.sis_classes (class_id, school_id, academic_year_id, class_name, grade_level, homeroom_teacher_id, room_code)
VALUES
  ('d1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', '10A1', 10, 'a0000001-0000-4000-8000-000000000002', 'P.201-SMART'),
  ('d2000002-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'c2000002-0000-4000-8000-000000000001', '8A1', 8, 'b0000002-0000-4000-8000-000000000002', 'P.102-ND')
ON CONFLICT (class_id) DO NOTHING;

INSERT INTO public.sis_students (student_id, school_id, user_id, moet_student_code, full_name, date_of_birth, gender, ethnicity_code, current_class_id, policy_exemption_pct, encrypted_citizen_id)
VALUES
  ('e1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000006', 'MOET-HS-261001', 'Hoàng Gia An', '2011-04-15', 'Nam', '01', 'd1000001-0000-4000-8000-000000000001', 0, 'ENC_AES256_001211004512'),
  ('e1000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000007', 'MOET-HS-261002', 'Vũ Minh Bình', '2011-08-22', 'Nam', '01', 'd1000001-0000-4000-8000-000000000001', 50, 'ENC_AES256_001211008931'),
  ('e1000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', null, 'MOET-HS-261003', 'Nguyễn Ngọc Khánh Linh', '2011-01-10', 'Nữ', '01', 'd1000001-0000-4000-8000-000000000001', 0, 'ENC_AES256_001311002219'),
  ('e1000001-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', null, 'MOET-HS-261004', 'Nông Đức Minh', '2011-11-03', 'Nam', '02', 'd1000001-0000-4000-8000-000000000001', 100, 'ENC_AES256_004211001105'),
  -- Học sinh thuộc Trường 2 (THCS Nguyễn Du) — để kiểm chứng Trường 1 không bao giờ nhìn thấy!
  ('e2000002-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', null, 'MOET-HS-ND8001', 'Phạm Bảo Trâm (HS Trường Nguyễn Du)', '2013-05-19', 'Nữ', '01', 'd2000002-0000-4000-8000-000000000001', 0, 'ENC_AES256_001313007712')
ON CONFLICT (student_id) DO NOTHING;

INSERT INTO public.sis_guardian_links (school_id, guardian_user_id, student_id, relationship, active)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000008', 'e1000001-0000-4000-8000-000000000001', 'Bố đẻ', true)
ON CONFLICT (guardian_user_id, student_id) DO NOTHING;

INSERT INTO public.sis_staff_profiles (school_id, user_id, moet_staff_code, department_name, qualification, digital_ai_cert_status, professional_standard_level, ca_cert_serial, ca_cert_valid_until)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000001', 'CB-CVA-001', 'Ban Giám hiệu', 'Tiến sĩ Quản lý Giáo dục', 'COMPLETED_QD3439', 'EXCELLENT', 'VGCA-PRIN-2026-0001', '2028-12-31'),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000002', 'GV-CVA-012', 'Tổ Toán - Tin', 'Thạc sĩ Sư phạm Toán', 'COMPLETED_QD3439', 'EXCELLENT', 'VNPT-CA-TCH-2026-0102', '2027-10-15'),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000003', 'GV-CVA-025', 'Tổ Ngữ văn', 'Thạc sĩ Văn học', 'COMPLETED_QD3439', 'EXCELLENT', 'VNPT-CA-TCH-2026-0205', '2027-11-30'),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000004', 'GV-CVA-039', 'Tổ Toán - Tin', 'Kỹ sư CNTT & Sư phạm Tin', 'COMPLETED_QD3439', 'GOOD', 'VIETTEL-CA-TCH-2026-0309', '2027-09-20')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.sis_teaching_assignments (school_id, academic_year_id, class_id, subject_code, teacher_id, semester)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001', 'TOAN', 'a0000001-0000-4000-8000-000000000002', 1),
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001', 'NGU_VAN', 'a0000001-0000-4000-8000-000000000003', 1),
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001', 'TIN_AI', 'a0000001-0000-4000-8000-000000000004', 1),
  ('22222222-2222-4222-8222-222222222222', 'c2000002-0000-4000-8000-000000000001', 'd2000002-0000-4000-8000-000000000001', 'TOAN', 'b0000002-0000-4000-8000-000000000002', 1)
ON CONFLICT DO NOTHING;

INSERT INTO public.sis_timetable_slots (school_id, class_id, day_of_week, period_no, subject_code, teacher_id, room_code)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 2, 1, 'TOAN', 'a0000001-0000-4000-8000-000000000002', 'P.201-SMART'),
  ('11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 2, 2, 'NGU_VAN', 'a0000001-0000-4000-8000-000000000003', 'P.201-SMART'),
  ('11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 4, 3, 'TIN_AI', 'a0000001-0000-4000-8000-000000000004', 'LAB-AI-01');

-- 6. Sổ điểm điện tử M3.2 (TT 22/2021: ĐTBmhk = (Tổng ĐĐGtx + 2*GK + 3*CK) / (Số ĐĐGtx + 5))
INSERT INTO public.gb_score_entries (entry_id, school_id, academic_year_id, semester, class_id, student_id, subject_code, tx1, tx2, tx3, tx4, midterm_score, final_score, semester_avg, teacher_comment, lock_status, updated_by)
VALUES
  -- Hoàng Gia An
  ('f1000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000001', 'TOAN', 9.0, 8.5, 9.5, 9.0, 8.8, 9.2, 9.02, 'Tư duy hàm số và mô hình hóa rất sắc bén, tích cực hỗ trợ bạn.', 'OPEN', 'a0000001-0000-4000-8000-000000000002'),
  ('f1000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000001', 'NGU_VAN', 8.0, 8.5, 8.0, 8.5, 8.2, 8.5, 8.32, 'Diễn đạt nghị luận xã hội mạch lạc, dẫn chứng thuyết phục.', 'OPEN', 'a0000001-0000-4000-8000-000000000003'),
  ('f1000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000001', 'TIN_AI', 9.5, 9.0, 9.5, 9.5, 9.0, 9.5, 9.33, 'Nắm vững nguyên tắc đạo đức AI và kiểm chứng nguồn dữ liệu.', 'OPEN', 'a0000001-0000-4000-8000-000000000004'),

  -- Vũ Minh Bình (Có dấu hiệu tụt dốc môn Toán để minh họa Early Warning M5.3)
  ('f1000001-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000002', 'TOAN', 6.5, 5.5, 4.8, 5.0, 5.2, 5.5, 5.41, 'Cần củng cố lại phần tập xác định và đồ thị hàm bậc hai.', 'OPEN', 'a0000001-0000-4000-8000-000000000002'),
  ('f1000001-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000002', 'NGU_VAN', 7.5, 7.0, 7.5, 7.0, 7.2, 7.5, 7.32, 'Có cố gắng trong thảo luận nhóm.', 'OPEN', 'a0000001-0000-4000-8000-000000000003'),
  ('f1000001-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000002', 'TIN_AI', 8.0, 7.5, 8.0, 8.0, 7.8, 8.0, 7.90, 'Thực hành tốt bài tập phân loại dữ liệu.', 'OPEN', 'a0000001-0000-4000-8000-000000000004'),

  -- Nguyễn Ngọc Khánh Linh
  ('f1000001-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000003', 'TOAN', 8.5, 9.0, 8.8, 9.0, 9.0, 9.2, 8.99, 'Trình bày lời giải chặt chẽ, sáng tạo.', 'OPEN', 'a0000001-0000-4000-8000-000000000002'),
  ('f1000001-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000003', 'NGU_VAN', 9.0, 9.2, 9.0, 9.5, 9.0, 9.2, 9.14, 'Cảm thụ văn học sâu sắc, giàu cảm xúc.', 'OPEN', 'a0000001-0000-4000-8000-000000000003'),
  ('f1000001-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000003', 'TIN_AI', 8.8, 9.0, 9.0, 9.2, 8.8, 9.0, 8.96, 'Thiết kế giải pháp AI cộng đồng rất ý nghĩa.', 'OPEN', 'a0000001-0000-4000-8000-000000000004')
ON CONFLICT DO NOTHING;

INSERT INTO public.gb_conduct_summaries (school_id, academic_year_id, semester, student_id, conduct_rating, academic_rating, unexcused_absences, excused_absences, homeroom_comment)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'e1000001-0000-4000-8000-000000000001', 'TOT', 'TOT', 0, 1, 'Chăm ngoan, gương mẫu, tích cực tham gia CLB STEM & AI nhà trường.'),
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'e1000001-0000-4000-8000-000000000002', 'KHA', 'DAT', 2, 1, 'Hòa đồng với tập thể, cần đi học đúng giờ và chủ động hỏi bài môn Toán.'),
  ('11111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', 1, 'e1000001-0000-4000-8000-000000000003', 'TOT', 'TOT', 0, 0, 'Lớp phó học tập trách nhiệm, đạt kết quả xuất sắc toàn diện.')
ON CONFLICT DO NOTHING;

-- 7. Học bạ số Pháp lý M3.3 (1 bản đang ở bước ký dở dang + 1 bản đã đóng dấu ISSUED_LOCKED để test cả Ký 4 bước & Đính chính!)
INSERT INTO public.transcript_packages (transcript_id, school_id, academic_year_id, student_id, class_id, version_no, status, snapshot_json, xml_payload, sha256_digest, tsa_timestamp)
VALUES
  (
    '77000001-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'c1000001-0000-4000-8000-000000000001',
    'e1000001-0000-4000-8000-000000000001',
    'd1000001-0000-4000-8000-000000000001',
    1,
    'SUBJECT_SIGNING',
    '{"studentName":"Hoàng Gia An","moetCode":"MOET-HS-261001","className":"10A1","conduct":"TOT","academic":"TOT","scores":[{"subject":"TOAN","avg":9.02},{"subject":"NGU_VAN","avg":8.32},{"subject":"TIN_AI","avg":9.33}]}'::jsonb,
    '<HocBaSo version="1.0" moetCode="MOET-HS-261001" school="HN-THPT-CVA-001"><Diem TOAN="9.02" NGU_VAN="8.32" TIN_AI="9.33"/></HocBaSo>',
    'a3f5c891d2e407689123bcdef0123456789abcdef0123456789abcdef0123456',
    null
  ),
  (
    '77000001-0000-4000-8000-000000000003',
    '11111111-1111-4111-8111-111111111111',
    'c1000001-0000-4000-8000-000000000001',
    'e1000001-0000-4000-8000-000000000003',
    'd1000001-0000-4000-8000-000000000001',
    1,
    'ISSUED_LOCKED',
    '{"studentName":"Nguyễn Ngọc Khánh Linh","moetCode":"MOET-HS-261003","className":"10A1","conduct":"TOT","academic":"TOT","scores":[{"subject":"TOAN","avg":8.99},{"subject":"NGU_VAN","avg":9.14},{"subject":"TIN_AI","avg":8.96}]}'::jsonb,
    '<HocBaSo version="1.0" moetCode="MOET-HS-261003" school="HN-THPT-CVA-001" sealed="true"><Diem TOAN="8.99" NGU_VAN="9.14" TIN_AI="8.96"/></HocBaSo>',
    'e9b1d452a7c8901234567890abcdef1234567890abcdef1234567890abcdef99',
    now() - interval '2 days'
  )
ON CONFLICT (transcript_id) DO NOTHING;

INSERT INTO public.transcript_signatures (school_id, transcript_id, step_order, signer_role, subject_code, signer_user_id, cert_serial, signature_hash)
VALUES
  -- Hoàng Gia An đã có chữ ký Bước 1 của GV Toán, đang chờ GV Văn & Tin ký xong Bước 1 -> GVCN Bước 2 -> HT Bước 3 -> Dấu trường Bước 4
  ('11111111-1111-4111-8111-111111111111', '77000001-0000-4000-8000-000000000001', 1, 'SUBJECT_TEACHER', 'TOAN', 'a0000001-0000-4000-8000-000000000002', 'VNPT-CA-TCH-2026-0102', 'SIG_SHA256_STEP1_TOAN_AN'),
  -- Khánh Linh đã hoàn tất đủ 4 chủ thể
  ('11111111-1111-4111-8111-111111111111', '77000001-0000-4000-8000-000000000003', 1, 'SUBJECT_TEACHER', 'ALL_SUBJECTS', 'a0000001-0000-4000-8000-000000000002', 'VNPT-CA-TCH-2026-0102', 'SIG_SHA256_STEP1_LINH'),
  ('11111111-1111-4111-8111-111111111111', '77000001-0000-4000-8000-000000000003', 2, 'HOMEROOM_TEACHER', null, 'a0000001-0000-4000-8000-000000000002', 'VNPT-CA-TCH-2026-0102', 'SIG_SHA256_STEP2_LINH'),
  ('11111111-1111-4111-8111-111111111111', '77000001-0000-4000-8000-000000000003', 3, 'PRINCIPAL', null, 'a0000001-0000-4000-8000-000000000001', 'VGCA-PRIN-2026-0001', 'SIG_SHA256_STEP3_LINH'),
  ('11111111-1111-4111-8111-111111111111', '77000001-0000-4000-8000-000000000003', 4, 'SCHOOL_SEAL', null, 'a0000001-0000-4000-8000-000000000005', 'VNPT-CA-ORG-HN-CVA-2026-9981', 'SIG_SHA256_STEP4_SEAL_TSA_LINH');

-- 8. Tài chính VietQR, Thiết bị Lớp thông minh & Y tế (M3.4)
INSERT INTO public.fin_invoices (invoice_id, school_id, student_id, title, base_amount, exemption_amount, net_amount, vietqr_Dynamic_ref, status, einvoice_no, paid_at)
VALUES
  ('88000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000001', 'Khoản thu Học kỳ I & Học liệu số STEM (2026-2027)', 1550000, 0, 1550000, 'VIETQR-CVA-261001-HK1', 'UNPAID', null, null),
  ('88000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000002', 'Khoản thu Học kỳ I & Học liệu số STEM (Giảm 50% diện CS)', 1550000, 775000, 775000, 'VIETQR-CVA-261002-HK1', 'PAID', 'HD-DT-0098124', now() - interval '5 days')
ON CONFLICT (invoice_id) DO NOTHING;

INSERT INTO public.asset_equipments (asset_id, school_id, qr_code, asset_name, category, room_code, vlan_id, usage_hours, health_status, last_maintained_at)
VALUES
  ('89000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'QR-IFP-P201', 'Màn hình tương tác thông minh 86" 4K (Phòng 10A1)', 'INTERACTIVE_BOARD', 'P.201-SMART', 40, 342, 'GOOD', '2026-10-01'),
  ('89000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'QR-EDGE-SRV01', 'School Edge Appliance (Offline Cache 4TB NVMe)', 'EDGE_APPLIANCE', 'SERVER-ROOM', 20, 2160, 'GOOD', '2026-11-15'),
  ('89000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'QR-STUDIO-CAM1', 'Hệ thống Ghi hình Bài giảng Tự động Phòng Studio', 'STUDIO_GEAR', 'STUDIO-01', 40, 128, 'GOOD', '2026-11-01'),
  ('89000001-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'QR-VR-LAB01', 'Bộ 20 Kính Thực tế ảo VR/AR Mô phỏng Vật lí - Hóa - Sinh', 'STEM_VR_KIT', 'LAB-STEM-VR', 30, 95, 'MAINTENANCE_NEEDED', '2026-09-05')
ON CONFLICT (asset_id) DO NOTHING;

INSERT INTO public.health_student_records (school_id, student_id, bhyt_code_masked, height_cm, weight_kg, vision_note, pe_safety_flag, allergy_canteen_flag, encrypted_medical_detail)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000001', 'HS40101***8821', 168.5, 58.0, '10/10 hai mắt', 'Bình thường - Đủ sức khỏe thi đấu thể thao', 'Dị ứng nhẹ hải sản có vỏ (Tôm/Cua) — Lưu ý bếp bán trú', 'AES256GCM:KMS_CVA:Tiền sử dị ứng hải sản mức độ 1, không có bệnh lý tim mạch.'),
  ('11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000002', 'HS40101***8822', 165.0, 54.5, 'Cận 1.5D (đeo kính)', 'Lưu ý tránh chạy bền cường độ quá cao khi thời tiết lạnh', 'Không ghi nhận dị ứng thực phẩm', 'AES256GCM:KMS_CVA:Viêm mũi dị ứng thời tiết, theo dõi hô hấp mùa đông.')
ON CONFLICT (student_id) DO NOTHING;

-- 9. Kho Học liệu số LCMS (M4.2 — đủ các trạng thái Duyệt 2 cấp), LMS (M4.1) & Khảo thí (M4.3)
INSERT INTO public.lcms_materials (material_id, school_id, title, format_type, subject_code, grade_level, topic_gdpt2018, author_id, object_storage_key, virus_scan_status, review_status, dept_reviewer_id, dept_review_note, bgh_approver_id, edge_precached, summary_for_rag)
VALUES
  (
    '91000001-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'Hàm số bậc hai y = ax² + bx + c và Ứng dụng tối ưu thực tiễn',
    'STUDIO_VIDEO_HLS',
    'TOAN',
    10,
    'Chương III — Hàm số bậc hai và đồ thị (GDPT 2018)',
    'a0000001-0000-4000-8000-000000000002',
    's3://edu-prod/11111111/lcms/toan10-ham-bac-hai/master.m3u8',
    'CLEAN',
    'PUBLISHED_APPROVED',
    'a0000001-0000-4000-8000-000000000002',
    'Đạt chuẩn yêu cầu cần đạt Toán 10, ví dụ cầu parabol rất trực quan.',
    'a0000001-0000-4000-8000-000000000001',
    true,
    'Hàm số bậc hai có dạng y = ax^2 + bx + c (a != 0). Đỉnh parabol I có hoành độ x = -b/(2a) và tung độ y = -Delta/(4a). Nếu a > 0 hàm số đạt giá trị nhỏ nhất tại x = -b/(2a); nếu a < 0 hàm số đạt giá trị lớn nhất tại x = -b/(2a).'
  ),
  (
    '91000001-0000-4000-8000-000000000002',
    '11111111-1111-4111-8111-111111111111',
    'Mô phỏng 3D/VR: Nhận diện Thiên kiến Dữ liệu & Đạo đức AI Học đường (QĐ 3439)',
    'STEM_VR_3D',
    'TIN_AI',
    10,
    'Miền năng lực Đạo đức AI & Thiết kế hệ thống AI (QĐ 3439)',
    'a0000001-0000-4000-8000-000000000004',
    's3://edu-prod/11111111/lcms/ai10-dao-duc-ai/scene.glb',
    'CLEAN',
    'DEPT_REVIEW_PENDING',
    null,
    null,
    null,
    false,
    'Theo Quyết định 3439/QĐ-BGDĐT và Luật AI 134/2025, học sinh cần kiểm chứng nguồn trích dẫn của AI, nhận biết hiện tượng ảo giác (hallucination), bảo vệ dữ liệu cá nhân và không dùng AI làm hộ bài tập.'
  ),
  (
    '91000001-0000-4000-8000-000000000003',
    '11111111-1111-4111-8111-111111111111',
    'Chuyên đề Đọc hiểu Văn bản Nghị luận Hiện đại — Kỹ năng lập luận',
    'SCORM_HTML5',
    'NGU_VAN',
    10,
    'Đọc hiểu và Viết văn bản nghị luận xã hội (Ngữ văn 10)',
    'a0000001-0000-4000-8000-000000000003',
    's3://edu-prod/11111111/lcms/van10-nghi-luan/index.html',
    'CLEAN',
    'BGH_APPROVAL_PENDING',
    'a0000001-0000-4000-8000-000000000003',
    'Tổ Ngữ văn đã thẩm định đạt 96/100 điểm, kính trình BGH phê duyệt phát hành.',
    null,
    false,
    'Văn bản nghị luận xây dựng trên hệ thống luận điểm, lý lẽ và bằng chứng xác thực nhằm thuyết phục người đọc về một vấn đề tư tưởng, đạo lý hoặc hiện tượng đời sống.'
  )
ON CONFLICT (material_id) DO NOTHING;

INSERT INTO public.lms_course_sections (section_id, school_id, class_id, subject_code, teacher_id, section_title)
VALUES
  ('92000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 'TOAN', 'a0000001-0000-4000-8000-000000000002', 'Toán 10A1 — Học tập kết hợp (Blended Learning)'),
  ('92000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 'TIN_AI', 'a0000001-0000-4000-8000-000000000004', 'Tin học & Giáo dục AI 10A1 (Khung QĐ 3439)'),
  ('92000001-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'd1000001-0000-4000-8000-000000000001', 'NGU_VAN', 'a0000001-0000-4000-8000-000000000003', 'Ngữ văn 10A1 — Đọc hiểu & Nghị luận xã hội')
ON CONFLICT (section_id) DO NOTHING;

INSERT INTO public.lms_assignments (assignment_id, school_id, section_id, material_id, title, pedagogical_step, rubric_criteria, due_at)
VALUES
  ('93000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '92000001-0000-4000-8000-000000000001', '91000001-0000-4000-8000-000000000001', 'Bài toán thực tế: Tìm độ cao cực đại của vòm cổng Parabol', 'VAN_DUNG', 'Xác định đúng hệ trục tọa độ (3đ) · Lập đúng phương trình y=ax²+bx+c (4đ) · Kết luận thực tế có đơn vị (3đ)', now() + interval '3 days')
ON CONFLICT (assignment_id) DO NOTHING;

INSERT INTO public.exam_sessions (exam_id, school_id, class_id, subject_code, title, target_gradebook_col, duration_minutes, matrix_summary, questions_json, status)
VALUES
  (
    '94000001-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'd1000001-0000-4000-8000-000000000001',
    'TOAN',
    'Kiểm tra Đánh giá Thường xuyên Lần 4 — Hàm số Bậc hai (Cấu trúc mới Bộ GDĐT)',
    'tx4',
    30,
    'Nhận biết: 40% · Thông hiểu: 30% · Vận dụng: 20% · Vận dụng cao: 10%',
    '[
      {"id":"q1","level":"NHAN_BIET","question":"Hoành độ đỉnh của parabol y = 2x² - 8x + 5 là bao nhiêu?","options":["x = 2","x = -2","x = 4","x = 1"],"correctIndex":0,"points":3.5},
      {"id":"q2","level":"THONG_HIEU","question":"Hàm số y = -x² + 4x - 1 đồng biến trên khoảng nào sau đây?","options":["(-∞; 2)","(2; +∞)","(-∞; 4)","(0; 4)"],"correctIndex":0,"points":3.5},
      {"id":"q3","level":"VAN_DUNG","question":"Giá trị nhỏ nhất của hàm số y = x² - 6x + 12 trên R bằng bao nhiêu?","options":["3","12","-3","6"],"correctIndex":0,"points":3.0}
    ]'::jsonb,
    'OPEN'
  )
ON CONFLICT (exam_id) DO NOTHING;

-- Đẩy sẵn 1 Điểm đề xuất (ProposedScore) chờ GV Toán duyệt vào Sổ điểm M3.2
INSERT INTO public.gb_proposed_scores (proposal_id, school_id, exam_id, class_id, student_id, subject_code, target_column, proposed_score, status)
VALUES
  ('95000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '94000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001', 'e1000001-0000-4000-8000-000000000002', 'TOAN', 'tx4', 6.80, 'PENDING_TEACHER')
ON CONFLICT (proposal_id) DO NOTHING;

-- 10. Cảnh báo sớm M5.3 (Chờ GVCN kiểm duyệt — Human-in-the-loop) & Đầu việc "6 rõ" M5.4
INSERT INTO public.ews_alerts (alert_id, school_id, student_id, class_id, subject_code, severity, explainable_reasons, status)
VALUES
  (
    '96000001-0000-4000-8000-000000000001',
    '11111111-1111-4111-8111-111111111111',
    'e1000001-0000-4000-8000-000000000002',
    'd1000001-0000-4000-8000-000000000001',
    'TOAN',
    'HIGH_ATTENTION',
    '[
      "Điểm thường xuyên Toán giảm 3 lần liên tiếp: 6.5 -> 5.5 -> 4.8 (dưới ngưỡng an toàn 5.0)",
      "Vắng mặt không phép 2 buổi sáng thứ Hai trong 3 tuần gần nhất (nguồn: Điểm danh Lớp thông minh M4.4)",
      "Chưa hoàn thành 2 bài luyện tập Đồ thị hàm bậc hai trên LMS (completion_rate = 45%)"
    ]'::jsonb,
    'PENDING_TEACHER_REVIEW'
  )
ON CONFLICT (alert_id) DO NOTHING;

INSERT INTO public.bi_six_clear_tasks (school_id, clear_person, clear_work, clear_deadline, clear_responsibility, clear_deliverable, clear_authority, progress_pct, status)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'ThS. Trần Thu Hà & Các GVCN Khối 10', 'Hoàn thành 100% ký số Học bạ Học kỳ I chuỗi 4 chủ thể', '2027-01-15', 'Tổ Học vụ + Văn thư + CNTT phối hợp kiểm tra chứng thư OCSP', '100% gói XML/PDF-A trạng thái ISSUED_LOCKED khớp CSDL ngành', 'Hiệu trưởng TS. Nguyễn Minh Đức', 78, 'ON_TRACK'),
  ('11111111-1111-4111-8111-111111111111', 'Cô Lê Phương Thảo & Các TTCM', 'Thẩm định & chuẩn hóa 60 học liệu số dùng chung học kỳ II', '2026-12-25', 'Phòng Studio + Tổ Tin học hỗ trợ chuyển mã HLS & quét mã độc', '60 học liệu đạt trạng thái PUBLISHED_APPROVED trên LCMS', 'Phó Hiệu trưởng chuyên môn / Hiệu trưởng', 65, 'ON_TRACK'),
  ('11111111-1111-4111-8111-111111111111', 'Thầy Phạm Quốc Bảo (Tổ Toán - Tin)', 'Triển khai chuyên đề thực hành AI Sandbox QĐ 3439 cho toàn khối 10', '2026-12-20', 'Cán bộ DPO kiểm tra cấu hình PII Redaction Proxy M7.2', '100% học sinh khối 10 hoàn thành hồ sơ dự án Đạo đức AI', 'Hiệu trưởng TS. Nguyễn Minh Đức', 45, 'AT_RISK');

-- 11. Đơn từ Phụ huynh M1.4, Sổ Đồng thuận Luật 91 M7.2, Hàng đợi Outbox/DLQ M6.3 & Hạ tầng 5 VLAN M7.6
INSERT INTO public.portal_parent_requests (school_id, request_type, student_id, guardian_user_id, applicant_name, reason, from_date, to_date, vneid_verified, status)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'LEAVE_ABSENCE', 'e1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000008', 'Ông Hoàng Văn Nam', 'Xin phép cho cháu Gia An nghỉ tiết 1 sáng thứ Sáu đi khám định kỳ răng hàm mặt tại BV Hữu Nghị Việt Nam - Cuba.', CURRENT_DATE + 1, CURRENT_DATE + 1, true, 'PENDING');

INSERT INTO public.privacy_consent_records (school_id, student_id, guardian_user_id, purpose_code, purpose_description, retention_months, granted)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000008', 'AI_LEARNING_ANALYTICS', 'Cho phép phân tích dữ liệu học tập ĐÃ ẨN DANH PII để gợi ý lộ trình ôn tập cá nhân hóa (Luật 91/2025)', 12, true),
  ('11111111-1111-4111-8111-111111111111', 'e1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000008', 'EXTRACURRICULAR_MEDIA', 'Đăng tải hình ảnh tập thể trong bản tin hoạt động CLB STEM nhà trường', 24, true)
ON CONFLICT DO NOTHING;

INSERT INTO public.integration_outbox_events (event_id, school_id, event_type, idempotency_key, partition_key, target_connector, payload, status, retry_count, last_error)
VALUES
  ('97000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'TranscriptIssuedEvent', 'IDEMP-TRANSCRIPT-77000003-V1', 'e1000001-0000-4000-8000-000000000003', 'MOET_CSDL', '{"transcriptId":"77000001-0000-4000-8000-000000000003","moetCode":"MOET-HS-261003","version":1}'::jsonb, 'DELIVERED', 0, null),
  ('97000001-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'StudentProfileSyncEvent', 'IDEMP-STU-261004-SYNC', 'e1000001-0000-4000-8000-000000000004', 'MOET_CSDL', '{"studentId":"e1000001-0000-4000-8000-000000000004","moetCode":"MOET-HS-261004","wardCode":"OLD_WARD_09"}'::jsonb, 'DLQ', 3, 'MOET_422_MAPPING: Mã phường cũ OLD_WARD_09 cần ánh xạ sang mã địa giới hành chính mới tại Master Data M6.1')
ON CONFLICT (event_id) DO NOTHING;

INSERT INTO public.ops_dr_drills (school_id, scenario_name, measured_rpo_minutes, measured_rto_minutes, checksum_verified, status)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Diễn tập Khôi phục CSDL Sổ điểm & Học bạ số Quý IV/2026 từ WAL Archive sang Staging', 4.5, 38.0, true, 'PASSED');

INSERT INTO public.infra_vlan_segments (school_id, vlan_id, vlan_name, cidr_subnet, isolation_policy, active_devices, health_status)
VALUES
  ('11111111-1111-4111-8111-111111111111', 10, 'VLAN 10 — Quản trị, Học vụ & Kế toán', '10.10.0.0/24', 'Chặn tuyệt đối từ VLAN 30/40/50; bắt buộc 802.1X', 18, 'HEALTHY'),
  ('11111111-1111-4111-8111-111111111111', 20, 'VLAN 20 — Giáo viên & School Edge Server', '10.20.0.0/23', 'WPA3-Enterprise; ưu tiên QoS luồng bài giảng HLS', 64, 'HEALTHY'),
  ('11111111-1111-4111-8111-111111111111', 30, 'VLAN 30 — Phòng máy Khảo thí & Học sinh', '10.30.0.0/22', 'Bật Client Isolation giờ thi; DNS Safe-School Filter', 142, 'HEALTHY'),
  ('11111111-1111-4111-8111-111111111111', 40, 'VLAN 40 — IoT Bảng tương tác, Studio & Camera', '10.40.0.0/24', 'Chặn truy cập trực tiếp Internet; chỉ nối qua Edge Gateway', 38, 'HEALTHY'),
  ('11111111-1111-4111-8111-111111111111', 50, 'VLAN 50 — Mạng Khách (Guest Captive Portal)', '172.16.50.0/24', 'Cô lập hoàn toàn khỏi mạng nội bộ nhà trường; giới hạn 10Mbps', 11, 'HEALTHY')
ON CONFLICT (school_id, vlan_id) DO NOTHING;

-- 12. Bản ghi Khởi nguyên Nhật ký Kiểm toán Bất biến WORM (M7.3 — Trigger tự tính SHA-256 chain)
INSERT INTO public.worm_audit_logs (school_id, actor_user_id, actor_role, action_code, target_entity, target_id, before_state, after_state, reason, correlation_id, prev_hash, curr_hash)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000001', 'PRINCIPAL', 'SYSTEM_BOOTSTRAP_RLS_VERIFIED', 'schools', '11111111-1111-4111-8111-111111111111', null, '{"rlsForced":true,"wormEnabled":true}'::jsonb, 'Khởi tạo nền tảng Trường học số & kích hoạt chuỗi băm kiểm toán WORM', 'corr-genesis-001', '', ''),
  ('11111111-1111-4111-8111-111111111111', 'a0000001-0000-4000-8000-000000000005', 'CLERK_SEAL', 'TRANSCRIPT_STEP4_SEAL_ISSUED', 'transcript_packages', '77000001-0000-4000-8000-000000000003', '{"status":"PRINCIPAL_SIGNED"}'::jsonb, '{"status":"ISSUED_LOCKED","version":1}'::jsonb, 'Đóng dấu số tổ chức nhà trường + TSA hoàn tất học bạ HS Nguyễn Ngọc Khánh Linh', 'corr-genesis-002', '', '');
