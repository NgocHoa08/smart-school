import { getDatabaseMode, withSystemBypass, type SqlClient } from "../../config/supabase.js";
import { identityAndVneidService, type AuthTokenPayload } from "./m2_1_2_idp_and_vneid.service.js";
import { throwDeniedWithWormAudit } from "./m2_3_4_gateway_and_abac.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";

export const PEOPLE_ADMIN_ROLES = ["SCHOOL_ADMIN", "PRINCIPAL"] as const;

export const VALID_IAM_ROLES = [
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
  "REGISTRAR",
  "ACCOUNTANT",
  "SCHOOL_NURSE",
  "ASSET_MANAGER",
  "CLERK_SEAL",
  "SCHOOL_ADMIN",
  "STUDENT",
  "PARENT",
] as const;

export const VALID_ACCOUNT_STATUSES = ["ACTIVE", "LOCKED", "INACTIVE"] as const;
export const VALID_STUDENT_LIFECYCLE = ["ACTIVE", "RESERVED", "TRANSFERRED_OUT", "DROPPED_OUT", "GRADUATED"] as const;

const STAFF_ROLES = new Set<string>([
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
  "REGISTRAR",
  "ACCOUNTANT",
  "SCHOOL_NURSE",
  "ASSET_MANAGER",
  "CLERK_SEAL",
  "SCHOOL_ADMIN",
]);

export interface UnifiedPersonRecord {
  record_id: string;
  record_type: "USER" | "STUDENT_ONLY";
  user_id: string | null;
  student_id: string | null;
  school_id: string;
  full_name: string;
  username: string | null;
  email: string | null;
  phone_masked: string | null;
  primary_role: string;
  account_status: string;
  mfa_enabled: boolean;
  vneid_verified: boolean;
  active_session_count: number;
  // Hồ sơ nhân sự / giáo viên (sis_staff_profiles)
  moet_staff_code: string | null;
  department_name: string | null;
  qualification: string | null;
  digital_ai_cert_status: string | null;
  professional_standard_level: string | null;
  ca_cert_serial: string | null;
  ca_cert_valid_until: string | null;
  // Hồ sơ học sinh (sis_students)
  moet_student_code: string | null;
  date_of_birth: string | null;
  gender: string | null;
  ethnicity_code: string | null;
  current_class_id: string | null;
  class_name: string | null;
  policy_exemption_pct: number | null;
  student_lifecycle_status: string | null;
  // Thông tin Bố, Mẹ & Địa chỉ gia đình của Học sinh
  father_full_name: string | null;
  father_phone: string | null;
  father_email: string | null;
  father_occupation: string | null;
  mother_full_name: string | null;
  mother_phone: string | null;
  mother_email: string | null;
  mother_occupation: string | null;
  family_address: string | null;
  // Liên kết phụ huynh / con em
  guardian_name: string | null;
  guardian_relationship: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  linked_children: Array<{
    link_id: string;
    student_id: string;
    student_name: string;
    class_name: string | null;
    relationship: string;
  }>;
  created_at: string | null;
}

export interface UpdateUserPersonInput {
  fullName?: string;
  username?: string;
  email?: string;
  phoneMasked?: string;
  primaryRole?: string;
  status?: string;
  mfaEnabled?: boolean;
  // Staff profile fields
  moetStaffCode?: string;
  departmentName?: string;
  qualification?: string;
  digitalAiCertStatus?: string;
  professionalStandardLevel?: string;
  caCertSerial?: string | null;
  caCertValidUntil?: string | null;
  // Student profile fields (nếu user là học sinh gắn hồ sơ sis_students)
  moetStudentCode?: string;
  dateOfBirth?: string;
  gender?: string;
  ethnicityCode?: string;
  classId?: string;
  policyExemptionPct?: number;
  studentLifecycleStatus?: string;
  fatherFullName?: string;
  fatherPhone?: string;
  fatherEmail?: string;
  fatherOccupation?: string;
  motherFullName?: string;
  motherPhone?: string;
  motherEmail?: string;
  motherOccupation?: string;
  familyAddress?: string;
  // Parent relationship update (nếu user là phụ huynh)
  guardianRelationship?: string;
  reason?: string;
}

export interface UpdateStudentOnlyPersonInput {
  moetStudentCode?: string;
  fullName?: string;
  dateOfBirth?: string;
  gender?: string;
  ethnicityCode?: string;
  classId?: string;
  policyExemptionPct?: number;
  lifecycleStatus?: string;
  fatherFullName?: string;
  fatherPhone?: string;
  fatherEmail?: string;
  fatherOccupation?: string;
  motherFullName?: string;
  motherPhone?: string;
  motherEmail?: string;
  motherOccupation?: string;
  familyAddress?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  reason?: string;
}

/**
 * Module M2.1 / M2.4 / M3.1 — Quản trị & Chỉnh sửa Thông tin Mọi người Toàn trường
 * Chỉ cấp quyền cho Quản trị viên CNTT (SCHOOL_ADMIN) hoặc Hiệu trưởng (PRINCIPAL).
 * Mọi cập nhật đều tôn trọng cô lập FORCE RLS theo school_id và ghi nhật ký bất biến WORM SHA-256.
 */
