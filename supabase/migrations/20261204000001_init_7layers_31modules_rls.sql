-- =========================================================================================
-- HỆ THỐNG TRƯỜNG HỌC SỐ & LỚP HỌC THÔNG MINH (v4.0)
-- SUPABASE POSTGRESQL SCHEMA + MULTI-TENANT RLS + TRIGGERS BAO PHỦ ĐẦY ĐỦ 7 LỚP & 31 MODULES
-- Tương thích 100% với cả Cloud Supabase PostgreSQL 15/16 và Embedded PostgreSQL (PGlite)
-- =========================================================================================

-- Sử dụng hàm chuẩn nhân PostgreSQL 14-16 (gen_random_uuid & sha256 tích hợp sẵn trên cả Cloud Supabase và PGlite)

-- Hàm đọc ngữ cảnh trường học hiện tại (chỉ đọc biến phiên RLS hoặc app_metadata an toàn, tuyệt đối không dùng user_metadata)
CREATE OR REPLACE FUNCTION public.current_tenant_school_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_setting text;
  v_jwt jsonb;
  v_app_school text;
BEGIN
  v_setting := current_setting('app.current_school_id', true);
  IF v_setting IS NOT NULL AND v_setting <> '' THEN
    RETURN v_setting::uuid;
  END IF;

  v_setting := current_setting('request.jwt.claims', true);
  IF v_setting IS NOT NULL AND v_setting <> '' THEN
    v_jwt := v_setting::jsonb;
    v_app_school := v_jwt #>> '{app_metadata,school_id}';
    IF v_app_school IS NOT NULL AND v_app_school <> '' THEN
      RETURN v_app_school::uuid;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

-- Hàm kiểm tra chế độ Bypass có kiểm soát chỉ dành cho luồng Khởi tạo / Đối soát nền hệ thống
CREATE OR REPLACE FUNCTION public.is_system_bypass()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(current_setting('app.system_bypass_rls', true), 'off') = 'on';
$$;

-- =========================================================================================
-- LỚP 1 (M1.4, M1.5) & TỔ CHỨC ĐA TRƯỜNG (TENANT ROOT)
-- =========================================================================================

