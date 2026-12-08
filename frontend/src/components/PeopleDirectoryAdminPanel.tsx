import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Pencil,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  FilterBar,
  formatRoleName,
  getRoleBadgeClasses,
  matchesVietnameseSearch,
  PageHeader,
  ROLE_VI_LABELS,
  SectionCard,
  StatusBadge,
} from "./ui/SharedUi";

const LEADERSHIP_AND_ADMIN_ROLES = new Set(["PRINCIPAL", "VICE_PRINCIPAL", "SCHOOL_ADMIN"]);
const TEACHING_ROLES = new Set(["HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"]);
const SUPPORT_ROLES = new Set(["REGISTRAR", "CLERK_SEAL", "ACCOUNTANT", "SCHOOL_NURSE", "ASSET_MANAGER"]);
const STAFF_ROLES = new Set([
  ...LEADERSHIP_AND_ADMIN_ROLES,
  ...TEACHING_ROLES,
  ...SUPPORT_ROLES,
]);

const ALL_ROLE_OPTIONS = Object.entries(ROLE_VI_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export interface UnifiedPersonRow {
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
  moet_staff_code: string | null;
  department_name: string | null;
  qualification: string | null;
  digital_ai_cert_status: string | null;
  professional_standard_level: string | null;
  ca_cert_serial: string | null;
  ca_cert_valid_until: string | null;
  moet_student_code: string | null;
  date_of_birth: string | null;
  gender: string | null;
  ethnicity_code: string | null;
  current_class_id: string | null;
  class_name: string | null;
  policy_exemption_pct: number | null;
  student_lifecycle_status: string | null;
  guardian_name: string | null;
  guardian_relationship: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  father_full_name?: string | null;
  father_phone?: string | null;
  father_email?: string | null;
  father_occupation?: string | null;
  mother_full_name?: string | null;
  mother_phone?: string | null;
  mother_email?: string | null;
  mother_occupation?: string | null;
  family_address?: string | null;
  linked_children: Array<{
    link_id: string;
    student_id: string;
    student_name: string;
    class_name: string | null;
    relationship: string;
  }>;
  created_at: string | null;
}

interface PeopleDirectoryPayload {
  people: UnifiedPersonRow[];
  classes: Array<{ class_id: string; class_name: string; grade_level: number; room_code: string | null }>;
  summary: {
    totalPeople: number;
    staffCount: number;
    studentCount: number;
    parentCount: number;
    activeCount: number;
    lockedOrInactiveCount: number;
    accountsWithLogin: number;
    studentOnlyProfiles: number;
  };
  editorRole: string;
}

interface EditDraftState {
  fullName: string;
  username: string;
  email: string;
  phoneMasked: string;
  primaryRole: string;
  status: string;
  mfaEnabled: boolean;
  // Staff fields
  moetStaffCode: string;
  departmentName: string;
  qualification: string;
  digitalAiCertStatus: string;
  professionalStandardLevel: string;
  caCertSerial: string;
  caCertValidUntil: string;
  // Student fields
  moetStudentCode: string;
  dateOfBirth: string;
  gender: string;
  ethnicityCode: string;
  classId: string;
  policyExemptionPct: string;
  studentLifecycleStatus: string;
  // Guardian & Parents fields
  familyAddress: string;
  fatherFullName: string;
  fatherPhone: string;
  fatherEmail: string;
  fatherOccupation: string;
  motherFullName: string;
  motherPhone: string;
  motherEmail: string;
  motherOccupation: string;
  guardianName: string;
  guardianRelationship: string;
  guardianPhone: string;
  guardianEmail: string;
  // Audit reason
  reason: string;
}

export function PeopleDirectoryAdminPanel({
  initialData,
  onRefresh,
  onDirectoryChanged,
  notify,
  embedded = false,
}: {
  initialData?: PeopleDirectoryPayload | null;
  onRefresh?: () => Promise<void>;
  onDirectoryChanged?: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
  embedded?: boolean;
}) {
  const { profile, refreshProfile } = useAuth();
  const role = profile?.primary_role || "";
  const isAuthorized = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  const currentUserId = profile?.sub || "";

  const [data, setData] = useState<PeopleDirectoryPayload | null>(initialData || null);
  const [loading, setLoading] = useState(!initialData);
  const [saving, setSaving] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [editingPerson, setEditingPerson] = useState<UnifiedPersonRow | null>(null);
  const [draft, setDraft] = useState<EditDraftState | null>(null);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
    }
  }, [initialData]);

  const loadDirectory = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    try {
      const res = await api.request<PeopleDirectoryPayload>("/identity/people");
      setData(res);
    } catch (err: any) {
      notify(err.message || "Không thể tải danh bạ người dùng toàn trường.", true);
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, notify]);

  useEffect(() => {
    if (!initialData && isAuthorized) {
      void loadDirectory();
    }
  }, [initialData, isAuthorized, loadDirectory]);

  useEffect(() => {
    if (!editingPerson) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !saving) {
        setEditingPerson(null);
        setDraft(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingPerson, saving]);

  const allPeople = data?.people || [];
  const classes = data?.classes || [];

  const filteredPeople = useMemo(() => {
    return allPeople.filter((p) => {
      if (groupFilter === "LEADERSHIP_ADMIN" && !LEADERSHIP_AND_ADMIN_ROLES.has(p.primary_role)) return false;
      if (groupFilter === "TEACHING" && !TEACHING_ROLES.has(p.primary_role)) return false;
      if (groupFilter === "SUPPORT" && !SUPPORT_ROLES.has(p.primary_role)) return false;
      if (groupFilter === "STUDENT" && p.primary_role !== "STUDENT") return false;
      if (groupFilter === "PARENT" && p.primary_role !== "PARENT") return false;

      if (roleFilter !== "ALL" && p.primary_role !== roleFilter) return false;
      if (statusFilter !== "ALL" && p.account_status !== statusFilter) return false;

      return matchesVietnameseSearch(
        [
          p.full_name,
          p.username,
          p.email,
          p.phone_masked,
          p.primary_role,
          formatRoleName(p.primary_role),
          p.moet_staff_code,
          p.department_name,
          p.qualification,
          p.moet_student_code,
          p.class_name,
          p.family_address,
          p.father_full_name,
          p.father_phone,
          p.mother_full_name,
          p.mother_phone,
          p.guardian_name,
          p.guardian_phone,
          ...p.linked_children.map((c) => `${c.student_name} ${c.class_name || ""} ${c.relationship}`),
        ],
        search
      );
    });
  }, [allPeople, groupFilter, roleFilter, statusFilter, search]);

  const openEditModal = (person: UnifiedPersonRow) => {
    setEditingPerson(person);
    setDraft({
      fullName: person.full_name || "",
      username: person.username || "",
      email: person.email || "",
      phoneMasked: person.phone_masked || "",
      primaryRole: person.primary_role || "STUDENT",
      status: person.account_status || "ACTIVE",
      mfaEnabled: Boolean(person.mfa_enabled),
      moetStaffCode: person.moet_staff_code || "",
      departmentName: person.department_name || "",
      qualification: person.qualification || "",
      digitalAiCertStatus: person.digital_ai_cert_status || "COMPLETED_QD3439",
      professionalStandardLevel: person.professional_standard_level || "GOOD",
      caCertSerial: person.ca_cert_serial || "",
      caCertValidUntil: person.ca_cert_valid_until || "",
      moetStudentCode: person.moet_student_code || "",
      dateOfBirth: person.date_of_birth || "2011-06-18",
      gender: person.gender || "Nam",
      ethnicityCode: person.ethnicity_code || "01",
      classId: person.current_class_id || classes[0]?.class_id || "",
      policyExemptionPct: String(person.policy_exemption_pct ?? 0),
      studentLifecycleStatus: person.student_lifecycle_status || "ACTIVE",
      familyAddress: person.family_address || "",
      fatherFullName: person.father_full_name || "",
      fatherPhone: person.father_phone || "",
      fatherEmail: person.father_email || "",
      fatherOccupation: person.father_occupation || "",
      motherFullName: person.mother_full_name || "",
      motherPhone: person.mother_phone || "",
      motherEmail: person.mother_email || "",
      motherOccupation: person.mother_occupation || "",
      guardianName: person.guardian_name || "",
      guardianRelationship:
        person.guardian_relationship || person.linked_children[0]?.relationship || "Bố đẻ",
      guardianPhone: person.guardian_phone || "",
      guardianEmail: person.guardian_email || "",
      reason: "",
    });
  };

  const closeEditModal = () => {
    if (saving) return;
    setEditingPerson(null);
    setDraft(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPerson || !draft) return;

    const trimmedName = draft.fullName.trim();
    if (!trimmedName) {
      notify("Họ và tên không được để trống.", true);
      return;
    }

    setSaving(true);
    try {
      if (editingPerson.record_type === "USER" && editingPerson.user_id) {
        const isStaff = STAFF_ROLES.has(draft.primaryRole);
        const hasLinkedStudent = Boolean(editingPerson.student_id);
        const payload: Record<string, any> = {
          fullName: trimmedName,
          username: draft.username.trim().toLowerCase(),
          email: draft.email.trim().toLowerCase(),
          phoneMasked: draft.phoneMasked.trim(),
          primaryRole: draft.primaryRole,
          status: draft.status,
          mfaEnabled: draft.mfaEnabled,
          reason: draft.reason.trim() || undefined,
        };

        if (isStaff) {
          payload.moetStaffCode = draft.moetStaffCode.trim();
          payload.departmentName = draft.departmentName.trim();
          payload.qualification = draft.qualification.trim();
          payload.digitalAiCertStatus = draft.digitalAiCertStatus;
          payload.professionalStandardLevel = draft.professionalStandardLevel;
          payload.caCertSerial = draft.caCertSerial.trim() || null;
          payload.caCertValidUntil = draft.caCertValidUntil.trim() || null;
        }

        if (hasLinkedStudent) {
          payload.moetStudentCode = draft.moetStudentCode.trim();
          payload.dateOfBirth = draft.dateOfBirth;
          payload.gender = draft.gender;
          payload.ethnicityCode = draft.ethnicityCode.trim() || "01";
          payload.classId = draft.classId || undefined;
          payload.policyExemptionPct = Math.max(0, Math.min(100, Number(draft.policyExemptionPct) || 0));
          payload.studentLifecycleStatus = draft.studentLifecycleStatus;
          payload.familyAddress = draft.familyAddress.trim();
          payload.fatherFullName = draft.fatherFullName.trim();
          payload.fatherPhone = draft.fatherPhone.trim();
          payload.fatherEmail = draft.fatherEmail.trim().toLowerCase();
          payload.fatherOccupation = draft.fatherOccupation.trim();
          payload.motherFullName = draft.motherFullName.trim();
          payload.motherPhone = draft.motherPhone.trim();
          payload.motherEmail = draft.motherEmail.trim().toLowerCase();
          payload.motherOccupation = draft.motherOccupation.trim();
        }

        if (draft.primaryRole === "PARENT" && editingPerson.linked_children.length > 0) {
          payload.guardianRelationship = draft.guardianRelationship.trim();
        }

        const res = await api.request(`/identity/people/users/${editingPerson.user_id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        notify(
          res.sessionsRevoked
            ? `Đã cập nhật hồ sơ "${trimmedName}" và thu hồi toàn bộ phiên đăng nhập do thay đổi trạng thái tài khoản.`
            : `Đã cập nhật thành công thông tin của "${trimmedName}" (${formatRoleName(draft.primaryRole)}).`
        );

        if (editingPerson.user_id === currentUserId) {
          await refreshProfile();
        }
      } else if (editingPerson.student_id) {
        const gName = draft.guardianName.trim();
        await api.request(`/identity/people/students/${editingPerson.student_id}`, {
          method: "PUT",
          body: JSON.stringify({
            moetStudentCode: draft.moetStudentCode.trim(),
            fullName: trimmedName,
            dateOfBirth: draft.dateOfBirth,
            gender: draft.gender,
            ethnicityCode: draft.ethnicityCode.trim() || "01",
            classId: draft.classId || undefined,
            policyExemptionPct: Math.max(0, Math.min(100, Number(draft.policyExemptionPct) || 0)),
            lifecycleStatus: draft.studentLifecycleStatus,
            familyAddress: draft.familyAddress.trim(),
            fatherFullName: draft.fatherFullName.trim(),
            fatherPhone: draft.fatherPhone.trim(),
            fatherEmail: draft.fatherEmail.trim().toLowerCase(),
            fatherOccupation: draft.fatherOccupation.trim(),
            motherFullName: draft.motherFullName.trim(),
            motherPhone: draft.motherPhone.trim(),
            motherEmail: draft.motherEmail.trim().toLowerCase(),
            motherOccupation: draft.motherOccupation.trim(),
            guardianName: gName || undefined,
            guardianRelationship: gName ? draft.guardianRelationship.trim() : undefined,
            guardianPhone: gName ? draft.guardianPhone.trim() : undefined,
            guardianEmail: gName && draft.guardianEmail.trim() ? draft.guardianEmail.trim().toLowerCase() : undefined,
            reason: draft.reason.trim() || undefined,
          }),
        });
        notify(`Đã cập nhật thành công hồ sơ học sinh "${trimmedName}".`);
      }

      setEditingPerson(null);
      setDraft(null);
      void loadDirectory();
      if (onDirectoryChanged) void onDirectoryChanged();
      if (onRefresh) void onRefresh();
    } catch (err: any) {
      notify(err.message || "Không thể lưu thay đổi thông tin.", true);
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSessions = async (person: UnifiedPersonRow) => {
    if (!person.user_id) return;
    setRevokingId(person.user_id);
    try {
      await api.request(`/identity/sessions/${person.user_id}/revoke`, { method: "POST" });
      notify(`Đã thu hồi toàn bộ phiên đăng nhập đang hoạt động của "${person.full_name}".`);
      await loadDirectory();
    } catch (err: any) {
      notify(err.message || "Không thể thu hồi phiên đăng nhập.", true);
    } finally {
      setRevokingId(null);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="p-6 bg-[#FEF2F2] border-2 border-[#FECACA] rounded-xl text-sm text-[#991B1B] flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Không có quyền truy cập khu vực chỉnh sửa thông tin mọi người</div>
          <p className="mt-1 text-xs">
            Chức năng này chỉ dành riêng cho <strong>Quản trị CNTT (Admin)</strong> hoặc{" "}
            <strong>Hiệu trưởng</strong> nhà trường theo chính sách phân quyền RBAC (M2.4).
          </p>
        </div>
      </div>
    );
  }

  const isEditingSelf = Boolean(editingPerson?.user_id && editingPerson.user_id === currentUserId);
  const isEditingStaffRole = Boolean(draft && editingPerson?.record_type === "USER" && STAFF_ROLES.has(draft.primaryRole));
  const isEditingStudent = Boolean(editingPerson?.student_id);
  const isEditingParent = Boolean(draft && editingPerson?.record_type === "USER" && draft.primaryRole === "PARENT");

  return (
    <div>
      {!embedded && (
        <PageHeader
          title="Quản lý & Sửa thông tin mọi người"
          description="Danh bạ tập trung toàn trường (Ban Giám hiệu, Giáo viên, Nhân viên, Học sinh & Phụ huynh) — chỉ cấp quyền chỉnh sửa cho Quản trị viên (Admin) hoặc Hiệu trưởng và tự động ghi nhật ký bất biến WORM."
          actions={
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E0F2FE] border border-[#7DD3FC] text-xs font-bold text-[#0369A1]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Quyền chỉnh sửa: {formatRoleName(role)}
              </span>
              <button
                type="button"
                onClick={() => void loadDirectory()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-[#F0F9FF] border-2 border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Làm mới
              </button>
            </div>
          }
        />
      )}

      <div className="space-y-5">
        {/* Thống kê nhanh toàn bộ thành viên trong trường */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-[#E0F2FE] border-2 border-[#38BDF8] rounded-xl p-4 shadow-2xs">
            <div className="text-xs font-bold text-[#075985]">Tổng thành viên trường</div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono text-[#0369A1]">
              {data?.summary?.totalPeople ?? allPeople.length}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#0C4A6E]">
              {data?.summary?.accountsWithLogin ?? 0} tài khoản · {data?.summary?.studentOnlyProfiles ?? 0} hồ sơ HS chưa gắn TK
            </div>
          </div>

          <div className="bg-[#EEF2FF] border-2 border-[#818CF8] rounded-xl p-4 shadow-2xs">
            <div className="text-xs font-bold text-[#3730A3]">BGH, Giáo viên &amp; NV</div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono text-[#312E81]">
              {data?.summary?.staffCount ?? 0}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#3730A3]">Cán bộ quản lý, GV, giáo vụ, y tế</div>
          </div>

          <div className="bg-[#D1FAE5] border-2 border-[#34D399] rounded-xl p-4 shadow-2xs">
            <div className="text-xs font-bold text-[#065F46]">Học sinh toàn trường</div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono text-[#064E3B]">
              {data?.summary?.studentCount ?? 0}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#065F46]">Đồng bộ SSoT SIS &amp; Sổ điểm</div>
          </div>

          <div className="bg-[#FEF3C7] border-2 border-[#FBBF24] rounded-xl p-4 shadow-2xs">
            <div className="text-xs font-bold text-[#92400E]">Phụ huynh liên kết</div>
            <div className="mt-1.5 text-2xl font-extrabold font-mono text-[#78350F]">
              {data?.summary?.parentCount ?? 0}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#92400E]">Tài khoản Cổng Phụ huynh</div>
          </div>

          <div className="bg-[#F3E8FF] border-2 border-[#A78BFA] rounded-xl p-4 col-span-2 lg:col-span-1 shadow-2xs">
            <div className="text-xs font-bold text-[#5B21B6]">Trạng thái tài khoản</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono text-[#059669]">
                {data?.summary?.activeCount ?? 0}
              </span>
              <span className="text-xs font-bold text-[#4C1D95]">hoạt động</span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#5B21B6]">
              Khóa / Ngừng HĐ:{" "}
              <strong className="font-mono text-[#B91C1C]">{data?.summary?.lockedOrInactiveCount ?? 0}</strong>
            </div>
          </div>
        </div>

        <SectionCard
          title="Danh bạ & Chỉnh sửa thông tin mọi người trong trường"
          subtitle="Tìm kiếm theo họ tên, tài khoản, email, SĐT, mã cán bộ/học sinh hoặc lớp và bấm Sửa để cập nhật trực tiếp"
          moduleTag="M2.1 · M2.4 · M3.1"
          noPadding
          headerRight={
            embedded ? (
              <button
                type="button"
                onClick={() => void loadDirectory()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Tải lại danh bạ
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 px-1">
                <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                Ghi nhận nhật ký WORM mọi lần sửa
              </span>
            )
          }
        >
          <div className="p-4 border-b border-slate-100">
            <FilterBar
              className=""
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Tìm họ tên, username, email, SĐT, mã CB/HS, lớp học, phụ huynh..."
              selects={[
                {
                  id: "people-group",
                  ariaLabel: "Lọc theo nhóm đối tượng",
                  value: groupFilter,
                  onChange: setGroupFilter,
                  options: [
                    { value: "ALL", label: "Tất cả mọi người" },
                    { value: "LEADERSHIP_ADMIN", label: "Ban Giám hiệu & Admin" },
                    { value: "TEACHING", label: "Giáo viên & Tổ trưởng CM" },
                    { value: "SUPPORT", label: "Giáo vụ · Văn thư · Y tế · Kế toán" },
                    { value: "STUDENT", label: "Học sinh" },
                    { value: "PARENT", label: "Phụ huynh" },
                  ],
                },
                {
                  id: "people-role",
                  ariaLabel: "Lọc theo vai trò cụ thể",
                  value: roleFilter,
                  onChange: setRoleFilter,
                  options: [{ value: "ALL", label: "Tất cả vai trò" }, ...ALL_ROLE_OPTIONS],
                },
                {
                  id: "people-status",
                  ariaLabel: "Lọc theo trạng thái",
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: [
                    { value: "ALL", label: "Tất cả trạng thái" },
                    { value: "ACTIVE", label: "Đang hoạt động" },
                    { value: "LOCKED", label: "Tạm khóa" },
                    { value: "INACTIVE", label: "Ngừng hoạt động" },
                  ],
                },
              ]}
              resultCount={filteredPeople.length}
              totalCount={allPeople.length}
              onReset={() => {
                setSearch("");
                setGroupFilter("ALL");
                setRoleFilter("ALL");
                setStatusFilter("ALL");
              }}
            />
          </div>

          {loading && allPeople.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">Đang tải danh bạ toàn bộ thành viên trong trường...</div>
          ) : filteredPeople.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              Không tìm thấy thành viên nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs font-extrabold">
                  <tr>
                    <th className="py-3.5 px-4">Họ và tên · Liên hệ</th>
                    <th className="py-3.5 px-4">Vai trò &amp; Nhóm</th>
                    <th className="py-3.5 px-4">Chi tiết hồ sơ (Tổ / Lớp / Gia đình)</th>
                    <th className="py-3.5 px-4">Trạng thái &amp; Bảo mật</th>
                    <th className="py-3.5 px-4 text-right bg-[#BFDBFE] text-[#1E3A8A] font-extrabold border-l-2 border-[#60A5FA]">
                      Thao tác Admin / HT
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[13px]">
                  {filteredPeople.map((person) => {
                    const isSelf = Boolean(person.user_id && person.user_id === currentUserId);
                    const isStaff = STAFF_ROLES.has(person.primary_role);

                    return (
                      <tr key={person.record_id}>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-[14px] text-slate-950">{person.full_name}</span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-md bg-[#0284C7] text-white border border-[#075985] text-[10px] font-extrabold shadow-2xs">
                                Bạn
                              </span>
                            )}
                            {person.vneid_verified && (
                              <span
                                title="Đã xác minh định danh công dân số VNeID mức 2"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#059669] text-white border border-[#064E3B] text-[10px] font-extrabold shadow-2xs"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                VNeID
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs font-mono">
                            {person.username ? (
                              <span className="px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC] font-bold">
                                @{person.username}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 font-semibold">
                                Chưa gắn TK đăng nhập
                              </span>
                            )}
                            {person.email && (
                              <span className="text-[#0C4A6E] font-semibold">{person.email}</span>
                            )}
                          </div>
                          {person.phone_masked && (
                            <div className="mt-1">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#D1FAE5] text-[#065F46] border border-[#6EE7B7] text-xs font-mono font-bold">
                                SĐT: {person.phone_masked}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div>
                            <span
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border-2 shadow-2xs ${getRoleBadgeClasses(
                                person.primary_role
                              )}`}
                            >
                              {formatRoleName(person.primary_role)}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <span className="inline-block px-2 py-0.5 rounded bg-[#F1F5F9] text-slate-900 border border-slate-300 text-[11px] font-mono font-bold">
                              {person.moet_staff_code ||
                                person.moet_student_code ||
                                (person.record_type === "USER" ? "Tài khoản IAM" : "Hồ sơ SIS")}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {isStaff && (
                            <div className="space-y-1">
                              <div>
                                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#312E81] border border-[#818CF8] text-xs font-bold">
                                  {person.department_name || "Chưa gán tổ / bộ phận"}
                                </span>
                              </div>
                              <div className="text-xs text-slate-800 font-semibold">
                                {person.qualification || "Chưa cập nhật trình độ"}
                              </div>
                            </div>
                          )}

                          {person.primary_role === "STUDENT" && (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="px-2.5 py-0.5 rounded-md bg-[#0284C7] text-white font-bold">
                                  {person.class_name ? `Lớp ${person.class_name}` : "Chưa xếp lớp"}
                                </span>
                                {person.date_of_birth && (
                                  <span className="font-mono font-semibold text-slate-800">
                                    NS: {person.date_of_birth}
                                  </span>
                                )}
                                {person.gender && (
                                  <span className="px-1.5 py-0.2 rounded bg-[#E0F2FE] text-[#075985] border border-[#7DD3FC] font-bold">
                                    {person.gender}
                                  </span>
                                )}
                              </div>
                              {person.father_full_name || person.mother_full_name ? (
                                <div className="text-xs text-slate-800 space-y-1 pt-0.5">
                                  {person.father_full_name && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="px-1.5 py-0.2 rounded bg-[#DBEAFE] text-[#1E40AF] border border-[#60A5FA] font-extrabold text-[10px]">
                                        Bố
                                      </span>
                                      <span className="font-bold text-slate-900">{person.father_full_name}</span>
                                      {person.father_phone && (
                                        <span className="font-mono font-semibold text-[#0369A1]">
                                          ({person.father_phone})
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {person.mother_full_name && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="px-1.5 py-0.2 rounded bg-[#D1FAE5] text-[#065F46] border border-[#34D399] font-extrabold text-[10px]">
                                        Mẹ
                                      </span>
                                      <span className="font-bold text-slate-900">{person.mother_full_name}</span>
                                      {person.mother_phone && (
                                        <span className="font-mono font-semibold text-[#065F46]">
                                          ({person.mother_phone})
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="text-xs font-semibold text-slate-700">
                                  {person.guardian_name
                                    ? `PH: ${person.guardian_name.replace(/\s*\(PH.*\)$/i, "")} (${person.guardian_relationship || "Phụ huynh"})`
                                    : "Chưa liên kết phụ huynh"}
                                  {Number(person.policy_exemption_pct || 0) > 0
                                    ? ` · Miễn giảm ${person.policy_exemption_pct}%`
                                    : ""}
                                </div>
                              )}
                            </div>
                          )}

                          {person.primary_role === "PARENT" && (
                            <div className="space-y-1">
                              {person.linked_children.length > 0 ? (
                                person.linked_children.map((ch) => (
                                  <div
                                    key={ch.link_id}
                                    className="inline-flex flex-wrap items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF3C7] border border-[#FBBF24] text-xs text-[#78350F]"
                                  >
                                    <span className="font-bold">{ch.relationship}</span> của{" "}
                                    <strong className="text-slate-950">{ch.student_name}</strong>
                                    {ch.class_name ? (
                                      <span className="font-bold text-[#0369A1]">(Lớp {ch.class_name})</span>
                                    ) : (
                                      ""
                                    )}
                                  </div>
                                ))
                              ) : (
                                <span className="text-xs font-semibold text-slate-500">Chưa gắn liên kết học sinh</span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge code={person.account_status} />
                            {person.student_lifecycle_status &&
                              person.student_lifecycle_status !== "ACTIVE" &&
                              person.record_type === "USER" && (
                                <StatusBadge code={person.student_lifecycle_status} />
                              )}
                          </div>
                          {person.record_type === "USER" && (
                            <div className="text-[11px] mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold ${
                                  person.mfa_enabled
                                    ? "bg-[#EDE9FE] text-[#5B21B6] border-[#A78BFA]"
                                    : "bg-slate-100 text-slate-700 border-slate-300"
                                }`}
                              >
                                <KeyRound className="w-3 h-3" />
                                {person.mfa_enabled ? "MFA: Bật" : "MFA: Tắt"}
                              </span>
                              {person.active_session_count > 0 && (
                                <span className="px-2 py-0.5 rounded bg-[#DBEAFE] text-[#1D4ED8] border border-[#60A5FA] font-mono font-bold">
                                  {person.active_session_count} phiên
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap bg-[#E6F3FE]/55 border-l-2 border-[#93C5FD]">
                          <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white border-2 border-[#93C5FD] shadow-2xs">
                            <button
                              type="button"
                              onClick={() => openEditModal(person)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-[#1E3A8A] bg-[#2584DB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3 h-3" />
                              Sửa thông tin
                            </button>
                            {person.record_type === "USER" && person.user_id && !isSelf && (
                              <button
                                type="button"
                                disabled={revokingId === person.user_id}
                                onClick={() => void handleRevokeSessions(person)}
                                title="Thu hồi khẩn cấp toàn bộ phiên đăng nhập của người dùng này"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-[#92400E] bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
                              >
                                <LogOut className="w-3 h-3" />
                                Thu hồi phiên
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Modal Chỉnh sửa Thông tin Chi tiết */}
      {editingPerson && draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-person-modal-title"
        >
          <div className="bg-white rounded-2xl border-2 border-[#93C5FD] shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 bg-[#EEF7FF] border-b-2 border-[#BAE6FD] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#2584DB] text-white flex items-center justify-center shrink-0">
                  <UserCog className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="edit-person-modal-title" className="text-base font-bold text-slate-900 truncate">
                    Chỉnh sửa thông tin: {editingPerson.full_name}
                  </h3>
                  <p className="text-xs text-slate-600 truncate">
                    {editingPerson.record_type === "USER"
                      ? `Tài khoản @${editingPerson.username} · Vai trò hiện tại: ${formatRoleName(editingPerson.primary_role)}`
                      : `Hồ sơ học sinh SIS (${editingPerson.moet_student_code}) · Chưa gắn tài khoản đăng nhập`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={saving}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800 cursor-pointer"
                aria-label="Đóng cửa sổ chỉnh sửa"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5 flex-1">
              {/* Khối 1: Thông tin định danh & tài khoản */}
              <div>
                <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-3">
                  1. Thông tin cá nhân &amp; Tài khoản hệ thống
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Họ và tên đầy đủ *
                    </label>
                    <input
                      required
                      value={draft.fullName}
                      onChange={(e) => setDraft((p) => (p ? { ...p, fullName: e.target.value } : p))}
                      className="w-full px-3 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                    />
                  </div>

                  {editingPerson.record_type === "USER" && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tên đăng nhập (Username) *
                        </label>
                        <input
                          required
                          value={draft.username}
                          onChange={(e) => setDraft((p) => (p ? { ...p, username: e.target.value } : p))}
                          className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email đăng nhập / công vụ
                        </label>
                        <input
                          type="email"
                          value={draft.email}
                          onChange={(e) => setDraft((p) => (p ? { ...p, email: e.target.value } : p))}
                          placeholder="nguoidung@chuvanan.edu.vn"
                          className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Số điện thoại liên hệ
                        </label>
                        <input
                          value={draft.phoneMasked}
                          onChange={(e) => setDraft((p) => (p ? { ...p, phoneMasked: e.target.value } : p))}
                          placeholder="VD: 0912***889 hoặc 0912345678"
                          className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Vai trò / Chức danh hệ thống
                        </label>
                        <select
                          value={draft.primaryRole}
                          disabled={isEditingSelf}
                          onChange={(e) => setDraft((p) => (p ? { ...p, primaryRole: e.target.value } : p))}
                          className="w-full px-3 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {ALL_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {isEditingSelf && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Trạng thái tài khoản
                        </label>
                        <select
                          value={draft.status}
                          disabled={isEditingSelf}
                          onChange={(e) => setDraft((p) => (p ? { ...p, status: e.target.value } : p))}
                          className="w-full px-3 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="ACTIVE">Đang hoạt động (ACTIVE)</option>
                          <option value="LOCKED">Tạm khóa (LOCKED — tự động thu hồi phiên)</option>
                          <option value="INACTIVE">Ngừng hoạt động (INACTIVE — tự động thu hồi phiên)</option>
                        </select>
                        {isEditingSelf && (
                          <p className="text-[11px] text-slate-500 mt-1">
                            Không thể tự khóa tài khoản đang sử dụng.
                          </p>
                        )}
                      </div>

                      <div className="flex items-center pt-5">
                        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={draft.mfaEnabled}
                            onChange={(e) => setDraft((p) => (p ? { ...p, mfaEnabled: e.target.checked } : p))}
                            className="w-4 h-4 rounded border-slate-300 text-[#2584DB]"
                          />
                          <span>Yêu cầu xác thực đa yếu tố (MFA / OTP)</span>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Khối 2A: Hồ sơ nhân sự / giáo viên */}
              {isEditingStaffRole && (
                <div className="pt-4 border-t border-slate-200">
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-3">
                    2. Hồ sơ Cán bộ / Giáo viên (SIS HR)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mã cán bộ / GV</label>
                      <input
                        value={draft.moetStaffCode}
                        onChange={(e) => setDraft((p) => (p ? { ...p, moetStaffCode: e.target.value } : p))}
                        placeholder="VD: GV-CVA-012"
                        className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tổ chuyên môn / Phòng ban</label>
                      <input
                        value={draft.departmentName}
                        onChange={(e) => setDraft((p) => (p ? { ...p, departmentName: e.target.value } : p))}
                        placeholder="VD: Tổ Toán - Tin"
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Trình độ đào tạo</label>
                      <input
                        value={draft.qualification}
                        onChange={(e) => setDraft((p) => (p ? { ...p, qualification: e.target.value } : p))}
                        placeholder="VD: Thạc sĩ Sư phạm"
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Chứng nhận AI (QĐ 3439)</label>
                      <select
                        value={draft.digitalAiCertStatus}
                        onChange={(e) => setDraft((p) => (p ? { ...p, digitalAiCertStatus: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      >
                        <option value="COMPLETED_QD3439">Đạt chuẩn AI QĐ 3439</option>
                        <option value="IN_TRAINING_QD3439">Đang bồi dưỡng AI</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Chuẩn nghề nghiệp</label>
                      <select
                        value={draft.professionalStandardLevel}
                        onChange={(e) =>
                          setDraft((p) => (p ? { ...p, professionalStandardLevel: e.target.value } : p))
                        }
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      >
                        <option value="EXCELLENT">Xuất sắc</option>
                        <option value="GOOD">Tốt</option>
                        <option value="PASS">Đạt</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Số chứng thư số (CA)</label>
                      <input
                        value={draft.caCertSerial}
                        onChange={(e) => setDraft((p) => (p ? { ...p, caCertSerial: e.target.value } : p))}
                        placeholder="VNPT-CA-..."
                        className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Khối 2B: Hồ sơ học sinh */}
              {isEditingStudent && (
                <div className="pt-4 border-t border-slate-200">
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-3">
                    2. Hồ sơ Học sinh gốc (SIS SSoT)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mã định danh Bộ GDĐT *</label>
                      <input
                        required
                        value={draft.moetStudentCode}
                        onChange={(e) => setDraft((p) => (p ? { ...p, moetStudentCode: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Lớp học</label>
                      <select
                        value={draft.classId}
                        onChange={(e) => setDraft((p) => (p ? { ...p, classId: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      >
                        {classes.map((c) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name} (Khối {c.grade_level})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày sinh</label>
                      <input
                        type="date"
                        value={draft.dateOfBirth}
                        onChange={(e) => setDraft((p) => (p ? { ...p, dateOfBirth: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Giới tính</label>
                      <select
                        value={draft.gender}
                        onChange={(e) => setDraft((p) => (p ? { ...p, gender: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Nam">Nam</option>
                        <option value="Nữ">Nữ</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Miễn giảm chính sách (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={draft.policyExemptionPct}
                        onChange={(e) => setDraft((p) => (p ? { ...p, policyExemptionPct: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm font-mono border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tình trạng theo học</label>
                      <select
                        value={draft.studentLifecycleStatus}
                        onChange={(e) => setDraft((p) => (p ? { ...p, studentLifecycleStatus: e.target.value } : p))}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      >
                        <option value="ACTIVE">Đang theo học (ACTIVE)</option>
                        <option value="RESERVED">Bảo lưu (RESERVED)</option>
                        <option value="TRANSFERRED_OUT">Chuyển trường (TRANSFERRED_OUT)</option>
                        <option value="GRADUATED">Đã tốt nghiệp (GRADUATED)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Địa chỉ thường trú gia đình
                      </label>
                      <input
                        value={draft.familyAddress}
                        onChange={(e) => setDraft((p) => (p ? { ...p, familyAddress: e.target.value } : p))}
                        placeholder="Nhập địa chỉ thường trú gia đình..."
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-3 rounded-xl bg-[#F0F9FF] border border-[#7DD3FC] space-y-2.5">
                      <div className="text-xs font-bold text-[#0369A1]">Thông tin Bố của Học sinh</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Bố</label>
                          <input
                            value={draft.fatherFullName}
                            onChange={(e) => setDraft((p) => (p ? { ...p, fatherFullName: e.target.value } : p))}
                            placeholder="VD: Ông Đặng Hồng Sơn"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">SĐT Bố</label>
                          <input
                            value={draft.fatherPhone}
                            onChange={(e) => setDraft((p) => (p ? { ...p, fatherPhone: e.target.value } : p))}
                            placeholder="0912 345 678"
                            className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Bố</label>
                          <input
                            value={draft.fatherOccupation}
                            onChange={(e) => setDraft((p) => (p ? { ...p, fatherOccupation: e.target.value } : p))}
                            placeholder="VD: Kinh doanh thương mại"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Email Bố</label>
                          <input
                            type="email"
                            value={draft.fatherEmail}
                            onChange={(e) => setDraft((p) => (p ? { ...p, fatherEmail: e.target.value } : p))}
                            placeholder="bo.phuhuynh@gmail.com"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#ECFDF5]/80 border border-[#6EE7B7] space-y-2.5">
                      <div className="text-xs font-bold text-[#065F46]">Thông tin Mẹ của Học sinh</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Mẹ</label>
                          <input
                            value={draft.motherFullName}
                            onChange={(e) => setDraft((p) => (p ? { ...p, motherFullName: e.target.value } : p))}
                            placeholder="VD: Bà Hoàng Minh Nguyệt"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">SĐT Mẹ</label>
                          <input
                            value={draft.motherPhone}
                            onChange={(e) => setDraft((p) => (p ? { ...p, motherPhone: e.target.value } : p))}
                            placeholder="0985 123 456"
                            className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Mẹ</label>
                          <input
                            value={draft.motherOccupation}
                            onChange={(e) => setDraft((p) => (p ? { ...p, motherOccupation: e.target.value } : p))}
                            placeholder="VD: Chuyên viên Ngân hàng"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Email Mẹ</label>
                          <input
                            type="email"
                            value={draft.motherEmail}
                            onChange={(e) => setDraft((p) => (p ? { ...p, motherEmail: e.target.value } : p))}
                            placeholder="me.phuhuynh@gmail.com"
                            className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {editingPerson.record_type === "STUDENT_ONLY" && (
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <div className="text-xs font-bold text-slate-700 mb-2.5">
                        Thông tin Phụ huynh / Người giám hộ liên hệ
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Họ và tên phụ huynh</label>
                          <input
                            value={draft.guardianName}
                            onChange={(e) => setDraft((p) => (p ? { ...p, guardianName: e.target.value } : p))}
                            placeholder="VD: Ông Nguyễn Văn A"
                            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Mối quan hệ</label>
                          <select
                            value={draft.guardianRelationship}
                            onChange={(e) => setDraft((p) => (p ? { ...p, guardianRelationship: e.target.value } : p))}
                            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Bố đẻ">Bố đẻ</option>
                            <option value="Mẹ đẻ">Mẹ đẻ</option>
                            <option value="Ông / Bà">Ông / Bà</option>
                            <option value="Anh / Chị">Anh / Chị</option>
                            <option value="Người giám hộ">Người giám hộ</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">SĐT phụ huynh</label>
                          <input
                            value={draft.guardianPhone}
                            onChange={(e) => setDraft((p) => (p ? { ...p, guardianPhone: e.target.value } : p))}
                            placeholder="0912 345 678"
                            className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Email phụ huynh</label>
                          <input
                            type="email"
                            value={draft.guardianEmail}
                            onChange={(e) => setDraft((p) => (p ? { ...p, guardianEmail: e.target.value } : p))}
                            placeholder="phuhuynh@gmail.com"
                            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Khối 2C: Liên kết con em đối với Phụ huynh */}
              {isEditingParent && (
                <div className="pt-4 border-t border-slate-200">
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                    2. Liên kết giám hộ học sinh
                  </div>
                  {editingPerson.linked_children.length === 0 ? (
                    <div className="text-xs text-slate-500">Tài khoản phụ huynh này chưa liên kết với học sinh nào.</div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {editingPerson.linked_children.map((ch) => (
                          <span
                            key={ch.link_id}
                            className="px-3 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs font-semibold text-[#92400E]"
                          >
                            HS: {ch.student_name} {ch.class_name ? `(Lớp ${ch.class_name})` : ""} — {ch.relationship}
                          </span>
                        ))}
                      </div>
                      <div className="max-w-xs">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Cập nhật mối quan hệ giám hộ
                        </label>
                        <select
                          value={draft.guardianRelationship}
                          onChange={(e) => setDraft((p) => (p ? { ...p, guardianRelationship: e.target.value } : p))}
                          className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Bố đẻ">Bố đẻ</option>
                          <option value="Mẹ đẻ">Mẹ đẻ</option>
                          <option value="Ông / Bà">Ông / Bà</option>
                          <option value="Anh / Chị">Anh / Chị</option>
                          <option value="Người giám hộ">Người giám hộ</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Khối 3: Lý do chỉnh sửa (Lưu vào WORM Audit) */}
              <div className="pt-4 border-t border-slate-200">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú / Lý do cập nhật hồ sơ (lưu vết kiểm toán WORM M7.3)
                </label>
                <input
                  value={draft.reason}
                  onChange={(e) => setDraft((p) => (p ? { ...p, reason: e.target.value } : p))}
                  placeholder="VD: Điều chỉnh lại họ tên, số điện thoại liên hệ hoặc phân công công tác theo quyết định mới..."
                  className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? "Đang lưu thay đổi..." : "Lưu thay đổi hồ sơ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