export class PeopleDirectoryAdminService {
  assertAdminOrPrincipal(actor: AuthTokenPayload, attemptedAction: string, targetEntity: string, targetId: string) {
    if (!PEOPLE_ADMIN_ROLES.includes(actor.primary_role as any)) {
      throwDeniedWithWormAudit(
        `RBAC_DENIED (M2.4): Chỉ Quản trị viên (SCHOOL_ADMIN) hoặc Hiệu trưởng (PRINCIPAL) mới có quyền xem và chỉnh sửa thông tin mọi người toàn trường! (Vai trò hiện tại: ${actor.primary_role})`,
        {
          schoolId: actor.school_id,
          actorUserId: actor.sub,
          actorRole: actor.primary_role,
          actionCode: `RBAC_DENIED_${attemptedAction}`,
          targetEntity,
          targetId,
          reason: `Chặn truy cập trái phép chức năng sửa thông tin mọi người từ vai trò ${actor.primary_role}`,
        }
      );
    }
  }

  private async syncCloudAuthUserMetadata(
    userId: string,
    updates: { fullName?: string; primaryRole?: string; username?: string; email?: string | null }
  ) {
    if (getDatabaseMode() === "EMBEDDED_SUPABASE_PGLITE") return;
    await withSystemBypass(async (sysTx) => {
      await sysTx
        .query(
          `DO $$
           DECLARE
             v_exists boolean;
             v_email_taken boolean := false;
           BEGIN
             IF to_regclass('auth.users') IS NULL THEN
               RETURN;
             END IF;
             SELECT EXISTS(SELECT 1 FROM auth.users WHERE id = $1::uuid) INTO v_exists;
             IF NOT v_exists THEN
               RETURN;
             END IF;

             UPDATE auth.users
             SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
                   || jsonb_build_object(
                        'primary_role', COALESCE(NULLIF($2, ''), raw_app_meta_data ->> 'primary_role'),
                        'username', COALESCE(NULLIF($3, ''), raw_app_meta_data ->> 'username')
                      ),
                 raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb)
                   || CASE
                        WHEN NULLIF($4, '') IS NOT NULL THEN jsonb_build_object('full_name', $4)
                        ELSE '{}'::jsonb
                      END
             WHERE id = $1::uuid;

             IF NULLIF($5, '') IS NOT NULL THEN
               SELECT EXISTS(
                 SELECT 1 FROM auth.users WHERE lower(email) = lower($5) AND id <> $1::uuid
               ) INTO v_email_taken;
               IF NOT v_email_taken THEN
                 UPDATE auth.users SET email = lower($5) WHERE id = $1::uuid;
               END IF;
             END IF;
           END $$;`,
          [
            userId,
            updates.primaryRole || "",
            updates.username || "",
            updates.fullName || "",
            updates.email || "",
          ]
        )
        .catch(() => null);
    });
  }

  private async revokeActiveSessionsForDeactivatedUser(tx: SqlClient, targetUserId: string) {
    await tx.query(`UPDATE public.iam_sessions SET revoked = true WHERE user_id = $1 AND revoked = false`, [
      targetUserId,
    ]);
    await tx.query(`UPDATE public.iam_users SET security_stamp = gen_random_uuid() WHERE user_id = $1`, [
      targetUserId,
    ]);
    if (getDatabaseMode() !== "EMBEDDED_SUPABASE_PGLITE") {
      await withSystemBypass(async (sysTx) => {
        await sysTx
          .query(
            `DO $$ BEGIN
               IF to_regclass('auth.sessions') IS NOT NULL THEN
                 EXECUTE 'DELETE FROM auth.sessions WHERE user_id = $1' USING $1::uuid;
               END IF;
             END $$;`,
            [targetUserId]
          )
          .catch(() => null);
      });
    }
    identityAndVneidService.evictUserCache(targetUserId);
  }