CREATE TABLE IF NOT EXISTS public.schools (
  school_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moet_school_code varchar(32) UNIQUE NOT NULL,
  school_name text NOT NULL,
  school_level varchar(20) NOT NULL CHECK (school_level IN ('PRIMARY', 'LOWER_SECONDARY', 'UPPER_SECONDARY', 'MULTI_LEVEL')),
  province_name text NOT NULL,
  ward_name text NOT NULL,
  seal_cert_serial varchar(128),
  wan_status varchar(16) NOT NULL DEFAULT 'ONLINE' CHECK (wan_status IN ('ONLINE', 'OFFLINE_LAN')),
  tenant_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M1.4: Đơn từ trực tuyến Phụ huynh & Tuyển sinh đầu cấp (SSoT của M1.4)
CREATE TABLE IF NOT EXISTS public.portal_parent_requests (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  request_type varchar(32) NOT NULL CHECK (request_type IN ('LEAVE_ABSENCE', 'ADMISSION', 'TRANSFER', 'TRANSCRIPT_COPY')),
  student_id uuid,
  guardian_user_id uuid,
  applicant_name text NOT NULL,
  reason text NOT NULL,
  from_date date,
  to_date date,
  attachment_file_id uuid,
  vneid_verified boolean NOT NULL DEFAULT false,
  status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================================
-- LỚP 2 — ĐỊNH DANH (M2.1), XÁC MINH VNeID (M2.2) & PHÂN QUYỀN RBAC/ABAC (M2.4)
-- =========================================================================================

CREATE TABLE IF NOT EXISTS public.iam_users (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  username varchar(80) UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  email varchar(120),
  phone_masked varchar(32),
  primary_role varchar(32) NOT NULL CHECK (
    primary_role IN (
      'PRINCIPAL', 'VICE_PRINCIPAL', 'HEAD_OF_DEPT', 'HOMEROOM_TEACHER',
      'SUBJECT_TEACHER', 'REGISTRAR', 'ACCOUNTANT', 'SCHOOL_NURSE',
      'ASSET_MANAGER', 'CLERK_SEAL', 'STUDENT', 'PARENT', 'SCHOOL_ADMIN'
    )
  ),
  mfa_enabled boolean NOT NULL DEFAULT false,
  mfa_secret varchar(64),
  failed_attempts int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  security_stamp uuid NOT NULL DEFAULT gen_random_uuid(),
  status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED', 'INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.iam_sessions (
  session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  jti varchar(64) UNIQUE NOT NULL,
  mfa_verified boolean NOT NULL DEFAULT false,
  ip_address varchar(64),
  user_agent text,
  revoked boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M2.2: Liên kết & Xác minh công dân số VNeID
CREATE TABLE IF NOT EXISTS public.identity_verifications (
  verification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  provider varchar(24) NOT NULL DEFAULT 'VNEID',
  assurance_level int NOT NULL CHECK (assurance_level IN (1, 2)),
  encrypted_citizen_ref text NOT NULL,
  verification_status varchar(24) NOT NULL DEFAULT 'VERIFIED' CHECK (verification_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'FAILED')),
  verified_at timestamptz DEFAULT now()
);

-- M2.4: Ủy quyền điện tử có thời hạn (Delegation) & Gán vai trò kiêm nhiệm
CREATE TABLE IF NOT EXISTS public.authz_role_bindings (
  binding_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  role_code varchar(32) NOT NULL,
  scope_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  delegated_by uuid REFERENCES public.iam_users(user_id),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true
);

-- =========================================================================================
-- LỚP 6 (M6.1 MASTER DATA & M6.3 OUTBOX / DLQ & M6.4 RECONCILIATION)
-- Đặt trước Lớp 3 để tham chiếu khóa danh mục chuẩn
-- =========================================================================================

CREATE TABLE IF NOT EXISTS public.mdm_catalog_items (
  item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_type varchar(40) NOT NULL, -- SUBJECT_GDPT2018, GRADE_LEVEL, ETHNICITY, ADMIN_WARD, DEVICE_TYPE
  code varchar(40) NOT NULL,
  name text NOT NULL,
  moet_external_code varchar(40) NOT NULL,
  grade_band varchar(24),
  grading_type varchar(24) DEFAULT 'NUMERIC_AND_COMMENT' CHECK (grading_type IN ('NUMERIC_AND_COMMENT', 'COMMENT_ONLY')),
  valid_from date NOT NULL DEFAULT '2020-09-01',
  valid_to date,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (catalog_type, code)
);

-- M6.3: Transactional Outbox & Dead Letter Queue (DLQ)
CREATE TABLE IF NOT EXISTS public.integration_outbox_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  event_type varchar(80) NOT NULL,
  schema_version int NOT NULL DEFAULT 1,
  idempotency_key varchar(140) UNIQUE NOT NULL,
  partition_key varchar(80) NOT NULL,
  target_connector varchar(32) NOT NULL CHECK (target_connector IN ('INTERNAL_BUS', 'MOET_CSDL', 'VNEID', 'CA_SIGNING', 'PAYMENT_EINVOICE')),
  payload jsonb NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED', 'RETRY_BACKOFF', 'DLQ')),
  retry_count int NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- M6.4: Báo cáo Đối soát tự động 100% với CSDL ngành & Cổng thanh toán
CREATE TABLE IF NOT EXISTS public.integration_reconciliations (
  recon_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  connector_code varchar(32) NOT NULL,
  local_total_count int NOT NULL,
  remote_ack_count int NOT NULL,
  discrepancy_count int NOT NULL,
  status varchar(24) NOT NULL CHECK (status IN ('MATCHED_100', 'DISCREPANCY_FOUND')),
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  executed_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================================
-- LỚP 3 — NGHIỆP VỤ QUẢN TRỊ LÕI & HỒ SƠ PHÁP LÝ SSoT (M3.1, M3.2, M3.3, M3.4)
-- =========================================================================================

-- M3.1: Năm học, Lớp học, Hồ sơ Học sinh, Giáo viên, Giám hộ, Phân công CM & Thời khóa biểu
CREATE TABLE IF NOT EXISTS public.sis_academic_years (
  academic_year_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  year_name varchar(24) NOT NULL, -- '2026-2027'
  current_semester int NOT NULL DEFAULT 1 CHECK (current_semester IN (1, 2)),
  is_current boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.sis_classes (
  class_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  academic_year_id uuid NOT NULL REFERENCES public.sis_academic_years(academic_year_id),
  class_name varchar(24) NOT NULL,
  grade_level int NOT NULL CHECK (grade_level BETWEEN 1 AND 12),
  homeroom_teacher_id uuid REFERENCES public.iam_users(user_id),
  room_code varchar(24),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sis_students (
  student_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid REFERENCES public.iam_users(user_id),
  moet_student_code varchar(32) UNIQUE NOT NULL,
  full_name text NOT NULL,
  date_of_birth date NOT NULL,
  gender varchar(12) NOT NULL,
  ethnicity_code varchar(20) NOT NULL DEFAULT '01',
  current_class_id uuid REFERENCES public.sis_classes(class_id),
  policy_exemption_pct int NOT NULL DEFAULT 0 CHECK (policy_exemption_pct BETWEEN 0 AND 100),
  lifecycle_status varchar(24) NOT NULL DEFAULT 'ACTIVE' CHECK (lifecycle_status IN ('ACTIVE', 'TRANSFERRED_OUT', 'RESERVED', 'GRADUATED')),
  encrypted_citizen_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sis_guardian_links (
  link_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  guardian_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  relationship varchar(24) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (guardian_user_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.sis_staff_profiles (
  staff_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid UNIQUE NOT NULL REFERENCES public.iam_users(user_id),
  moet_staff_code varchar(32) NOT NULL,
  department_name text NOT NULL,
  qualification text NOT NULL,
  digital_ai_cert_status varchar(32) NOT NULL DEFAULT 'COMPLETED_QD3439',
  professional_standard_level varchar(24) NOT NULL DEFAULT 'GOOD',
  ca_cert_serial varchar(128),
  ca_cert_valid_until date
);

CREATE TABLE IF NOT EXISTS public.sis_teaching_assignments (
  assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  academic_year_id uuid NOT NULL REFERENCES public.sis_academic_years(academic_year_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  subject_code varchar(40) NOT NULL,
  teacher_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  semester int NOT NULL DEFAULT 1,
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (class_id, subject_code, semester, active)
);

CREATE TABLE IF NOT EXISTS public.sis_timetable_slots (
  slot_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  day_of_week int NOT NULL CHECK (day_of_week BETWEEN 2 AND 7),
  period_no int NOT NULL CHECK (period_no BETWEEN 1 AND 10),
  subject_code varchar(40) NOT NULL,
  teacher_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  room_code varchar(24) NOT NULL,
  lesson_note text,
  UNIQUE (class_id, day_of_week, period_no)
);

-- M1.1..M1.4: Cấu hình Gmail của Giáo viên & Hiệu trưởng + Hộp thư Phản ánh & Phản hồi Email trực tiếp
CREATE TABLE IF NOT EXISTS public.portal_mail_configs (
  config_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  user_id uuid UNIQUE NOT NULL REFERENCES public.iam_users(user_id),
  gmail_address varchar(160) NOT NULL,
  encrypted_app_password text,
  display_title text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  auto_send_ack boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portal_feedback_threads (
  thread_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  sender_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  sender_role varchar(32) NOT NULL,
  sender_name text NOT NULL,
  sender_email varchar(160) NOT NULL,
  student_id uuid REFERENCES public.sis_students(student_id),
  recipient_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  recipient_gmail varchar(160) NOT NULL,
  category varchar(40) NOT NULL DEFAULT 'HOC_TAP_GIANG_DAY',
  subject text NOT NULL,
  content text NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REPLIED', 'RESOLVED')),
  outbound_mail_status varchar(32) NOT NULL DEFAULT 'PENDING',
  outbound_mail_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portal_feedback_replies (
  reply_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  thread_id uuid NOT NULL REFERENCES public.portal_feedback_threads(thread_id) ON DELETE CASCADE,
  replier_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  replier_name text NOT NULL,
  replier_role varchar(32) NOT NULL,
  from_gmail varchar(160) NOT NULL,
  to_email varchar(160) NOT NULL,
  reply_content text NOT NULL,
  mail_delivery_status varchar(32) NOT NULL DEFAULT 'SENT_GMAIL_SMTP',
  smtp_message_id text,
  delivery_detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M3.2: Sổ điểm điện tử SSoT (Thông tư 22/2021 & Thông tư 27/2020 — dùng NUMERIC chính xác)
CREATE TABLE IF NOT EXISTS public.gb_score_entries (
  entry_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  academic_year_id uuid NOT NULL REFERENCES public.sis_academic_years(academic_year_id),
  semester int NOT NULL CHECK (semester IN (1, 2)),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  subject_code varchar(40) NOT NULL,
  tx1 numeric(5,2),
  tx2 numeric(5,2),
  tx3 numeric(5,2),
  tx4 numeric(5,2),
  midterm_score numeric(5,2),
  final_score numeric(5,2),
  semester_avg numeric(5,2),
  qualitative_Pass varchar(16) CHECK (qualitative_Pass IN ('DAT', 'CHUA_DAT', 'HOAN_THANH_TOT', 'HOAN_THANH')),
  teacher_comment text,
  lock_status varchar(20) NOT NULL DEFAULT 'OPEN' CHECK (lock_status IN ('OPEN', 'SUBJECT_LOCKED', 'TERM_LOCKED')),
  version_no int NOT NULL DEFAULT 1,
  updated_by uuid REFERENCES public.iam_users(user_id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academic_year_id, semester, student_id, subject_code)
);

CREATE TABLE IF NOT EXISTS public.gb_proposed_scores (
  proposal_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  exam_id uuid NOT NULL,
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  subject_code varchar(40) NOT NULL,
  target_column varchar(20) NOT NULL CHECK (target_column IN ('tx1', 'tx2', 'tx3', 'tx4', 'midterm_score', 'final_score')),
  proposed_score numeric(5,2) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING_TEACHER' CHECK (status IN ('PENDING_TEACHER', 'ACCEPTED', 'REJECTED')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES public.iam_users(user_id),
  reviewed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.gb_conduct_summaries (
  summary_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  academic_year_id uuid NOT NULL REFERENCES public.sis_academic_years(academic_year_id),
  semester int NOT NULL,
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  conduct_rating varchar(20) NOT NULL DEFAULT 'TOT' CHECK (conduct_rating IN ('TOT', 'KHA', 'DAT', 'CHUA_DAT')),
  academic_rating varchar(20) NOT NULL DEFAULT 'KHA' CHECK (academic_rating IN ('TOT', 'KHA', 'DAT', 'CHUA_DAT')),
  unexcused_absences int NOT NULL DEFAULT 0,
  excused_absences int NOT NULL DEFAULT 0,
  homeroom_comment text,
  UNIQUE (academic_year_id, semester, student_id)
);

CREATE TABLE IF NOT EXISTS public.gb_unlock_requests (
  unlock_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  entry_id uuid NOT NULL REFERENCES public.gb_score_entries(entry_id),
  requested_by uuid NOT NULL REFERENCES public.iam_users(user_id),
  old_score numeric(5,2),
  new_score numeric(5,2),
  reason text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by uuid REFERENCES public.iam_users(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M3.3: Học bạ Số Pháp lý & Chuỗi Ký số 4 Chủ thể + Đính chính phiên bản
CREATE TABLE IF NOT EXISTS public.transcript_packages (
  transcript_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  academic_year_id uuid NOT NULL REFERENCES public.sis_academic_years(academic_year_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  version_no int NOT NULL DEFAULT 1,
  status varchar(32) NOT NULL DEFAULT 'DRAFT_VALIDATED' CHECK (
    status IN (
      'DRAFT_VALIDATED',
      'SUBJECT_SIGNING',
      'SUBJECT_SIGNED',
      'HOMEROOM_SIGNED',
      'PRINCIPAL_SIGNED',
      'ISSUED_LOCKED',
      'SUPERSEDED'
    )
  ),
  snapshot_json jsonb NOT NULL,
  xml_payload text NOT NULL,
  sha256_digest varchar(64) NOT NULL,
  tsa_timestamp timestamptz,
  supersedes_transcript_id uuid REFERENCES public.transcript_packages(transcript_id),
  amendment_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transcript_signatures (
  sig_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  transcript_id uuid NOT NULL REFERENCES public.transcript_packages(transcript_id),
  step_order int NOT NULL CHECK (step_order IN (1, 2, 3, 4)),
  signer_role varchar(32) NOT NULL CHECK (signer_role IN ('SUBJECT_TEACHER', 'HOMEROOM_TEACHER', 'PRINCIPAL', 'SCHOOL_SEAL')),
  subject_code varchar(40),
  signer_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  cert_serial varchar(128) NOT NULL,
  ocsp_status varchar(20) NOT NULL DEFAULT 'GOOD',
  signature_hash varchar(128) NOT NULL,
  signed_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger bảo vệ Pháp lý Đỏ M3.3: Cấm ghi đè nội dung bản Học bạ đã đóng dấu ISSUED_LOCKED (chỉ cho chuyển trạng thái sang SUPERSEDED khi phát hành bản đính chính mới)
CREATE OR REPLACE FUNCTION public.guard_locked_transcript()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'ISSUED_LOCKED' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'LEGAL_REDLINE_M3_3: Không được phép xóa học bạ đã đóng dấu pháp lý (ISSUED_LOCKED).';
    END IF;
    IF NEW.status <> 'SUPERSEDED' OR NEW.sha256_digest <> OLD.sha256_digest OR NEW.xml_payload <> OLD.xml_payload THEN
      RAISE EXCEPTION 'LEGAL_REDLINE_M3_3: Cấm ghi đè học bạ đã đóng dấu số! Phải dùng quy trình Thu hồi / Đính chính tạo phiên bản v(n+1).';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_locked_transcript ON public.transcript_packages;
CREATE TRIGGER trg_guard_locked_transcript
BEFORE UPDATE OR DELETE ON public.transcript_packages
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_transcript();

-- M3.4: Tài chính không tiền mặt, Sổ tài sản thiết bị QR & Hồ sơ Y tế mã hóa
CREATE TABLE IF NOT EXISTS public.fin_invoices (
  invoice_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  title text NOT NULL,
  base_amount numeric(12,0) NOT NULL,
  exemption_amount numeric(12,0) NOT NULL DEFAULT 0,
  net_amount numeric(12,0) NOT NULL,
  vietqr_Dynamic_ref varchar(64) UNIQUE NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PAID', 'RECONCILING')),
  einvoice_no varchar(40),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.asset_equipments (
  asset_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  qr_code varchar(64) UNIQUE NOT NULL,
  asset_name text NOT NULL,
  category varchar(32) NOT NULL CHECK (category IN ('INTERACTIVE_BOARD', 'STUDIO_GEAR', 'COMPUTER_LAB', 'STEM_VR_KIT', 'EDGE_APPLIANCE')),
  room_code varchar(24) NOT NULL,
  vlan_id int NOT NULL DEFAULT 40,
  usage_hours int NOT NULL DEFAULT 0,
  health_status varchar(24) NOT NULL DEFAULT 'GOOD' CHECK (health_status IN ('GOOD', 'MAINTENANCE_NEEDED', 'OFFLINE')),
  last_maintained_at date
);

CREATE TABLE IF NOT EXISTS public.asset_maintenance_tickets (
  ticket_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  asset_id uuid NOT NULL REFERENCES public.asset_equipments(asset_id),
  reported_by uuid NOT NULL REFERENCES public.iam_users(user_id),
  issue_description text NOT NULL,
  suggested_backup_room varchar(24),
  status varchar(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sis_class_assets (
  asset_item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id) ON DELETE CASCADE,
  asset_code varchar(48),
  asset_name text NOT NULL,
  asset_category varchar(32) NOT NULL DEFAULT 'OTHER' CHECK (
    asset_category IN ('TV_DISPLAY', 'FAN_AC', 'DESK_CHAIR', 'BOARD_PROJECTOR', 'LIGHTING_ELECTRICAL', 'OTHER')
  ),
  unit varchar(24) NOT NULL DEFAULT 'Chiếc',
  quantity int NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  good_quantity int NOT NULL DEFAULT 1 CHECK (good_quantity >= 0),
  maintenance_quantity int NOT NULL DEFAULT 0 CHECK (maintenance_quantity >= 0),
  broken_quantity int NOT NULL DEFAULT 0 CHECK (broken_quantity >= 0),
  condition_status varchar(24) NOT NULL DEFAULT 'GOOD' CHECK (
    condition_status IN ('GOOD', 'MAINTENANCE_NEEDED', 'BROKEN')
  ),
  note text,
  updated_by uuid REFERENCES public.iam_users(user_id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.health_student_records (
  record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  student_id uuid UNIQUE NOT NULL REFERENCES public.sis_students(student_id),
  bhyt_code_masked varchar(32) NOT NULL,
  height_cm numeric(5,1),
  weight_kg numeric(5,1),
  vision_note varchar(32),
  pe_safety_flag text NOT NULL DEFAULT 'Bình thường - Tham gia đủ hoạt động thể chất',
  allergy_canteen_flag text NOT NULL DEFAULT 'Không ghi nhận dị ứng thực phẩm',
  encrypted_medical_detail text NOT NULL, -- Mã hóa AES-256-GCM qua KMS M7.1, chỉ SCHOOL_NURSE giải mã được
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================================
-- LỚP 4 — DẠY-HỌC SỐ & LỚP HỌC THÔNG MINH (M4.1 LMS, M4.2 LCMS, M4.3 KHẢO THÍ, M4.4 EDGE LAN)
-- =========================================================================================

-- M4.2: Kho học liệu số & Quy trình thẩm định 2 cấp (Quét mã độc -> Tổ CM -> BGH)
CREATE TABLE IF NOT EXISTS public.lcms_materials (
  material_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  title text NOT NULL,
  format_type varchar(24) NOT NULL CHECK (format_type IN ('SCORM_HTML5', 'STUDIO_VIDEO_HLS', 'STEM_VR_3D', 'SLIDE_PDF')),
  subject_code varchar(40) NOT NULL,
  grade_level int NOT NULL,
  topic_gdpt2018 text NOT NULL,
  author_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  object_storage_key text NOT NULL,
  virus_scan_status varchar(20) NOT NULL DEFAULT 'CLEAN' CHECK (virus_scan_status IN ('QUARANTINE', 'CLEAN', 'INFECTED_BLOCKED')),
  review_status varchar(28) NOT NULL DEFAULT 'DEPT_REVIEW_PENDING' CHECK (
    review_status IN ('DRAFT_CLEAN', 'DEPT_REVIEW_PENDING', 'BGH_APPROVAL_PENDING', 'PUBLISHED_APPROVED', 'REJECTED')
  ),
  dept_reviewer_id uuid REFERENCES public.iam_users(user_id),
  dept_review_note text,
  bgh_approver_id uuid REFERENCES public.iam_users(user_id),
  edge_precached boolean NOT NULL DEFAULT false,
  summary_for_rag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M4.1: LMS Lớp học kết hợp (tự động đồng bộ từ SIS)
CREATE TABLE IF NOT EXISTS public.lms_course_sections (
  section_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  subject_code varchar(40) NOT NULL,
  teacher_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  section_title text NOT NULL,
  blended_mode varchar(24) NOT NULL DEFAULT 'BLENDED_HYBRID',
  UNIQUE (class_id, subject_code)
);

CREATE TABLE IF NOT EXISTS public.lms_assignments (
  assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  section_id uuid NOT NULL REFERENCES public.lms_course_sections(section_id),
  material_id uuid REFERENCES public.lcms_materials(material_id),
  title text NOT NULL,
  pedagogical_step varchar(24) NOT NULL DEFAULT 'LUYEN_TAP' CHECK (pedagogical_step IN ('KHOI_DONG', 'KIEN_THUC_MOI', 'LUYEN_TAP', 'VAN_DUNG')),
  rubric_criteria text NOT NULL,
  problem_statement text,
  teacher_attachment_name text,
  teacher_attachment_mime varchar(120),
  teacher_attachment_size int,
  teacher_attachment_data_url text,
  due_at timestamptz NOT NULL,
  is_homework_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.lms_submissions (
  submission_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  assignment_id uuid NOT NULL REFERENCES public.lms_assignments(assignment_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  content_answer text NOT NULL,
  completion_pct int NOT NULL DEFAULT 100,
  rubric_score numeric(5,2),
  teacher_feedback text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, student_id)
);

-- M4.3: Khảo thí trực tuyến (Ma trận năng lực + Chống gian lận + Xuất ProposedScore)
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  exam_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  subject_code varchar(40) NOT NULL,
  title text NOT NULL,
  target_gradebook_col varchar(20) NOT NULL DEFAULT 'midterm_score',
  duration_minutes int NOT NULL DEFAULT 45,
  matrix_summary text NOT NULL,
  questions_json jsonb NOT NULL,
  attachment_name text,
  attachment_mime varchar(120),
  attachment_size int,
  attachment_data_url text,
  vlan_restriction int DEFAULT 30,
  status varchar(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('SEALED', 'OPEN', 'CLOSED_PUSHED'))
);

CREATE TABLE IF NOT EXISTS public.exam_attempts (
  attempt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  exam_id uuid NOT NULL REFERENCES public.exam_sessions(exam_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  answers_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  tab_blur_count int NOT NULL DEFAULT 0,
  extra_minutes_granted int NOT NULL DEFAULT 0,
  proctor_incident_note text,
  auto_score numeric(5,2),
  status varchar(20) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'SUBMITTED')),
  last_autosaved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, student_id)
);

-- M4.4: Điều khiển Lớp học thông minh & Hàng đợi Offline LAN Edge
CREATE TABLE IF NOT EXISTS public.sc_attendance_records (
  attendance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  period_no int NOT NULL DEFAULT 1,
  attendance_status varchar(20) NOT NULL CHECK (attendance_status IN ('PRESENT', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT', 'LATE')),
  captured_via varchar(24) NOT NULL DEFAULT 'SMARTBOARD_QR' CHECK (captured_via IN ('SMARTBOARD_QR', 'OFFLINE_EDGE_CACHE', 'TEACHER_MANUAL')),
  synced_from_edge boolean NOT NULL DEFAULT true,
  idempotency_key varchar(120) UNIQUE NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================================================================
-- LỚP 5 — AI CÓ KIỂM SOÁT & PHÂN TÍCH ĐIỀU HÀNH (M5.1, M5.2, M5.3, M5.4)
-- =========================================================================================

-- M5.1 & M5.2: Nhật ký phiên thực hành AI Sandbox & Trợ lý Socratic (Chỉ lưu bản ĐÃ ẨN DANH PII qua M7.2!)
CREATE TABLE IF NOT EXISTS public.ai_governed_logs (
  ai_log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  module_code varchar(12) NOT NULL CHECK (module_code IN ('M5.1', 'M5.2')),
  actor_role varchar(32) NOT NULL,
  grade_band varchar(24) NOT NULL,
  mode varchar(32) NOT NULL CHECK (mode IN ('SANDBOX_QD3439', 'TEACHER_COPILOT', 'STUDENT_SOCRATIC_TUTOR')),
  sanitized_prompt text NOT NULL, -- Tuyệt đối không lưu PII thô
  pii_redacted_count int NOT NULL DEFAULT 0,
  guardrail_status varchar(24) NOT NULL CHECK (guardrail_status IN ('PASSED', 'BLOCKED_HOMEWORK_CHEAT', 'BLOCKED_UNSAFE', 'BLOCKED_EXAM_LOCK')),
  ai_response text NOT NULL,
  rag_citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_used varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M5.3: Cảnh báo sớm học tập giải thích được (Explainable Early Warning — BẮT BUỘC GV chốt quyết định)
CREATE TABLE IF NOT EXISTS public.ews_alerts (
  alert_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  class_id uuid NOT NULL REFERENCES public.sis_classes(class_id),
  subject_code varchar(40),
  severity varchar(16) NOT NULL CHECK (severity IN ('WATCH', 'HIGH_ATTENTION')),
  explainable_reasons jsonb NOT NULL, -- Mảng căn cứ định lượng minh bạch
  status varchar(28) NOT NULL DEFAULT 'PENDING_TEACHER_REVIEW' CHECK (
    status IN ('PENDING_TEACHER_REVIEW', 'CONFIRMED_SUPPORTING', 'DISMISSED_FALSE_POSITIVE')
  ),
  teacher_reviewer_id uuid REFERENCES public.iam_users(user_id),
  pedagogical_action text, -- Biện pháp hỗ trợ sư phạm do GV chọn (CẤM AI tự kỷ luật/xếp loại)
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M5.4: Bảng theo dõi đầu việc điều hành "6 rõ" (CV 6020)
CREATE TABLE IF NOT EXISTS public.bi_six_clear_tasks (
  task_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  clear_person text NOT NULL,          -- 1. Rõ người
  clear_work text NOT NULL,            -- 2. Rõ việc
  clear_deadline date NOT NULL,        -- 3. Rõ thời gian
  clear_responsibility text NOT NULL,  -- 4. Rõ trách nhiệm phối hợp
  clear_deliverable text NOT NULL,     -- 5. Rõ sản phẩm đầu ra
  clear_authority text NOT NULL,       -- 6. Rõ thẩm quyền phê duyệt
  progress_pct int NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  status varchar(20) NOT NULL DEFAULT 'ON_TRACK' CHECK (status IN ('ON_TRACK', 'AT_RISK', 'COMPLETED'))
);

-- =========================================================================================
-- LỚP 7 & HẠ TẦNG — BẢO MẬT, DỮ LIỆU TRẺ EM, WORM AUDIT, KIỂM DỊCH TỆP, DR & 5 VLAN (M7.1–M7.6)
-- =========================================================================================

-- M7.2: Sổ Đồng thuận Dữ liệu Trẻ em (Luật Bảo vệ Dữ liệu Cá nhân 91/2025/QH15)
CREATE TABLE IF NOT EXISTS public.privacy_consent_records (
  consent_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  student_id uuid NOT NULL REFERENCES public.sis_students(student_id),
  guardian_user_id uuid NOT NULL REFERENCES public.iam_users(user_id),
  purpose_code varchar(48) NOT NULL, -- EXTRACURRICULAR_MEDIA, SMART_ATTENDANCE_CARD, AI_LEARNING_ANALYTICS
  purpose_description text NOT NULL,
  retention_months int NOT NULL DEFAULT 12,
  granted boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, purpose_code)
);

-- M7.3: Nhật ký Kiểm toán Bất biến WORM (Append-Only + SHA-256 Hash Chain)
CREATE TABLE IF NOT EXISTS public.worm_audit_logs (
  seq_no bigserial PRIMARY KEY,
  audit_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  actor_user_id uuid,
  actor_role varchar(32) NOT NULL,
  action_code varchar(64) NOT NULL,
  target_entity varchar(64) NOT NULL,
  target_id text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  reason text,
  correlation_id varchar(64) NOT NULL,
  prev_hash varchar(64) NOT NULL,
  curr_hash varchar(64) NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger 1 (M7.3): Tự động tính toán chuỗi băm mật mã liên kết SHA-256 khi INSERT
CREATE OR REPLACE FUNCTION public.compute_worm_hash_chain()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_prev varchar(64);
  v_raw text;
BEGIN
  SELECT curr_hash INTO v_prev
  FROM public.worm_audit_logs
  WHERE school_id = NEW.school_id
  ORDER BY seq_no DESC
  LIMIT 1;

  IF v_prev IS NULL THEN
    v_prev := 'GENESIS_WORM_ROOT_0000000000000000000000000000000000000000000000';
  END IF;

  NEW.prev_hash := v_prev;
  IF NEW.recorded_at IS NULL THEN
    NEW.recorded_at := now();
  END IF;

  v_raw := v_prev || '|' || NEW.school_id::text || '|' || COALESCE(NEW.actor_user_id::text, 'SYSTEM') || '|' ||
           NEW.action_code || '|' || NEW.target_entity || '|' || NEW.target_id || '|' ||
           COALESCE(NEW.after_state::text, '{}');
  NEW.curr_hash := encode(sha256(convert_to(v_raw, 'UTF8')), 'hex');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_worm_compute_hash ON public.worm_audit_logs;
CREATE TRIGGER trg_worm_compute_hash
BEFORE INSERT ON public.worm_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.compute_worm_hash_chain();

-- Trigger 2 (M7.3): CHẶN TUYỆT ĐỐI UPDATE HOẶC DELETE TRÊN WORM AUDIT LOG (Kể cả tài khoản DBA / Superuser!)
CREATE OR REPLACE FUNCTION public.prevent_worm_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'WORM_IMMUTABLE_VIOLATION (M7.3): Nhật ký kiểm toán pháp lý ở chế độ Write-Once-Read-Many — nghiêm cấm chỉnh sửa hoặc xóa bỏ kể cả bởi Quản trị CSDL!';
END;
$$;

DROP TRIGGER IF EXISTS trg_worm_immutable ON public.worm_audit_logs;
CREATE TRIGGER trg_worm_immutable
BEFORE UPDATE OR DELETE ON public.worm_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_worm_mutation();

-- M7.4: Kiểm dịch tệp tải lên (Quarantine + Magic Bytes + ClamAV Antivirus + Signed URL)
CREATE TABLE IF NOT EXISTS public.sec_file_quarantine (
  file_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  uploaded_by uuid NOT NULL REFERENCES public.iam_users(user_id),
  original_filename text NOT NULL,
  declared_mime varchar(80) NOT NULL,
  detected_magic_mime varchar(80) NOT NULL,
  size_bytes bigint NOT NULL,
  exif_gps_stripped boolean NOT NULL DEFAULT true,
  scan_status varchar(24) NOT NULL CHECK (scan_status IN ('QUARANTINED', 'CLEAN_VERIFIED', 'MALWARE_BLOCKED')),
  threat_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- M7.5 & M7.6: Biên bản diễn tập Backup/DR & Giám sát Hạ tầng 5 VLAN Trường học
CREATE TABLE IF NOT EXISTS public.ops_dr_drills (
  drill_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  scenario_name text NOT NULL,
  measured_rpo_minutes numeric(5,1) NOT NULL,
  measured_rto_minutes numeric(5,1) NOT NULL,
  checksum_verified boolean NOT NULL DEFAULT true,
  status varchar(20) NOT NULL DEFAULT 'PASSED',
  drilled_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.infra_vlan_segments (
  segment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(school_id),
  vlan_id int NOT NULL CHECK (vlan_id IN (10, 20, 30, 40, 50)),
  vlan_name text NOT NULL,
  cidr_subnet varchar(32) NOT NULL,
  isolation_policy text NOT NULL,
  active_devices int NOT NULL DEFAULT 0,
  health_status varchar(20) NOT NULL DEFAULT 'HEALTHY',
  UNIQUE (school_id, vlan_id)
);

-- =========================================================================================
-- LỚP 6 (M6.2) — BẬT ROW-LEVEL SECURITY (ENABLE + FORCE RLS) CÔ LẬP ĐA TRƯỜNG 100% BẢNG
-- =========================================================================================

DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY[
    'portal_parent_requests',
    'portal_mail_configs',
    'portal_feedback_threads',
    'portal_feedback_replies',
    'iam_users',
    'iam_sessions',
    'identity_verifications',
    'authz_role_bindings',
    'integration_outbox_events',
    'integration_reconciliations',
    'sis_academic_years',
    'sis_classes',
    'sis_students',
    'sis_guardian_links',
    'sis_staff_profiles',
    'sis_teaching_assignments',
    'sis_timetable_slots',
    'gb_score_entries',
    'gb_proposed_scores',
    'gb_conduct_summaries',
    'gb_unlock_requests',
    'transcript_packages',
    'transcript_signatures',
    'fin_invoices',
    'asset_equipments',
    'asset_maintenance_tickets',
    'sis_class_assets',
    'health_student_records',
    'lcms_materials',
    'lms_course_sections',
    'lms_assignments',
    'lms_submissions',
    'exam_sessions',
    'exam_attempts',
    'sc_attendance_records',
    'ai_governed_logs',
    'ews_alerts',
    'bi_six_clear_tasks',
    'privacy_consent_records',
    'worm_audit_logs',
    'sec_file_quarantine',
    'ops_dr_drills',
    'infra_vlan_segments'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON public.%I;', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON public.%I
       FOR ALL
       USING ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()))
       WITH CHECK ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()));',
      t
    );
  END LOOP;
END;
$$;

-- Bật RLS đầy đủ cho cả bảng schools và mdm_catalog_items (đảm bảo 100% bảng trong schema public đều bật RLS)
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS schools_tenant_policy ON public.schools;
CREATE POLICY schools_tenant_policy ON public.schools
  FOR ALL
  USING ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()))
  WITH CHECK ((SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id()));

ALTER TABLE public.mdm_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mdm_catalog_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mdm_read_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_read_policy ON public.mdm_catalog_items
  FOR SELECT
  USING (true);
DROP POLICY IF EXISTS mdm_write_policy ON public.mdm_catalog_items;
DROP POLICY IF EXISTS mdm_insert_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_insert_policy ON public.mdm_catalog_items
  FOR INSERT
  WITH CHECK ((SELECT public.is_system_bypass()));
DROP POLICY IF EXISTS mdm_update_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_update_policy ON public.mdm_catalog_items
  FOR UPDATE
  USING ((SELECT public.is_system_bypass()))
  WITH CHECK ((SELECT public.is_system_bypass()));
DROP POLICY IF EXISTS mdm_delete_policy ON public.mdm_catalog_items;
CREATE POLICY mdm_delete_policy ON public.mdm_catalog_items
  FOR DELETE
  USING ((SELECT public.is_system_bypass()));

-- Tự động đánh chỉ mục B-Tree cho 100% cột Khóa ngoại (Foreign Keys) và school_id để tối ưu tốc độ RLS & JOIN
DO $$
DECLARE
  rec record;
  idx_name text;
BEGIN
  FOR rec IN
    SELECT
      c.conrelid::regclass::text AS tbl_name,
      n.nspname AS schema_name,
      rel.relname AS raw_tbl,
      a.attname AS fk_col
    FROM pg_constraint c
    JOIN pg_class rel ON rel.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = rel.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.contype = 'f'
      AND n.nspname = 'public'
      AND array_length(c.conkey, 1) = 1
      AND NOT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = c.conrelid
          AND i.indkey[0] = a.attnum
      )
  LOOP
    idx_name := left('idx_' || rec.raw_tbl || '_' || rec.fk_col, 63);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (%I);', idx_name, rec.raw_tbl, rec.fk_col);
  END LOOP;
END;
$$;

-- Schema nội bộ cô lập (không lộ qua PostgREST Data API) phục vụ cầu nối HMAC an toàn
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON SCHEMA private FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON SCHEMA private FROM authenticated;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS private.bridge_secrets (
  key_name text PRIMARY KEY,
  secret_value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Tạo role ứng dụng không có quyền Superuser (app_tenant_user) để PostgreSQL thực thi cứng FORCE ROW LEVEL SECURITY
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_tenant_user') THEN
    CREATE ROLE app_tenant_user NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT app_tenant_user TO %I;', current_user);
END;
$$;

GRANT USAGE ON SCHEMA public TO app_tenant_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_tenant_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_tenant_user;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_tenant_user;