  async listAllSchoolPeople(tx: SqlClient, actor: AuthTokenPayload) {
    this.assertAdminOrPrincipal(actor, "LIST_ALL_PEOPLE", "iam_users", actor.school_id);

    const [usersRes, unlinkedStudentsRes, guardianLinksRes, classesRes] = await Promise.all([
      tx.query(
        `SELECT u.user_id,
                u.school_id,
                u.username,
                u.full_name,
                u.email,
                u.phone_masked,
                u.primary_role,
                u.mfa_enabled,
                u.status AS account_status,
                u.created_at,
                EXISTS (
                  SELECT 1 FROM public.identity_verifications iv
                  WHERE iv.user_id = u.user_id AND iv.verification_status = 'VERIFIED'
                ) AS vneid_verified,
                (
                  SELECT count(*)::int FROM public.iam_sessions sess
                  WHERE sess.user_id = u.user_id AND sess.revoked = false AND sess.expires_at > now()
                ) AS active_session_count,
                sp.moet_staff_code,
                sp.department_name,
                sp.qualification,
                sp.digital_ai_cert_status,
                sp.professional_standard_level,
                sp.ca_cert_serial,
                sp.ca_cert_valid_until,
                s.student_id,
                s.moet_student_code,
                s.date_of_birth,
                s.gender,
                s.ethnicity_code,
                s.current_class_id,
                c.class_name,
                s.policy_exemption_pct,
                s.lifecycle_status AS student_lifecycle_status,
                s.father_full_name,
                s.father_phone,
                s.father_email,
                s.father_occupation,
                s.mother_full_name,
                s.mother_phone,
                s.mother_email,
                s.mother_occupation,
                s.family_address,
                gl_info.guardian_name,
                gl_info.guardian_relationship,
                gl_info.guardian_phone,
                gl_info.guardian_email
         FROM public.iam_users u
         LEFT JOIN public.sis_staff_profiles sp ON sp.user_id = u.user_id
         LEFT JOIN public.sis_students s ON s.user_id = u.user_id
         LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
         LEFT JOIN LATERAL (
           SELECT pu.full_name AS guardian_name, gl.relationship AS guardian_relationship,
                  pu.phone_masked AS guardian_phone, pu.email AS guardian_email
           FROM public.sis_guardian_links gl
           JOIN public.iam_users pu ON pu.user_id = gl.guardian_user_id
           WHERE s.student_id IS NOT NULL AND gl.student_id = s.student_id AND gl.active = true
           LIMIT 1
         ) gl_info ON true
         WHERE u.school_id = $1
         ORDER BY
           CASE u.primary_role
             WHEN 'PRINCIPAL' THEN 1
             WHEN 'VICE_PRINCIPAL' THEN 2
             WHEN 'SCHOOL_ADMIN' THEN 3
             WHEN 'HEAD_OF_DEPT' THEN 4
             WHEN 'HOMEROOM_TEACHER' THEN 5
             WHEN 'SUBJECT_TEACHER' THEN 6
             WHEN 'REGISTRAR' THEN 7
             WHEN 'CLERK_SEAL' THEN 8
             WHEN 'ACCOUNTANT' THEN 9
             WHEN 'SCHOOL_NURSE' THEN 10
             WHEN 'ASSET_MANAGER' THEN 11
             WHEN 'STUDENT' THEN 12
             WHEN 'PARENT' THEN 13
             ELSE 14
           END,
           u.full_name ASC`,
        [actor.school_id]
      ),
      tx.query(
        `SELECT s.student_id,
                s.school_id,
                s.moet_student_code,
                s.full_name,
                s.date_of_birth,
                s.gender,
                s.ethnicity_code,
                s.current_class_id,
                c.class_name,
                s.policy_exemption_pct,
                s.lifecycle_status AS student_lifecycle_status,
                s.father_full_name,
                s.father_phone,
                s.father_email,
                s.father_occupation,
                s.mother_full_name,
                s.mother_phone,
                s.mother_email,
                s.mother_occupation,
                s.family_address,
                s.created_at,
                gl_info.guardian_name,
                gl_info.guardian_relationship,
                gl_info.guardian_phone,
                gl_info.guardian_email
         FROM public.sis_students s
         LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
         LEFT JOIN LATERAL (
           SELECT pu.full_name AS guardian_name, gl.relationship AS guardian_relationship,
                  pu.phone_masked AS guardian_phone, pu.email AS guardian_email
           FROM public.sis_guardian_links gl
           JOIN public.iam_users pu ON pu.user_id = gl.guardian_user_id
           WHERE gl.student_id = s.student_id AND gl.active = true
           LIMIT 1
         ) gl_info ON true
         WHERE s.school_id = $1 AND s.user_id IS NULL
         ORDER BY c.class_name ASC NULLS LAST, s.full_name ASC`,
        [actor.school_id]
      ),
      tx.query(
        `SELECT gl.link_id, gl.guardian_user_id, gl.student_id, gl.relationship,
                s.full_name AS student_name, c.class_name
         FROM public.sis_guardian_links gl
         JOIN public.sis_students s ON s.student_id = gl.student_id
         LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
         WHERE gl.school_id = $1 AND gl.active = true
         ORDER BY s.full_name ASC`,
        [actor.school_id]
      ),
      tx.query(
        `SELECT class_id, class_name, grade_level, room_code
         FROM public.sis_classes
         WHERE school_id = $1
         ORDER BY grade_level ASC, class_name ASC`,
        [actor.school_id]
      ),
    ]);

    const childrenByGuardian = new Map<
      string,
      Array<{
        link_id: string;
        student_id: string;
        student_name: string;
        class_name: string | null;
        relationship: string;
      }>
    >();
    for (const row of guardianLinksRes.rows) {
      const list = childrenByGuardian.get(row.guardian_user_id) || [];
      list.push({
        link_id: row.link_id,
        student_id: row.student_id,
        student_name: row.student_name,
        class_name: row.class_name || null,
        relationship: row.relationship,
      });
      childrenByGuardian.set(row.guardian_user_id, list);
    }

    const userPeople: UnifiedPersonRecord[] = usersRes.rows.map((u: any) => ({
      record_id: `user:${u.user_id}`,
      record_type: "USER",
      user_id: u.user_id,
      student_id: u.student_id || null,
      school_id: u.school_id,
      full_name: u.full_name,
      username: u.username,
      email: u.email || null,
      phone_masked: u.phone_masked || null,
      primary_role: u.primary_role,
      account_status: u.account_status || "ACTIVE",
      mfa_enabled: Boolean(u.mfa_enabled),
      vneid_verified: Boolean(u.vneid_verified),
      active_session_count: Number(u.active_session_count || 0),
      moet_staff_code: u.moet_staff_code || null,
      department_name: u.department_name || null,
      qualification: u.qualification || null,
      digital_ai_cert_status: u.digital_ai_cert_status || null,
      professional_standard_level: u.professional_standard_level || null,
      ca_cert_serial: u.ca_cert_serial || null,
      ca_cert_valid_until: u.ca_cert_valid_until ? String(u.ca_cert_valid_until).slice(0, 10) : null,
      moet_student_code: u.moet_student_code || null,
      date_of_birth: u.date_of_birth ? String(u.date_of_birth).slice(0, 10) : null,
      gender: u.gender || null,
      ethnicity_code: u.ethnicity_code || null,
      current_class_id: u.current_class_id || null,
      class_name: u.class_name || null,
      policy_exemption_pct:
        u.policy_exemption_pct !== null && u.policy_exemption_pct !== undefined
          ? Number(u.policy_exemption_pct)
          : null,
      student_lifecycle_status: u.student_lifecycle_status || null,
      father_full_name: u.father_full_name || null,
      father_phone: u.father_phone || null,
      father_email: u.father_email || null,
      father_occupation: u.father_occupation || null,
      mother_full_name: u.mother_full_name || null,
      mother_phone: u.mother_phone || null,
      mother_email: u.mother_email || null,
      mother_occupation: u.mother_occupation || null,
      family_address: u.family_address || null,
      guardian_name: u.guardian_name || null,
      guardian_relationship: u.guardian_relationship || null,
      guardian_phone: u.guardian_phone || null,
      guardian_email: u.guardian_email || null,
      linked_children: childrenByGuardian.get(u.user_id) || [],
      created_at: u.created_at ? String(u.created_at) : null,
    }));

    const studentOnlyPeople: UnifiedPersonRecord[] = unlinkedStudentsRes.rows.map((s: any) => ({
      record_id: `student:${s.student_id}`,
      record_type: "STUDENT_ONLY",
      user_id: null,
      student_id: s.student_id,
      school_id: s.school_id,
      full_name: s.full_name,
      username: null,
      email: null,
      phone_masked: null,
      primary_role: "STUDENT",
      account_status: s.student_lifecycle_status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
      mfa_enabled: false,
      vneid_verified: false,
      active_session_count: 0,
      moet_staff_code: null,
      department_name: null,
      qualification: null,
      digital_ai_cert_status: null,
      professional_standard_level: null,
      ca_cert_serial: null,
      ca_cert_valid_until: null,
      moet_student_code: s.moet_student_code,
      date_of_birth: s.date_of_birth ? String(s.date_of_birth).slice(0, 10) : null,
      gender: s.gender || null,
      ethnicity_code: s.ethnicity_code || "01",
      current_class_id: s.current_class_id || null,
      class_name: s.class_name || null,
      policy_exemption_pct: Number(s.policy_exemption_pct || 0),
      student_lifecycle_status: s.student_lifecycle_status || "ACTIVE",
      father_full_name: s.father_full_name || null,
      father_phone: s.father_phone || null,
      father_email: s.father_email || null,
      father_occupation: s.father_occupation || null,
      mother_full_name: s.mother_full_name || null,
      mother_phone: s.mother_phone || null,
      mother_email: s.mother_email || null,
      mother_occupation: s.mother_occupation || null,
      family_address: s.family_address || null,
      guardian_name: s.guardian_name || null,
      guardian_relationship: s.guardian_relationship || null,
      guardian_phone: s.guardian_phone || null,
      guardian_email: s.guardian_email || null,
      linked_children: [],
      created_at: s.created_at ? String(s.created_at) : null,
    }));

    const people = [...userPeople, ...studentOnlyPeople];
    const summary = {
      totalPeople: people.length,
      staffCount: people.filter((p) => STAFF_ROLES.has(p.primary_role)).length,
      studentCount: people.filter((p) => p.primary_role === "STUDENT").length,
      parentCount: people.filter((p) => p.primary_role === "PARENT").length,
      activeCount: people.filter((p) => p.account_status === "ACTIVE").length,
      lockedOrInactiveCount: people.filter((p) => p.account_status !== "ACTIVE").length,
      accountsWithLogin: userPeople.length,
      studentOnlyProfiles: studentOnlyPeople.length,
    };

    return {
      people,
      classes: classesRes.rows,
      summary,
      editorRole: actor.primary_role,
    };
  }

  async updateUserPerson(
    tx: SqlClient,
    actor: AuthTokenPayload,
    targetUserId: string,
    params: UpdateUserPersonInput
  ) {
    this.assertAdminOrPrincipal(actor, "EDIT_PERSON_USER", "iam_users", targetUserId);

    const existingRes = await tx.query(`SELECT * FROM public.iam_users WHERE user_id = $1 LIMIT 1`, [targetUserId]);
    const cur = existingRes.rows[0];
    if (!cur) {
      throw new Error("Không tìm thấy tài khoản người dùng trong phạm vi trường học hiện tại.");
    }

    const nextFullName = params.fullName !== undefined ? params.fullName.trim() : cur.full_name;
    if (!nextFullName) {
      throw new Error("Họ và tên không được để trống.");
    }

    const nextUsername = params.username !== undefined ? params.username.trim().toLowerCase() : cur.username;
    if (!nextUsername || nextUsername.length < 3) {
      throw new Error("Tên đăng nhập phải có ít nhất 3 ký tự.");
    }

    const nextEmail =
      params.email !== undefined ? (params.email.trim().toLowerCase() || null) : (cur.email ?? null);
    if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      throw new Error("Định dạng email không hợp lệ.");
    }

    const nextPhone =
      params.phoneMasked !== undefined ? (params.phoneMasked.trim() || null) : (cur.phone_masked ?? null);

    const nextRole =
      params.primaryRole !== undefined ? params.primaryRole.trim().toUpperCase() : cur.primary_role;
    if (!VALID_IAM_ROLES.includes(nextRole as any)) {
      throw new Error(`Vai trò không hợp lệ: ${nextRole}`);
    }

    const nextStatus = params.status !== undefined ? params.status.trim().toUpperCase() : cur.status;
    if (!VALID_ACCOUNT_STATUSES.includes(nextStatus as any)) {
      throw new Error(`Trạng thái tài khoản không hợp lệ: ${nextStatus}`);
    }

    const nextMfa = params.mfaEnabled !== undefined ? Boolean(params.mfaEnabled) : Boolean(cur.mfa_enabled);

    // Chốt chặn an toàn: Không cho phép Admin/Hiệu trưởng tự khóa hoặc tự hạ quyền của chính mình
    if (targetUserId === actor.sub) {
      if (nextStatus !== "ACTIVE") {
        throw new Error("Không thể tự khóa hoặc ngừng hoạt động tài khoản đang đăng nhập của chính bạn.");
      }
      if (!PEOPLE_ADMIN_ROLES.includes(nextRole as any)) {
        throw new Error(
          "Không thể tự hạ vai trò của chính mình ra khỏi quyền Quản trị (Admin) hoặc Hiệu trưởng."
        );
      }
    }

    // Kiểm tra trùng tên đăng nhập trên toàn hệ thống
    if (nextUsername !== cur.username) {
      const dupUser = await withSystemBypass((sysTx) =>
        sysTx.query<{ user_id: string }>(
          `SELECT user_id FROM public.iam_users WHERE lower(username) = lower($1) AND user_id <> $2 LIMIT 1`,
          [nextUsername, targetUserId]
        )
      );
      if (dupUser.rows[0]) {
        throw new Error(`Tên đăng nhập "${nextUsername}" đã được sử dụng bởi tài khoản khác.`);
      }
    }

    // Kiểm tra trùng email trong trường nếu thay đổi email
    if (nextEmail && nextEmail !== (cur.email || "").toLowerCase()) {
      const dupEmail = await tx.query<{ user_id: string }>(
        `SELECT user_id FROM public.iam_users WHERE lower(email) = lower($1) AND user_id <> $2 LIMIT 1`,
        [nextEmail, targetUserId]
      );
      if (dupEmail.rows[0]) {
        throw new Error(`Email "${nextEmail}" đã được gán cho tài khoản khác trong trường.`);
      }
    }

    const updatedUserRes = await tx.query(
      `UPDATE public.iam_users
       SET full_name = $2,
           username = $3,
           email = $4,
           phone_masked = $5,
           primary_role = $6,
           status = $7,
           mfa_enabled = $8
       WHERE user_id = $1
       RETURNING *`,
      [targetUserId, nextFullName, nextUsername, nextEmail, nextPhone, nextRole, nextStatus, nextMfa]
    );

    // Đồng bộ hồ sơ nhân sự (sis_staff_profiles) nếu là Cán bộ / Giáo viên / Quản trị
    if (STAFF_ROLES.has(nextRole)) {
      const hasStaffPayload =
        params.moetStaffCode !== undefined ||
        params.departmentName !== undefined ||
        params.qualification !== undefined ||
        params.digitalAiCertStatus !== undefined ||
        params.professionalStandardLevel !== undefined ||
        params.caCertSerial !== undefined ||
        params.caCertValidUntil !== undefined;

      if (hasStaffPayload) {
        const curStaff = await tx.query(`SELECT * FROM public.sis_staff_profiles WHERE user_id = $1 LIMIT 1`, [
          targetUserId,
        ]);
        const sp = curStaff.rows[0];
        const nextStaffCode =
          params.moetStaffCode?.trim() ||
          sp?.moet_staff_code ||
          `CB-${targetUserId.replace(/-/g, "").slice(-6).toUpperCase()}`;
        const nextDept =
          params.departmentName?.trim() ||
          sp?.department_name ||
          (nextRole === "PRINCIPAL" || nextRole === "VICE_PRINCIPAL" ? "Ban Giám hiệu" : "Tổ Chuyên môn");
        const nextQual = params.qualification?.trim() || sp?.qualification || "Cử nhân / Chuyên viên chuẩn ngành";
        const nextAiCert = params.digitalAiCertStatus?.trim() || sp?.digital_ai_cert_status || "COMPLETED_QD3439";
        const nextStdLevel =
          params.professionalStandardLevel?.trim() || sp?.professional_standard_level || "GOOD";
        const nextCaSerial =
          params.caCertSerial !== undefined ? (params.caCertSerial?.trim() || null) : (sp?.ca_cert_serial ?? null);
        const nextCaUntil =
          params.caCertValidUntil !== undefined
            ? (params.caCertValidUntil?.trim() || null)
            : (sp?.ca_cert_valid_until ?? null);

        await tx.query(
          `INSERT INTO public.sis_staff_profiles
            (school_id, user_id, moet_staff_code, department_name, qualification, digital_ai_cert_status, professional_standard_level, ca_cert_serial, ca_cert_valid_until)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (user_id) DO UPDATE SET
             moet_staff_code = EXCLUDED.moet_staff_code,
             department_name = EXCLUDED.department_name,
             qualification = EXCLUDED.qualification,
             digital_ai_cert_status = EXCLUDED.digital_ai_cert_status,
             professional_standard_level = EXCLUDED.professional_standard_level,
             ca_cert_serial = EXCLUDED.ca_cert_serial,
             ca_cert_valid_until = EXCLUDED.ca_cert_valid_until`,
          [
            actor.school_id,
            targetUserId,
            nextStaffCode,
            nextDept,
            nextQual,
            nextAiCert,
            nextStdLevel,
            nextCaSerial,
            nextCaUntil,
          ]
        );
      }
    }

    // Đồng bộ hồ sơ học sinh liên kết (sis_students) nếu user_id được gắn với sis_students
    const linkedStudentRes = await tx.query(`SELECT * FROM public.sis_students WHERE user_id = $1 LIMIT 1`, [
      targetUserId,
    ]);
    if (linkedStudentRes.rows[0]) {
      const stu = linkedStudentRes.rows[0];
      const nextStuCode = params.moetStudentCode?.trim() || stu.moet_student_code;
      const nextDob = params.dateOfBirth?.trim() || stu.date_of_birth;
      const nextGender = params.gender?.trim() || stu.gender;
      const nextEthnicity = params.ethnicityCode?.trim() || stu.ethnicity_code || "01";
      const nextClassId = params.classId?.trim() || stu.current_class_id;
      const nextExemption =
        params.policyExemptionPct !== undefined
          ? Math.max(0, Math.min(100, Number(params.policyExemptionPct) || 0))
          : Number(stu.policy_exemption_pct || 0);
      const nextLifecycle =
        params.studentLifecycleStatus && VALID_STUDENT_LIFECYCLE.includes(params.studentLifecycleStatus as any)
          ? params.studentLifecycleStatus
          : stu.lifecycle_status;

      if (nextStuCode !== stu.moet_student_code) {
        const dupCode = await withSystemBypass((sysTx) =>
          sysTx.query<{ student_id: string }>(
            `SELECT student_id FROM public.sis_students WHERE moet_student_code = $1 AND student_id <> $2 LIMIT 1`,
            [nextStuCode, stu.student_id]
          )
        );
        if (dupCode.rows[0]) {
          throw new Error(`Mã học sinh Bộ GDĐT "${nextStuCode}" đã tồn tại trên hệ thống.`);
        }
      }

      const nextFatherName =
        params.fatherFullName !== undefined ? params.fatherFullName.trim() || null : stu.father_full_name;
      const nextFatherPhone =
        params.fatherPhone !== undefined ? params.fatherPhone.trim() || null : stu.father_phone;
      const nextFatherEmail =
        params.fatherEmail !== undefined ? params.fatherEmail.trim().toLowerCase() || null : stu.father_email;
      const nextFatherOcc =
        params.fatherOccupation !== undefined ? params.fatherOccupation.trim() || null : stu.father_occupation;
      const nextMotherName =
        params.motherFullName !== undefined ? params.motherFullName.trim() || null : stu.mother_full_name;
      const nextMotherPhone =
        params.motherPhone !== undefined ? params.motherPhone.trim() || null : stu.mother_phone;
      const nextMotherEmail =
        params.motherEmail !== undefined ? params.motherEmail.trim().toLowerCase() || null : stu.mother_email;
      const nextMotherOcc =
        params.motherOccupation !== undefined ? params.motherOccupation.trim() || null : stu.mother_occupation;
      const nextFamilyAddress =
        params.familyAddress !== undefined ? params.familyAddress.trim() || null : stu.family_address;

      await tx.query(
        `UPDATE public.sis_students
         SET full_name = $2,
             moet_student_code = $3,
             date_of_birth = $4,
             gender = $5,
             ethnicity_code = $6,
             current_class_id = $7,
             policy_exemption_pct = $8,
             lifecycle_status = $9,
             father_full_name = $10,
             father_phone = $11,
             father_email = $12,
             father_occupation = $13,
             mother_full_name = $14,
             mother_phone = $15,
             mother_email = $16,
             mother_occupation = $17,
             family_address = $18
         WHERE student_id = $1`,
        [
          stu.student_id,
          nextFullName,
          nextStuCode,
          nextDob,
          nextGender,
          nextEthnicity,
          nextClassId,
          nextExemption,
          nextLifecycle,
          nextFatherName,
          nextFatherPhone,
          nextFatherEmail,
          nextFatherOcc,
          nextMotherName,
          nextMotherPhone,
          nextMotherEmail,
          nextMotherOcc,
          nextFamilyAddress,
        ]
      );

      if (nextClassId && nextClassId !== stu.current_class_id) {
        await tx.query(
          `UPDATE public.gb_score_entries SET class_id = $2 WHERE student_id = $1 AND lock_status = 'OPEN'`,
          [stu.student_id, nextClassId]
        );
      }
      if (nextLifecycle !== "ACTIVE") {
        await tx.query(`UPDATE public.sis_students SET current_class_id = NULL WHERE student_id = $1`, [stu.student_id]);
        await tx.query(`UPDATE public.sis_guardian_links SET active = false WHERE student_id = $1`, [stu.student_id]);
      }
    }

    // Đồng bộ mối quan hệ giám hộ nếu là Phụ huynh và có truyền guardianRelationship
    if (nextRole === "PARENT" && params.guardianRelationship?.trim()) {
      await tx.query(
        `UPDATE public.sis_guardian_links
         SET relationship = $2
         WHERE guardian_user_id = $1 AND active = true`,
        [targetUserId, params.guardianRelationship.trim()]
      );
    }

    // Nếu tài khoản bị chuyển sang LOCKED hoặc INACTIVE -> thu hồi ngay toàn bộ phiên hoạt động!
    if (nextStatus !== "ACTIVE") {
      await this.revokeActiveSessionsForDeactivatedUser(tx, targetUserId);
    } else {
      identityAndVneidService.evictUserCache(targetUserId);
    }

    // Đồng bộ metadata sang Cloud Supabase Auth (auth.users) nếu đang chạy Cloud
    await this.syncCloudAuthUserMetadata(targetUserId, {
      fullName: nextFullName,
      primaryRole: nextRole,
      username: nextUsername,
      email: nextEmail,
    });

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "ADMIN_PRINCIPAL_USER_UPDATED",
      targetEntity: "iam_users",
      targetId: targetUserId,
      beforeState: {
        fullName: cur.full_name,
        username: cur.username,
        email: cur.email,
        phoneMasked: cur.phone_masked,
        primaryRole: cur.primary_role,
        status: cur.status,
        mfaEnabled: cur.mfa_enabled,
      },
      afterState: {
        fullName: nextFullName,
        username: nextUsername,
        email: nextEmail,
        phoneMasked: nextPhone,
        primaryRole: nextRole,
        status: nextStatus,
        mfaEnabled: nextMfa,
      },
      reason:
        params.reason?.trim() ||
        `${actor.primary_role === "SCHOOL_ADMIN" ? "Quản trị viên (Admin)" : "Hiệu trưởng"} cập nhật thông tin hồ sơ người dùng toàn trường`,
    });

    return {
      user: updatedUserRes.rows[0],
      sessionsRevoked: nextStatus !== "ACTIVE",
    };
  }

  async updateStudentOnlyPerson(
    tx: SqlClient,
    actor: AuthTokenPayload,
    studentId: string,
    params: UpdateStudentOnlyPersonInput
  ) {
    this.assertAdminOrPrincipal(actor, "EDIT_PERSON_STUDENT", "sis_students", studentId);

    const existingRes = await tx.query(`SELECT * FROM public.sis_students WHERE student_id = $1 LIMIT 1`, [studentId]);
    const cur = existingRes.rows[0];
    if (!cur) {
      throw new Error("Không tìm thấy hồ sơ học sinh trong phạm vi trường học hiện tại.");
    }

    const nextFullName = params.fullName !== undefined ? params.fullName.trim() : cur.full_name;
    if (!nextFullName) {
      throw new Error("Họ và tên học sinh không được để trống.");
    }

    const nextCode = params.moetStudentCode !== undefined ? params.moetStudentCode.trim() : cur.moet_student_code;
    if (!nextCode) {
      throw new Error("Mã học sinh Bộ GDĐT không được để trống.");
    }
    if (nextCode !== cur.moet_student_code) {
      const dupCode = await withSystemBypass((sysTx) =>
        sysTx.query<{ student_id: string }>(
          `SELECT student_id FROM public.sis_students WHERE moet_student_code = $1 AND student_id <> $2 LIMIT 1`,
          [nextCode, studentId]
        )
      );
      if (dupCode.rows[0]) {
        throw new Error(`Mã học sinh Bộ GDĐT "${nextCode}" đã tồn tại trên hệ thống.`);
      }
    }

    const nextDob = params.dateOfBirth?.trim() || cur.date_of_birth;
    const nextGender = params.gender?.trim() || cur.gender;
    const nextEthnicity = params.ethnicityCode?.trim() || cur.ethnicity_code || "01";
    const nextClassId = params.classId?.trim() || cur.current_class_id;
    const nextExemption =
      params.policyExemptionPct !== undefined
        ? Math.max(0, Math.min(100, Number(params.policyExemptionPct) || 0))
        : Number(cur.policy_exemption_pct || 0);
    const nextLifecycle =
      params.lifecycleStatus && VALID_STUDENT_LIFECYCLE.includes(params.lifecycleStatus as any)
        ? params.lifecycleStatus
        : cur.lifecycle_status;

    const nextFatherName =
      params.fatherFullName !== undefined ? params.fatherFullName.trim() || null : cur.father_full_name;
    const nextFatherPhone =
      params.fatherPhone !== undefined ? params.fatherPhone.trim() || null : cur.father_phone;
    const nextFatherEmail =
      params.fatherEmail !== undefined ? params.fatherEmail.trim().toLowerCase() || null : cur.father_email;
    const nextFatherOcc =
      params.fatherOccupation !== undefined ? params.fatherOccupation.trim() || null : cur.father_occupation;
    const nextMotherName =
      params.motherFullName !== undefined ? params.motherFullName.trim() || null : cur.mother_full_name;
    const nextMotherPhone =
      params.motherPhone !== undefined ? params.motherPhone.trim() || null : cur.mother_phone;
    const nextMotherEmail =
      params.motherEmail !== undefined ? params.motherEmail.trim().toLowerCase() || null : cur.mother_email;
    const nextMotherOcc =
      params.motherOccupation !== undefined ? params.motherOccupation.trim() || null : cur.mother_occupation;
    const nextFamilyAddress =
      params.familyAddress !== undefined ? params.familyAddress.trim() || null : cur.family_address;

    const updatedRes = await tx.query(
      `UPDATE public.sis_students
       SET moet_student_code = $2,
           full_name = $3,
           date_of_birth = $4,
           gender = $5,
           ethnicity_code = $6,
           current_class_id = $7,
           policy_exemption_pct = $8,
           lifecycle_status = $9,
           father_full_name = $10,
           father_phone = $11,
           father_email = $12,
           father_occupation = $13,
           mother_full_name = $14,
           mother_phone = $15,
           mother_email = $16,
           mother_occupation = $17,
           family_address = $18
       WHERE student_id = $1
       RETURNING *`,
      [
        studentId,
        nextCode,
        nextFullName,
        nextDob,
        nextGender,
        nextEthnicity,
        nextClassId,
        nextExemption,
        nextLifecycle,
        nextFatherName,
        nextFatherPhone,
        nextFatherEmail,
        nextFatherOcc,
        nextMotherName,
        nextMotherPhone,
        nextMotherEmail,
        nextMotherOcc,
        nextFamilyAddress,
      ]
    );

    if (cur.user_id && nextFullName !== cur.full_name) {
      await tx.query(`UPDATE public.iam_users SET full_name = $2 WHERE user_id = $1`, [cur.user_id, nextFullName]);
      identityAndVneidService.evictUserCache(cur.user_id);
      await this.syncCloudAuthUserMetadata(cur.user_id, { fullName: nextFullName });
    }

    if (nextClassId && nextClassId !== cur.current_class_id) {
      await tx.query(
        `UPDATE public.gb_score_entries SET class_id = $2 WHERE student_id = $1 AND lock_status = 'OPEN'`,
        [studentId, nextClassId]
      );
    }

    // Cập nhật thông tin phụ huynh liên kết nếu có nhập
    const gName = (params.guardianName || "").trim();
    if (gName) {
      const gRel = (params.guardianRelationship || "").trim() || "Phụ huynh";
      const gPhone = (params.guardianPhone || "").trim() || "090***889";
      const gEmail = (params.guardianEmail || "").trim().toLowerCase();

      const curLink = await tx.query<{
        link_id: string;
        guardian_user_id: string;
        email: string | null;
        linked_count: number;
      }>(
        `SELECT gl.link_id, gl.guardian_user_id, u.email,
                (SELECT count(*)::int FROM public.sis_guardian_links gl2
                 WHERE gl2.guardian_user_id = gl.guardian_user_id AND gl2.active = true) AS linked_count
         FROM public.sis_guardian_links gl
         JOIN public.iam_users u ON u.user_id = gl.guardian_user_id
         WHERE gl.student_id = $1 AND gl.active = true
         LIMIT 1`,
        [studentId]
      );

      if (curLink.rows[0] && Number(curLink.rows[0].linked_count) <= 1) {
        const finalEmail = gEmail || curLink.rows[0].email || `ph.${Date.now().toString().slice(-6)}@ph.edu.vn`;
        await tx.query(
          `UPDATE public.iam_users SET full_name = $2, phone_masked = $3, email = $4 WHERE user_id = $1`,
          [curLink.rows[0].guardian_user_id, gName, gPhone, finalEmail]
        );
        await tx.query(`UPDATE public.sis_guardian_links SET relationship = $2 WHERE link_id = $1`, [
          curLink.rows[0].link_id,
          gRel,
        ]);
        identityAndVneidService.evictUserCache(curLink.rows[0].guardian_user_id);
      } else {
        let guardianUserId = "";
        if (gEmail) {
          const found = await tx.query<{ user_id: string }>(
            `SELECT user_id FROM public.iam_users WHERE lower(email) = $1 AND primary_role = 'PARENT' LIMIT 1`,
            [gEmail]
          );
          guardianUserId = found.rows[0]?.user_id || "";
        }
        if (guardianUserId) {
          await tx.query(
            `UPDATE public.iam_users SET full_name = $2, phone_masked = COALESCE(NULLIF($3, ''), phone_masked) WHERE user_id = $1`,
            [guardianUserId, gName, gPhone]
          );
        } else {
          const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
          const username = `ph.${suffix}`;
          const created = await tx.query<{ user_id: string }>(
            `INSERT INTO public.iam_users
              (school_id, username, password_hash, full_name, email, phone_masked, primary_role, mfa_enabled, status)
             VALUES ($1, $2, 'Demo@2026', $3, $4, $5, 'PARENT', false, 'ACTIVE')
             RETURNING user_id`,
            [actor.school_id, username, gName, gEmail || `${username}@ph.edu.vn`, gPhone]
          );
          guardianUserId = created.rows[0].user_id;
        }
        await tx.query(
          `UPDATE public.sis_guardian_links SET active = false WHERE student_id = $1 AND guardian_user_id <> $2`,
          [studentId, guardianUserId]
        );
        await tx.query(
          `INSERT INTO public.sis_guardian_links (school_id, guardian_user_id, student_id, relationship, active)
           VALUES ($1, $2, $3, $4, true)
           ON CONFLICT (guardian_user_id, student_id)
           DO UPDATE SET relationship = EXCLUDED.relationship, active = true`,
          [actor.school_id, guardianUserId, studentId, gRel]
        );
      }
    }

    await wormAuditService.append(tx, {
      schoolId: actor.school_id,
      actorUserId: actor.sub,
      actorRole: actor.primary_role,
      actionCode: "ADMIN_PRINCIPAL_STUDENT_UPDATED",
      targetEntity: "sis_students",
      targetId: studentId,
      beforeState: {
        moetStudentCode: cur.moet_student_code,
        fullName: cur.full_name,
        classId: cur.current_class_id,
        lifecycleStatus: cur.lifecycle_status,
      },
      afterState: {
        moetStudentCode: nextCode,
        fullName: nextFullName,
        classId: nextClassId,
        lifecycleStatus: nextLifecycle,
      },
      reason:
        params.reason?.trim() ||
        `${actor.primary_role === "SCHOOL_ADMIN" ? "Quản trị viên (Admin)" : "Hiệu trưởng"} cập nhật hồ sơ học sinh toàn trường`,
    });

    return { student: updatedRes.rows[0] };
  }
}

export const peopleDirectoryAdminService = new PeopleDirectoryAdminService();
