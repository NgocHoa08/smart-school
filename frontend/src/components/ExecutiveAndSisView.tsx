import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Briefcase,
  Check,
  Eye,
  FilePlus2,
  FileSignature,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Stamp,
  Trash2,
  TrendingUp,
  Unlock,
  UserPlus,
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
  SectionCard,
  SegmentedTabs,
  StatusBadge,
} from "./ui/SharedUi";
import { ClassTimetableView } from "./ClassTimetableView";
import { ClassManagementPanel } from "./ClassManagementPanel";
import { GmailFeedbackPortalPanel } from "./GmailFeedbackView";
import { StudentLifecycleModal, type LifecycleTabMode } from "./StudentLifecycleModal";
import { StudentMovementsPanel } from "./StudentMovementsPanel";

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
};

const TEACHING_ROLES = new Set(["HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"]);
const LEADERSHIP_ROLES = new Set(["PRINCIPAL", "VICE_PRINCIPAL"]);

function formatRatingVi(rating?: string | null): string {
  if (!rating) return "—";
  const map: Record<string, string> = {
    TOT: "Tốt",
    GOOD: "Tốt",
    EXCELLENT: "Xuất sắc",
    KHA: "Khá",
    FAIR: "Khá",
    DAT: "Đạt",
    PASS: "Đạt",
    CHUA_DAT: "Chưa đạt",
  };
  return map[rating.toUpperCase()] || rating;
}

export function SchoolTeachersDirectorySection({
  sisData,
  canManageStaff,
  onRefresh,
  notify,
}: {
  sisData: any;
  canManageStaff: boolean;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const currentUserId = profile?.sub || "";

  const [search, setSearch] = useState("");
  const [roleGroupFilter, setRoleGroupFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [showAddForm, setShowAddForm] = useState(false);

  const [optimisticStaff, setOptimisticStaff] = useState<any[]>([]);
  const [optimisticStaffEdits, setOptimisticStaffEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedStaffIds, setOptimisticDeletedStaffIds] = useState<Record<string, boolean>>({});
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);
  const [editStaffDraft, setEditStaffDraft] = useState({
    fullName: "",
    email: "",
    moetStaffCode: "",
    primaryRole: "SUBJECT_TEACHER",
    departmentName: "",
    qualification: "",
    digitalAiCertStatus: "COMPLETED_QD3439",
  });

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCode, setNewCode] = useState(`GV-${Math.floor(108 + Math.random() * 880)}`);
  const [newRole, setNewRole] = useState<"SUBJECT_TEACHER" | "HOMEROOM_TEACHER" | "HEAD_OF_DEPT">("SUBJECT_TEACHER");
  const [newDept, setNewDept] = useState("Tổ Toán - Tin & AI");
  const [newQualification, setNewQualification] = useState("Thạc sĩ Sư phạm");
  const [newAssignClassId, setNewAssignClassId] = useState("");
  const [newAssignSubject, setNewAssignSubject] = useState("TOAN");

  const homeroomByTeacher = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of sisData?.classes || []) {
      if (!c.homeroom_teacher_id) continue;
      const list = map.get(c.homeroom_teacher_id) || [];
      list.push(`Lớp ${c.class_name}${c.student_count !== undefined ? ` (${c.student_count} HS)` : ""}`);
      map.set(c.homeroom_teacher_id, list);
    }
    return map;
  }, [sisData?.classes]);

  const teachingByTeacher = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ta of sisData?.teachingAssignments || []) {
      if (!ta.teacher_id) continue;
      const label = `${SUBJECT_NAMES[ta.subject_code] || ta.subject_code} · Lớp ${ta.class_name}`;
      const list = map.get(ta.teacher_id) || [];
      if (!list.includes(label)) list.push(label);
      map.set(ta.teacher_id, list);
    }
    return map;
  }, [sisData?.teachingAssignments]);

  const weeklyPeriodsByTeacher = useMemo(() => {
    const map = new Map<string, number>();
    for (const ts of sisData?.timetable || []) {
      if (!ts.teacher_id) continue;
      map.set(ts.teacher_id, (map.get(ts.teacher_id) || 0) + 1);
    }
    return map;
  }, [sisData?.timetable]);

  const allStaff = useMemo(() => {
    const base = sisData?.staff || [];
    const existingEmails = new Set(base.map((s: any) => String(s.email || "").toLowerCase()));
    const pending = optimisticStaff.filter((s) => !existingEmails.has(String(s.email || "").toLowerCase()));
    return [...pending, ...base]
      .filter((s: any) => !optimisticDeletedStaffIds[s.user_id])
      .map((s: any) => (optimisticStaffEdits[s.user_id] ? { ...s, ...optimisticStaffEdits[s.user_id] } : s));
  }, [sisData?.staff, optimisticStaff, optimisticDeletedStaffIds, optimisticStaffEdits]);

  const departmentOptions = useMemo(() => {
    const depts = Array.from(
      new Set<string>(
        allStaff
          .map((s: any) => String(s.department_name || "").trim())
          .filter((d: string) => d.length > 0)
      )
    );
    return [
      { value: "ALL", label: "Tất cả tổ / bộ phận" },
      ...depts.map((d) => ({ value: d, label: d })),
    ];
  }, [allStaff]);

  const filteredStaff = useMemo(() => {
    return allStaff.filter((st: any) => {
      const r = st.primary_role || "";
      const homeroomClasses = homeroomByTeacher.get(st.user_id) || [];
      const taughtItems = teachingByTeacher.get(st.user_id) || [];

      if (roleGroupFilter === "LEADERSHIP" && !LEADERSHIP_ROLES.has(r)) return false;
      if (roleGroupFilter === "TEACHING" && !TEACHING_ROLES.has(r)) return false;
      if (roleGroupFilter === "HOMEROOM" && r !== "HOMEROOM_TEACHER" && homeroomClasses.length === 0) return false;
      if (roleGroupFilter === "SUPPORT" && (LEADERSHIP_ROLES.has(r) || TEACHING_ROLES.has(r))) return false;
      if (deptFilter !== "ALL" && st.department_name !== deptFilter) return false;

      return matchesVietnameseSearch(
        [
          st.full_name,
          st.moet_staff_code,
          st.email,
          st.phone_masked,
          formatRoleName(r),
          st.department_name,
          st.qualification,
          ...homeroomClasses,
          ...taughtItems,
        ],
        search
      );
    });
  }, [allStaff, roleGroupFilter, deptFilter, search, homeroomByTeacher, teachingByTeacher]);

  const teachingStaffCount = allStaff.filter((s: any) => TEACHING_ROLES.has(s.primary_role)).length;
  const homeroomCount = allStaff.filter(
    (s: any) => s.primary_role === "HOMEROOM_TEACHER" || (homeroomByTeacher.get(s.user_id)?.length || 0) > 0
  ).length;
  const aiCertifiedCount = allStaff.filter((s: any) => s.digital_ai_cert_status === "COMPLETED_QD3439").length;

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) {
      notify("Vui lòng nhập đầy đủ Họ tên và Email công vụ của giáo viên.", true);
      return;
    }

    const tempId = `temp-staff-${Date.now()}`;
    const tempRow = {
      user_id: tempId,
      full_name: trimmedName,
      email: trimmedEmail,
      phone_masked: "090***888",
      primary_role: newRole,
      moet_staff_code: newCode.trim() || "GV-NEW",
      department_name: newDept.trim() || "Tổ Chuyên môn",
      qualification: newQualification.trim() || "Cử nhân Sư phạm",
      digital_ai_cert_status: "COMPLETED_QD3439",
    };

    setOptimisticStaff((prev) => [tempRow, ...prev]);
    setShowAddForm(false);
    setNewName("");
    setNewEmail("");
    setNewCode(`GV-${Math.floor(108 + Math.random() * 880)}`);
    notify(`Đã tiếp nhận hồ sơ giáo viên "${trimmedName}" vào danh sách nhân sự nhà trường.`);

    try {
      await api.request("/sis/staff", {
        method: "POST",
        body: JSON.stringify({
          fullName: trimmedName,
          email: trimmedEmail,
          moetStaffCode: tempRow.moet_staff_code,
          primaryRole: newRole,
          departmentName: tempRow.department_name,
          qualification: tempRow.qualification,
          assignClassId: newAssignClassId || undefined,
          assignSubjectCode: newAssignClassId ? newAssignSubject : undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticStaff((prev) => prev.filter((x) => x.user_id !== tempId));
      });
    } catch (err: any) {
      setOptimisticStaff((prev) => prev.filter((x) => x.user_id !== tempId));
      notify(err.message, true);
    }
  };

  const startEditStaff = (st: any) => {
    setShowAddForm(false);
    setConfirmDeleteStaffId(null);
    setEditingStaffId(st.user_id);
    setEditStaffDraft({
      fullName: st.full_name || "",
      email: st.email || "",
      moetStaffCode: st.moet_staff_code || "",
      primaryRole: st.primary_role || "SUBJECT_TEACHER",
      departmentName: st.department_name || "",
      qualification: st.qualification || "",
      digitalAiCertStatus: st.digital_ai_cert_status || "COMPLETED_QD3439",
    });
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffId) return;
    const targetId = editingStaffId;
    const patch = {
      full_name: editStaffDraft.fullName.trim(),
      email: editStaffDraft.email.trim().toLowerCase(),
      moet_staff_code: editStaffDraft.moetStaffCode.trim(),
      primary_role: editStaffDraft.primaryRole,
      department_name: editStaffDraft.departmentName.trim(),
      qualification: editStaffDraft.qualification.trim(),
      digital_ai_cert_status: editStaffDraft.digitalAiCertStatus,
    };
    if (!patch.full_name) {
      notify("Họ và tên giáo viên không được để trống.", true);
      return;
    }

    setOptimisticStaffEdits((prev) => ({ ...prev, [targetId]: patch }));
    setEditingStaffId(null);
    notify(`Đã cập nhật hồ sơ của "${patch.full_name}".`);

    try {
      await api.request(`/sis/staff/${targetId}`, {
        method: "PUT",
        body: JSON.stringify({
          fullName: patch.full_name,
          email: patch.email,
          moetStaffCode: patch.moet_staff_code,
          primaryRole: patch.primary_role,
          departmentName: patch.department_name,
          qualification: patch.qualification,
          digitalAiCertStatus: patch.digital_ai_cert_status,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticStaffEdits((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticStaffEdits((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleDeleteStaff = async (st: any) => {
    const targetId = st.user_id;
    setConfirmDeleteStaffId(null);
    setOptimisticDeletedStaffIds((prev) => ({ ...prev, [targetId]: true }));
    notify(`Đã xóa hồ sơ "${st.full_name}" khỏi danh sách nhân sự đang công tác.`);

    try {
      await api.request(`/sis/staff/${targetId}`, { method: "DELETE" });
      void onRefresh().finally(() => {
        setOptimisticDeletedStaffIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticDeletedStaffIds((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#E0F2FE] border border-[#38BDF8] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#075985]">Tổng cán bộ & giáo viên</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#0369A1]">{allStaff.length}</span>
            <span className="text-xs font-bold text-[#0C4A6E]">nhân sự đang công tác</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#075985]">Đồng bộ định danh công vụ & phân quyền RBAC</div>
        </div>

        <div className="bg-[#EEF2FF] border border-[#818CF8] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#3730A3]">Giáo viên trực tiếp giảng dạy</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#312E81]">{teachingStaffCount}</span>
            <span className="text-xs font-bold text-[#3730A3]">giáo viên & tổ trưởng CM</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#3730A3]">
            {(sisData?.teachingAssignments || []).length} phân công lớp - môn học kỳ này
          </div>
        </div>

        <div className="bg-[#D1FAE5] border border-[#34D399] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#065F46]">Giáo viên chủ nhiệm lớp</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#064E3B]">{homeroomCount}</span>
            <span className="text-xs font-bold text-[#065F46]">/ {(sisData?.classes || []).length} lớp học</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#065F46]">Phụ trách ký xác nhận Học bạ số Bước 2</div>
        </div>

        <div className="bg-[#F3E8FF] border border-[#A78BFA] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#5B21B6]">Chuẩn năng lực số & AI</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#4C1D95]">
              {allStaff.length > 0 ? Math.round((aiCertifiedCount / allStaff.length) * 100) : 0}%
            </span>
            <span className="text-xs font-bold text-[#5B21B6]">({aiCertifiedCount}/{allStaff.length} đạt chuẩn)</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#5B21B6]">Theo khung năng lực QĐ 3439/BGDĐT</div>
        </div>
      </div>

      <SectionCard
        title="Danh bạ Giáo viên & Cán bộ nhân viên toàn trường"
        subtitle="Theo dõi trình độ chuyên môn, tổ bộ môn, lớp chủ nhiệm, môn giảng dạy và chứng thư ký số học bạ"
        moduleTag="M3.1 · HR"
        noPadding
        headerRight={
          canManageStaff ? (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {showAddForm ? "Đóng biểu mẫu" : "Thêm giáo viên mới"}
            </button>
          ) : undefined
        }
      >
        {canManageStaff && showAddForm && (
          <form
            onSubmit={handleAddTeacher}
            className="p-4 bg-[#F8FBFF] border-b border-[#BAE6FD] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên giáo viên *</label>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="VD: ThS. Lê Thanh Tùng"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email công vụ *</label>
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="tung.lt@chuvanan.edu.vn"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mã cán bộ / GV</label>
              <input
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chức danh</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as any)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="SUBJECT_TEACHER">Giáo viên bộ môn</option>
                <option value="HOMEROOM_TEACHER">Giáo viên chủ nhiệm</option>
                <option value="HEAD_OF_DEPT">Tổ trưởng chuyên môn</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tổ chuyên môn</label>
              <input
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="Tổ Toán - Tin & AI"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Trình độ đào tạo</label>
              <input
                value={newQualification}
                onChange={(e) => setNewQualification(e.target.value)}
                placeholder="Thạc sĩ Sư phạm"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phân công dạy lớp (tuỳ chọn)</label>
              <div className="flex gap-1.5">
                <select
                  value={newAssignClassId}
                  onChange={(e) => setNewAssignClassId(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Chưa gán lớp</option>
                  {(sisData?.classes || []).map((c: any) => (
                    <option key={c.class_id} value={c.class_id}>
                      Lớp {c.class_name}
                    </option>
                  ))}
                </select>
                {newAssignClassId && (
                  <select
                    value={newAssignSubject}
                    onChange={(e) => setNewAssignSubject(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(SUBJECT_NAMES).map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="flex items-end gap-2">
              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-[#E6F3FE] border border-[#93C5FD]">
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu hồ sơ giáo viên
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          </form>
        )}

        {canManageStaff && editingStaffId && (
          <form
            onSubmit={handleSaveStaffEdit}
            className="p-4 bg-[#F0F9FF] border-b border-[#7DD3FC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0284C7]">
                Chỉnh sửa thông tin Giáo viên / Cán bộ
              </span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên *</label>
              <input
                required
                value={editStaffDraft.fullName}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email công vụ *</label>
              <input
                required
                type="email"
                value={editStaffDraft.email}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mã CB/GV</label>
              <input
                value={editStaffDraft.moetStaffCode}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, moetStaffCode: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chức danh</label>
              <select
                value={editStaffDraft.primaryRole}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, primaryRole: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PRINCIPAL">Hiệu trưởng</option>
                <option value="VICE_PRINCIPAL">Phó Hiệu trưởng</option>
                <option value="HEAD_OF_DEPT">Tổ trưởng chuyên môn</option>
                <option value="HOMEROOM_TEACHER">Giáo viên chủ nhiệm</option>
                <option value="SUBJECT_TEACHER">Giáo viên bộ môn</option>
                <option value="REGISTRAR">Giáo vụ</option>
                <option value="ACCOUNTANT">Kế toán</option>
                <option value="CLERK_SEAL">Văn thư giữ dấu số</option>
                <option value="SCHOOL_NURSE">Y tế học đường</option>
                <option value="SCHOOL_ADMIN">Quản trị CNTT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tổ / Bộ phận</label>
              <input
                value={editStaffDraft.departmentName}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, departmentName: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Trình độ chuyên môn</label>
              <input
                value={editStaffDraft.qualification}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, qualification: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Chứng nhận AI QĐ 3439</label>
              <select
                value={editStaffDraft.digitalAiCertStatus}
                onChange={(e) => setEditStaffDraft((p) => ({ ...p, digitalAiCertStatus: e.target.value }))}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="COMPLETED_QD3439">Đạt chuẩn AI QĐ 3439</option>
                <option value="IN_TRAINING_QD3439">Đang bồi dưỡng AI</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-[#E6F3FE] border border-[#93C5FD]">
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu cập nhật
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStaffId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="p-4 border-b border-slate-100">
          <FilterBar
            className=""
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Tìm tên giáo viên, mã CB, email, tổ bộ môn, lớp dạy..."
            selects={[
              {
                id: "staff-role-group",
                ariaLabel: "Lọc theo nhóm chức danh",
                value: roleGroupFilter,
                onChange: setRoleGroupFilter,
                options: [
                  { value: "ALL", label: "Tất cả chức danh" },
                  { value: "TEACHING", label: "Giáo viên & Tổ trưởng CM" },
                  { value: "HOMEROOM", label: "Giáo viên chủ nhiệm" },
                  { value: "LEADERSHIP", label: "Ban Giám hiệu" },
                  { value: "SUPPORT", label: "Giáo vụ · Văn thư · Y tế · CNTT" },
                ],
              },
              {
                id: "staff-dept",
                ariaLabel: "Lọc theo tổ chuyên môn",
                value: deptFilter,
                onChange: setDeptFilter,
                options: departmentOptions,
              },
            ]}
            resultCount={filteredStaff.length}
            totalCount={allStaff.length}
            onReset={() => {
              setSearch("");
              setRoleGroupFilter("ALL");
              setDeptFilter("ALL");
            }}
          />
        </div>

        {!sisData ? (
          <div className="p-6 text-sm text-slate-500">Đang tải danh sách giáo viên và cán bộ nhà trường...</div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            Không tìm thấy giáo viên hoặc cán bộ nào khớp với điều kiện lọc hiện tại.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Mã CB/GV</th>
                  <th className="py-3 px-4">Họ và tên · Liên hệ</th>
                  <th className="py-3 px-4">Chức danh & Tổ bộ môn</th>
                  <th className="py-3 px-4">Chủ nhiệm & Môn/Lớp giảng dạy</th>
                  <th className="py-3 px-4 text-right">Chuẩn AI & Chữ ký số</th>
                  {canManageStaff && (
                    <th className="py-3 px-4 text-right bg-[#EEF7FF] text-[#0369A1] font-bold border-l border-[#DBEAFE]">
                      Vùng thao tác
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredStaff.map((st: any) => {
                  const homeroomList = homeroomByTeacher.get(st.user_id) || [];
                  const taughtList = teachingByTeacher.get(st.user_id) || [];
                  const periods = weeklyPeriodsByTeacher.get(st.user_id) || 0;
                  const isLeader = LEADERSHIP_ROLES.has(st.primary_role);
                  const isTeacher = TEACHING_ROLES.has(st.primary_role);
                  const isSelf = st.user_id === currentUserId;
                  const isConfirmingDel = confirmDeleteStaffId === st.user_id;

                  return (
                    <tr key={st.user_id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-slate-900 border border-slate-300 font-mono font-bold text-xs">
                          {st.moet_staff_code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-950">{st.full_name}</div>
                        <div className="text-xs text-[#0C4A6E] font-semibold font-mono mt-0.5">
                          {st.email}
                          {st.phone_masked ? ` · ${st.phone_masked}` : ""}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold border shadow-2xs ${getRoleBadgeClasses(
                            st.primary_role
                          )}`}
                        >
                          {formatRoleName(st.primary_role)}
                        </span>
                        <div className="text-xs text-[#312E81] font-bold mt-1">{st.department_name}</div>
                        <div className="text-xs text-slate-700 font-medium">{st.qualification}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {homeroomList.length === 0 && taughtList.length === 0 ? (
                          <span className="text-xs text-slate-500">
                            {isLeader
                              ? "Điều hành chung & ký duyệt Học bạ số"
                              : "Nghiệp vụ hành chính · vận hành trường"}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {homeroomList.map((hr) => (
                              <span
                                key={hr}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]"
                              >
                                GVCN {hr}
                              </span>
                            ))}
                            {taughtList.map((item) => (
                              <span
                                key={item}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD]"
                              >
                                {item}
                              </span>
                            ))}
                            {periods > 0 && (
                              <span className="text-xs text-slate-500 self-center ml-0.5">
                                ({periods} tiết TKB mẫu)
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div>
                          <StatusBadge
                            code={st.digital_ai_cert_status === "COMPLETED_QD3439" ? "APPROVED" : "PENDING"}
                            customLabel={
                              st.digital_ai_cert_status === "COMPLETED_QD3439"
                                ? "Đạt chuẩn AI QĐ 3439"
                                : "Đang bồi dưỡng AI"
                            }
                          />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-1">
                          {st.ca_cert_serial ? `CTS: ${st.ca_cert_serial}` : "Đã kích hoạt VNeID / SSO"}
                        </div>
                      </td>
                      {canManageStaff && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap bg-[#F8FBFF]/60 border-l border-slate-100">
                          {isConfirmingDel ? (
                            <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5]">
                              <button
                                type="button"
                                onClick={() => handleDeleteStaff(st)}
                                className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                              >
                                Xác nhận xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStaffId(null)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                              <button
                                type="button"
                                onClick={() => startEditStaff(st)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Sửa
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStaffId(st.user_id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Xóa
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

export function SchoolStudentsDirectorySection({
  sisData,
  gradebookData,
  canEnrollStudent,
  onRefresh,
  notify,
}: {
  sisData: any;
  gradebookData?: any;
  canEnrollStudent: boolean;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterFilterClassId, setRosterFilterClassId] = useState("ALL");
  const [rosterFilterGender, setRosterFilterGender] = useState("ALL");
  const [rosterFilterExemption, setRosterFilterExemption] = useState("ALL");
  const [rosterFilterGuardian, setRosterFilterGuardian] = useState("ALL");
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [directoryView, setDirectoryView] = useState<"ACTIVE" | "MOVEMENTS">("ACTIVE");
  const [lifecycleModal, setLifecycleModal] = useState<{
    open: boolean;
    initialTab: LifecycleTabMode;
    students: any[];
    sourceClass?: any | null;
  }>({ open: false, initialTab: "TRANSFER", students: [], sourceClass: null });
  const terminalGradeLevel = Number(sisData?.terminalGradeLevel || 12);
  const inactiveStudentsCount = (sisData?.inactiveStudents || []).length;
  const studentMovementsCount = (sisData?.studentMovements || []).length;

  const [optimisticStudents, setOptimisticStudents] = useState<any[]>([]);
  const [optimisticStudentEdits, setOptimisticStudentEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedStudentIds, setOptimisticDeletedStudentIds] = useState<Record<string, boolean>>({});
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [editStuDraft, setEditStuDraft] = useState({
    moetStudentCode: "",
    fullName: "",
    classId: "",
    gender: "Nữ",
    dateOfBirth: "2011-06-18",
    policyExemptionPct: "0",
    familyAddress: "",
    fatherFullName: "",
    fatherPhone: "",
    fatherEmail: "",
    fatherOccupation: "",
    motherFullName: "",
    motherPhone: "",
    motherEmail: "",
    motherOccupation: "",
    guardianName: "",
    guardianRelationship: "Bố đẻ",
    guardianPhone: "",
    guardianEmail: "",
  });

  const [newStuName, setNewStuName] = useState("");
  const [newStuCode, setNewStuCode] = useState(`MOET-HS-${Math.floor(261025 + Math.random() * 870)}`);
  const [newStuGender, setNewStuGender] = useState<"Nam" | "Nữ">("Nữ");
  const [newStuDob, setNewStuDob] = useState("2011-06-18");
  const [newStuClassId, setNewStuClassId] = useState("");
  const [newStuExemptPct, setNewStuExemptPct] = useState("0");
  const [newFamilyAddress, setNewFamilyAddress] = useState("");
  const [newFatherName, setNewFatherName] = useState("");
  const [newFatherPhone, setNewFatherPhone] = useState("");
  const [newFatherOccupation, setNewFatherOccupation] = useState("");
  const [newFatherEmail, setNewFatherEmail] = useState("");
  const [newMotherName, setNewMotherName] = useState("");
  const [newMotherPhone, setNewMotherPhone] = useState("");
  const [newMotherOccupation, setNewMotherOccupation] = useState("");
  const [newMotherEmail, setNewMotherEmail] = useState("");
  const [newGuardianName, setNewGuardianName] = useState("");
  const [newGuardianRel, setNewGuardianRel] = useState("Bố đẻ");
  const [newGuardianPhone, setNewGuardianPhone] = useState("");
  const [newGuardianEmail, setNewGuardianEmail] = useState("");

  useEffect(() => {
    if (!viewingStudentId) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setViewingStudentId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewingStudentId]);

  useEffect(() => {
    if (!newStuClassId && sisData?.classes?.[0]?.class_id) {
      setNewStuClassId(sisData.classes[0].class_id);
    }
  }, [sisData?.classes, newStuClassId]);

  const classMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const c of sisData?.classes || []) {
      map.set(c.class_id, c);
    }
    return map;
  }, [sisData?.classes]);

  const avgScoreByStudent = useMemo(() => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const g of gradebookData?.entries || []) {
      if (g.semester_avg === null || g.semester_avg === undefined) continue;
      const val = Number(g.semester_avg);
      if (Number.isNaN(val)) continue;
      const cur = sums.get(g.student_id) || { total: 0, count: 0 };
      cur.total += val;
      cur.count += 1;
      sums.set(g.student_id, cur);
    }
    const result = new Map<string, string>();
    for (const [sid, { total, count }] of sums.entries()) {
      if (count > 0) result.set(sid, (total / count).toFixed(2));
    }
    return result;
  }, [gradebookData?.entries]);

  const allStudents = useMemo(() => {
    const base = sisData?.students || [];
    const existingCodes = new Set(base.map((s: any) => s.moet_student_code));
    const pending = optimisticStudents.filter((s) => !existingCodes.has(s.moet_student_code));
    return [...pending, ...base]
      .filter((s: any) => !optimisticDeletedStudentIds[s.student_id])
      .map((s: any) => (optimisticStudentEdits[s.student_id] ? { ...s, ...optimisticStudentEdits[s.student_id] } : s));
  }, [sisData?.students, optimisticStudents, optimisticDeletedStudentIds, optimisticStudentEdits]);

  const filteredStudents = useMemo(() => {
    return allStudents.filter((st: any) => {
      const hasParents = Boolean(st.father_full_name || st.mother_full_name || st.guardian_name);
      if (rosterFilterClassId !== "ALL" && st.current_class_id !== rosterFilterClassId) return false;
      if (rosterFilterGender !== "ALL" && st.gender !== rosterFilterGender) return false;
      if (rosterFilterExemption === "EXEMPT" && Number(st.policy_exemption_pct || 0) <= 0) return false;
      if (rosterFilterExemption === "NONE" && Number(st.policy_exemption_pct || 0) > 0) return false;
      if (rosterFilterGuardian === "LINKED" && !hasParents) return false;
      if (rosterFilterGuardian === "UNLINKED" && hasParents) return false;
      const cls = classMap.get(st.current_class_id);
      return matchesVietnameseSearch(
        [
          st.full_name,
          st.moet_student_code,
          st.class_name,
          cls?.homeroom_teacher_name,
          st.date_of_birth,
          st.family_address,
          st.father_full_name,
          st.father_phone,
          st.father_email,
          st.father_occupation,
          st.mother_full_name,
          st.mother_phone,
          st.mother_email,
          st.mother_occupation,
          st.guardian_name,
          st.guardian_relationship,
          st.guardian_phone,
          st.guardian_email,
        ],
        rosterSearch
      );
    });
  }, [
    allStudents,
    rosterFilterClassId,
    rosterFilterGender,
    rosterFilterExemption,
    rosterFilterGuardian,
    rosterSearch,
    classMap,
  ]);

  const viewingStudent = useMemo(
    () => (viewingStudentId ? allStudents.find((s: any) => s.student_id === viewingStudentId) || null : null),
    [allStudents, viewingStudentId]
  );

  const guardianLinkedCount = allStudents.filter((s: any) =>
    Boolean(s.father_full_name || s.mother_full_name || s.guardian_name)
  ).length;
  const policyExemptCount = allStudents.filter((s: any) => Number(s.policy_exemption_pct || 0) > 0).length;

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStuName.trim()) {
      notify("Vui lòng nhập họ và tên học sinh trước khi tiếp nhận.", true);
      return;
    }
    const fName = newFatherName.trim();
    const mName = newMotherName.trim();
    const rawGName = newGuardianName.trim();
    if (!fName && !mName && !rawGName) {
      notify("Vui lòng nhập thông tin Bố, Mẹ hoặc Người giám hộ của học sinh.", true);
      return;
    }
    const targetClassId = newStuClassId || sisData?.classes?.[0]?.class_id;
    if (!targetClassId) {
      notify("Chưa tìm thấy lớp học mặc định của đơn vị.", true);
      return;
    }
    const submittedName = newStuName.trim();
    const submittedCode = newStuCode.trim();
    const submittedExempt = Math.max(0, Math.min(100, Number(newStuExemptPct) || 0));
    const submittedAddress = newFamilyAddress.trim();

    const submittedGRel = rawGName ? newGuardianRel : fName ? "Bố đẻ" : "Mẹ đẻ";
    const submittedGName = rawGName || fName || mName;
    const submittedGPhone =
      newGuardianPhone.trim() || newFatherPhone.trim() || newMotherPhone.trim() || "090***889";
    const submittedGEmail = (
      newGuardianEmail.trim() ||
      newFatherEmail.trim() ||
      newMotherEmail.trim()
    ).toLowerCase();

    const finalFatherName = fName || (/bố|cha/i.test(submittedGRel) ? submittedGName : "");
    const finalFatherPhone = newFatherPhone.trim() || (finalFatherName && !fName ? submittedGPhone : "");
    const finalFatherEmail = newFatherEmail.trim().toLowerCase() || (finalFatherName && !fName ? submittedGEmail : "");
    const finalFatherOcc = newFatherOccupation.trim();

    const finalMotherName = mName || (/mẹ/i.test(submittedGRel) ? submittedGName : "");
    const finalMotherPhone = newMotherPhone.trim() || (finalMotherName && !mName ? submittedGPhone : "");
    const finalMotherEmail = newMotherEmail.trim().toLowerCase() || (finalMotherName && !mName ? submittedGEmail : "");
    const finalMotherOcc = newMotherOccupation.trim();

    const targetClass = classMap.get(targetClassId);
    const tempId = `temp-stu-${Date.now()}`;

    setOptimisticStudents((prev) => [
      {
        student_id: tempId,
        moet_student_code: submittedCode,
        full_name: submittedName,
        date_of_birth: newStuDob || "2011-06-18",
        gender: newStuGender,
        current_class_id: targetClassId,
        class_name: targetClass?.class_name || "10A1",
        policy_exemption_pct: submittedExempt,
        family_address: submittedAddress || null,
        father_full_name: finalFatherName || null,
        father_phone: finalFatherPhone || null,
        father_email: finalFatherEmail || null,
        father_occupation: finalFatherOcc || null,
        mother_full_name: finalMotherName || null,
        mother_phone: finalMotherPhone || null,
        mother_email: finalMotherEmail || null,
        mother_occupation: finalMotherOcc || null,
        guardian_name: submittedGName,
        guardian_relationship: submittedGRel,
        guardian_phone: submittedGPhone,
        guardian_email: submittedGEmail || undefined,
      },
      ...prev,
    ]);
    setShowEnrollForm(false);
    setNewStuName("");
    setNewStuExemptPct("0");
    setNewFamilyAddress("");
    setNewFatherName("");
    setNewFatherPhone("");
    setNewFatherOccupation("");
    setNewFatherEmail("");
    setNewMotherName("");
    setNewMotherPhone("");
    setNewMotherOccupation("");
    setNewMotherEmail("");
    setNewGuardianName("");
    setNewGuardianPhone("");
    setNewGuardianEmail("");
    setNewStuCode(`MOET-HS-${Math.floor(261025 + Math.random() * 870)}`);
    notify(
      `Đã tiếp nhận học sinh "${submittedName}" kèm hồ sơ gia đình (Bố · Mẹ) và đồng bộ khung Sổ điểm học kỳ.`
    );

    try {
      await api.request("/sis/students", {
        method: "POST",
        body: JSON.stringify({
          moetStudentCode: submittedCode,
          fullName: submittedName,
          dateOfBirth: newStuDob || "2011-06-18",
          gender: newStuGender,
          classId: targetClassId,
          policyExemptionPct: submittedExempt,
          citizenId: "001211099881",
          familyAddress: submittedAddress || undefined,
          fatherFullName: finalFatherName || undefined,
          fatherPhone: finalFatherPhone || undefined,
          fatherEmail: finalFatherEmail || undefined,
          fatherOccupation: finalFatherOcc || undefined,
          motherFullName: finalMotherName || undefined,
          motherPhone: finalMotherPhone || undefined,
          motherEmail: finalMotherEmail || undefined,
          motherOccupation: finalMotherOcc || undefined,
          guardianName: submittedGName,
          guardianRelationship: submittedGRel,
          guardianPhone: submittedGPhone,
          guardianEmail: submittedGEmail || undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticStudents((prev) => prev.filter((x) => x.student_id !== tempId));
      });
    } catch (err: any) {
      setOptimisticStudents((prev) => prev.filter((x) => x.student_id !== tempId));
      setNewStuName(submittedName);
      setNewStuCode(submittedCode);
      setNewFamilyAddress(submittedAddress);
      setNewFatherName(fName);
      setNewFatherPhone(finalFatherPhone);
      setNewFatherOccupation(finalFatherOcc);
      setNewFatherEmail(finalFatherEmail);
      setNewMotherName(mName);
      setNewMotherPhone(finalMotherPhone);
      setNewMotherOccupation(finalMotherOcc);
      setNewMotherEmail(finalMotherEmail);
      setNewGuardianName(submittedGName);
      setNewGuardianPhone(submittedGPhone);
      setNewGuardianEmail(submittedGEmail);
      notify(err.message, true);
    }
  };

  const startEditStudent = (st: any) => {
    setShowEnrollForm(false);
    setConfirmDeleteStudentId(null);
    setViewingStudentId(null);
    setEditingStudentId(st.student_id);
    setEditStuDraft({
      moetStudentCode: st.moet_student_code || "",
      fullName: st.full_name || "",
      classId: st.current_class_id || sisData?.classes?.[0]?.class_id || "",
      gender: st.gender || "Nữ",
      dateOfBirth: String(st.date_of_birth || "2011-06-18").slice(0, 10),
      policyExemptionPct: String(st.policy_exemption_pct ?? 0),
      familyAddress: st.family_address || "",
      fatherFullName: st.father_full_name || "",
      fatherPhone: st.father_phone || "",
      fatherEmail: st.father_email || "",
      fatherOccupation: st.father_occupation || "",
      motherFullName: st.mother_full_name || "",
      motherPhone: st.mother_phone || "",
      motherEmail: st.mother_email || "",
      motherOccupation: st.mother_occupation || "",
      guardianName: st.guardian_name ? st.guardian_name.replace(/\s*\(PH.*\)$/i, "") : "",
      guardianRelationship: st.guardian_relationship || "Bố đẻ",
      guardianPhone: st.guardian_phone || "",
      guardianEmail: st.guardian_email || "",
    });
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudentId) return;
    const targetId = editingStudentId;
    const targetCls = classMap.get(editStuDraft.classId);
    const exemptNum = Math.max(0, Math.min(100, Number(editStuDraft.policyExemptionPct) || 0));
    const fName = editStuDraft.fatherFullName.trim();
    const fPhone = editStuDraft.fatherPhone.trim();
    const fEmail = editStuDraft.fatherEmail.trim().toLowerCase();
    const fOcc = editStuDraft.fatherOccupation.trim();
    const mName = editStuDraft.motherFullName.trim();
    const mPhone = editStuDraft.motherPhone.trim();
    const mEmail = editStuDraft.motherEmail.trim().toLowerCase();
    const mOcc = editStuDraft.motherOccupation.trim();
    const famAddr = editStuDraft.familyAddress.trim();

    const gName = editStuDraft.guardianName.trim();
    const gRel = editStuDraft.guardianRelationship || "Phụ huynh";
    const gPhone = editStuDraft.guardianPhone.trim();
    const gEmail = editStuDraft.guardianEmail.trim().toLowerCase();

    const patch: Record<string, any> = {
      moet_student_code: editStuDraft.moetStudentCode.trim(),
      full_name: editStuDraft.fullName.trim(),
      current_class_id: editStuDraft.classId,
      class_name: targetCls?.class_name,
      gender: editStuDraft.gender,
      date_of_birth: editStuDraft.dateOfBirth,
      policy_exemption_pct: exemptNum,
      family_address: famAddr || null,
      father_full_name: fName || null,
      father_phone: fPhone || null,
      father_email: fEmail || null,
      father_occupation: fOcc || null,
      mother_full_name: mName || null,
      mother_phone: mPhone || null,
      mother_email: mEmail || null,
      mother_occupation: mOcc || null,
    };
    if (gName) {
      patch.guardian_name = gName;
      patch.guardian_relationship = gRel;
      patch.guardian_phone = gPhone || "090***889";
      if (gEmail) patch.guardian_email = gEmail;
    }

    if (!patch.full_name) {
      notify("Họ và tên học sinh không được để trống.", true);
      return;
    }

    setOptimisticStudentEdits((prev) => ({ ...prev, [targetId]: patch }));
    setEditingStudentId(null);
    notify(`Đã cập nhật hồ sơ học sinh "${patch.full_name}" cùng thông tin Bố · Mẹ.`);

    try {
      await api.request(`/sis/students/${targetId}`, {
        method: "PUT",
        body: JSON.stringify({
          moetStudentCode: patch.moet_student_code,
          fullName: patch.full_name,
          classId: patch.current_class_id,
          gender: patch.gender,
          dateOfBirth: patch.date_of_birth,
          policyExemptionPct: exemptNum,
          familyAddress: famAddr,
          fatherFullName: fName,
          fatherPhone: fPhone,
          fatherEmail: fEmail,
          fatherOccupation: fOcc,
          motherFullName: mName,
          motherPhone: mPhone,
          motherEmail: mEmail,
          motherOccupation: mOcc,
          guardianName: gName || undefined,
          guardianRelationship: gName ? gRel : undefined,
          guardianPhone: gName ? gPhone : undefined,
          guardianEmail: gName && gEmail ? gEmail : undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticStudentEdits((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticStudentEdits((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleDeleteStudent = async (st: any) => {
    const targetId = st.student_id;
    setConfirmDeleteStudentId(null);
    setOptimisticDeletedStudentIds((prev) => ({ ...prev, [targetId]: true }));
    notify(`Đã xóa hồ sơ học sinh "${st.full_name}" khỏi danh sách đang theo học.`);

    try {
      await api.request(`/sis/students/${targetId}`, { method: "DELETE" });
      void onRefresh().finally(() => {
        setOptimisticDeletedStudentIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticDeletedStudentIds((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#E0F2FE] border border-[#38BDF8] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#075985]">Tổng số học sinh toàn trường</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#0369A1]">{allStudents.length}</span>
            <span className="text-xs font-bold text-[#0C4A6E]">học sinh đang theo học</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#075985]">Hồ sơ gốc SSoT đồng bộ Sổ điểm & LMS</div>
        </div>

        <div className="bg-[#EEF2FF] border border-[#818CF8] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#3730A3]">Quy mô lớp học hoạt động</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#312E81]">{(sisData?.classes || []).length}</span>
            <span className="text-xs font-bold text-[#3730A3]">lớp chính khóa</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#3730A3]">
            {(sisData?.classes || []).map((c: any) => `Lớp ${c.class_name}`).join(" · ") || "Đang cập nhật"}
          </div>
        </div>

        <div className="bg-[#D1FAE5] border border-[#34D399] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#065F46]">Hồ sơ Bố · Mẹ &amp; Phụ huynh</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#064E3B]">{guardianLinkedCount}</span>
            <span className="text-xs font-bold text-[#065F46]">/ {allStudents.length} hồ sơ đã gắn</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#065F46]">Nhận thông báo chuyên cần, học phí & y tế</div>
        </div>

        <div className="bg-[#FEF3C7] border border-[#FBBF24] rounded-xl p-4 shadow-2xs">
          <div className="text-xs font-bold text-[#92400E]">Diện chính sách miễn giảm</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold font-mono text-[#78350F]">{policyExemptCount}</span>
            <span className="text-xs font-bold text-[#92400E]">học sinh hưởng miễn giảm</span>
          </div>
          <div className="mt-2 text-xs font-semibold text-[#92400E]">Tự động khấu trừ khi lập khoản thu VietQR</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs<"ACTIVE" | "MOVEMENTS">
          active={directoryView}
          onChange={setDirectoryView}
          tabs={[
            { id: "ACTIVE", label: `Học sinh đang theo học (${allStudents.length})` },
            {
              id: "MOVEMENTS",
              label: `Biến động, Lên lớp & Tốt nghiệp (${inactiveStudentsCount})`,
              badge: studentMovementsCount > 0 ? studentMovementsCount : undefined,
            },
          ]}
        />
      </div>

      {directoryView === "MOVEMENTS" ? (
        <StudentMovementsPanel sisData={sisData} onRefresh={onRefresh} notify={notify} />
      ) : (
      <SectionCard
        title="Danh sách Học sinh toàn trường"
        subtitle="Bấm vào tên học sinh để xem hồ sơ chi tiết, hoặc bấm Chuyển / Lên lớp để chuyển trường, xét lên lớp & xét tốt nghiệp cuối cấp"
        moduleTag="M3.1 · SIS"
        noPadding
        headerRight={
          canEnrollStudent ? (
            <div className="flex flex-wrap items-center gap-2">
              {rosterFilterClassId !== "ALL" && filteredStudents.length > 0 && (() => {
                const chosenCls = classMap.get(rosterFilterClassId);
                const isTerminalCls = Number(chosenCls?.grade_level || 0) >= terminalGradeLevel;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      setLifecycleModal({
                        open: true,
                        initialTab: isTerminalCls ? "GRADUATE" : "PROMOTE",
                        students: filteredStudents,
                        sourceClass: chosenCls || null,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-white text-xs font-bold cursor-pointer ${
                      isTerminalCls
                        ? "bg-[#059669] hover:bg-[#047857]"
                        : "bg-[#16365C] hover:bg-[#1E4472]"
                    }`}
                  >
                    {isTerminalCls ? <GraduationCap className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                    {isTerminalCls
                      ? `Xét tốt nghiệp Lớp ${chosenCls?.class_name}`
                      : `Xét lên lớp Lớp ${chosenCls?.class_name}`}
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => setShowEnrollForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {showEnrollForm ? "Đóng biểu mẫu" : "Tiếp nhận học sinh mới"}
              </button>
            </div>
          ) : undefined
        }
      >
        {canEnrollStudent && showEnrollForm && (
          <form onSubmit={handleEnroll} className="p-4 bg-[#F8FBFF] border-b border-[#BAE6FD] space-y-4">
            <div>
              <div className="text-xs font-bold text-[#0284C7] mb-2.5">1. Thông tin Học sinh tiếp nhận</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lớp xếp học</label>
                  <select
                    value={newStuClassId}
                    onChange={(e) => setNewStuClassId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-700"
                  >
                    {(sisData?.classes || []).map((c: any) => (
                      <option key={c.class_id} value={c.class_id}>
                        Lớp {c.class_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mã Bộ GDĐT *</label>
                  <input
                    required
                    value={newStuCode}
                    onChange={(e) => setNewStuCode(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    placeholder="Mã Bộ GDĐT"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên học sinh *</label>
                  <input
                    required
                    value={newStuName}
                    onChange={(e) => setNewStuName(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    placeholder="VD: Nguyễn Minh Anh"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Giới tính & Ngày sinh</label>
                  <div className="flex gap-1.5">
                    <select
                      value={newStuGender}
                      onChange={(e) => setNewStuGender(e.target.value as "Nam" | "Nữ")}
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      <option value="Nữ">Nữ</option>
                      <option value="Nam">Nam</option>
                    </select>
                    <input
                      type="date"
                      value={newStuDob}
                      onChange={(e) => setNewStuDob(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Miễn giảm CS (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={newStuExemptPct}
                    onChange={(e) => setNewStuExemptPct(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-6">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Địa chỉ thường trú gia đình</label>
                  <input
                    value={newFamilyAddress}
                    onChange={(e) => setNewFamilyAddress(e.target.value)}
                    placeholder="VD: Số 24 Hoàng Quốc Việt, Quận Cầu Giấy, Hà Nội"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#BAE6FD]/80 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-white border border-[#BAE6FD] space-y-2.5">
                <div className="text-xs font-bold text-[#0369A1]">2. Thông tin Bố</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Bố</label>
                    <input
                      value={newFatherName}
                      onChange={(e) => setNewFatherName(e.target.value)}
                      placeholder="VD: Ông Nguyễn Văn Thành"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">SĐT Bố</label>
                    <input
                      value={newFatherPhone}
                      onChange={(e) => setNewFatherPhone(e.target.value)}
                      placeholder="0912 345 678"
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Bố</label>
                    <input
                      value={newFatherOccupation}
                      onChange={(e) => setNewFatherOccupation(e.target.value)}
                      placeholder="VD: Kỹ sư Xây dựng"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Bố</label>
                    <input
                      type="email"
                      value={newFatherEmail}
                      onChange={(e) => setNewFatherEmail(e.target.value)}
                      placeholder="bo.phuhuynh@gmail.com"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#BAE6FD] space-y-2.5">
                <div className="text-xs font-bold text-[#065F46]">3. Thông tin Mẹ</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Mẹ</label>
                    <input
                      value={newMotherName}
                      onChange={(e) => setNewMotherName(e.target.value)}
                      placeholder="VD: Bà Trần Thu Hương"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">SĐT Mẹ</label>
                    <input
                      value={newMotherPhone}
                      onChange={(e) => setNewMotherPhone(e.target.value)}
                      placeholder="0988 123 456"
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Mẹ</label>
                    <input
                      value={newMotherOccupation}
                      onChange={(e) => setNewMotherOccupation(e.target.value)}
                      placeholder="VD: Kế toán trưởng"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Mẹ</label>
                    <input
                      type="email"
                      value={newMotherEmail}
                      onChange={(e) => setNewMotherEmail(e.target.value)}
                      placeholder="me.phuhuynh@gmail.com"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#BAE6FD]/80">
              <div className="text-xs font-bold text-[#0284C7] mb-2.5">
                4. Người đại diện Cổng Phụ huynh (Tự động lấy từ Bố/Mẹ nếu để trống)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên người giám hộ</label>
                  <input
                    value={newGuardianName}
                    onChange={(e) => setNewGuardianName(e.target.value)}
                    placeholder="Để trống sẽ tự chọn Bố hoặc Mẹ"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mối quan hệ</label>
                  <select
                    value={newGuardianRel}
                    onChange={(e) => setNewGuardianRel(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-700"
                  >
                    <option value="Bố đẻ">Bố đẻ</option>
                    <option value="Mẹ đẻ">Mẹ đẻ</option>
                    <option value="Ông / Bà">Ông / Bà</option>
                    <option value="Anh / Chị">Anh / Chị</option>
                    <option value="Người giám hộ">Người giám hộ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SĐT nhận thông báo</label>
                  <input
                    value={newGuardianPhone}
                    onChange={(e) => setNewGuardianPhone(e.target.value)}
                    placeholder="VD: 0912 345 678"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email Cổng Phụ huynh</label>
                  <input
                    type="email"
                    value={newGuardianEmail}
                    onChange={(e) => setNewGuardianEmail(e.target.value)}
                    placeholder="thanh.nv@gmail.com"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-[#E6F3FE] border border-[#93C5FD]">
                <button
                  type="button"
                  onClick={() => setShowEnrollForm(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu tiếp nhận học sinh & gia đình
                </button>
              </div>
            </div>
          </form>
        )}

        {canEnrollStudent && editingStudentId && (
          <form onSubmit={handleSaveStudentEdit} className="p-4 bg-[#F0F9FF] border-b border-[#7DD3FC] space-y-4">
            <div>
              <div className="text-xs font-bold text-[#0284C7] mb-2.5">1. Chỉnh sửa thông tin Học sinh</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mã Bộ GDĐT *</label>
                  <input
                    required
                    value={editStuDraft.moetStudentCode}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, moetStudentCode: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên học sinh *</label>
                  <input
                    required
                    value={editStuDraft.fullName}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lớp học</label>
                  <select
                    value={editStuDraft.classId}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, classId: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {(sisData?.classes || []).map((c: any) => (
                      <option key={c.class_id} value={c.class_id}>
                        Lớp {c.class_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Giới tính & Ngày sinh</label>
                  <div className="flex gap-1.5">
                    <select
                      value={editStuDraft.gender}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, gender: e.target.value }))}
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Nữ">Nữ</option>
                      <option value="Nam">Nam</option>
                    </select>
                    <input
                      type="date"
                      value={editStuDraft.dateOfBirth}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, dateOfBirth: e.target.value }))}
                      className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Miễn giảm CS (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editStuDraft.policyExemptionPct}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, policyExemptionPct: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-6">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Địa chỉ thường trú gia đình</label>
                  <input
                    value={editStuDraft.familyAddress}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, familyAddress: e.target.value }))}
                    placeholder="Nhập địa chỉ thường trú gia đình..."
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#BAE6FD] grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-white border border-[#BAE6FD] space-y-2.5">
                <div className="text-xs font-bold text-[#0369A1]">2. Thông tin Bố</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Bố</label>
                    <input
                      value={editStuDraft.fatherFullName}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, fatherFullName: e.target.value }))}
                      placeholder="VD: Ông Nguyễn Văn Thành"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại Bố</label>
                    <input
                      value={editStuDraft.fatherPhone}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, fatherPhone: e.target.value }))}
                      placeholder="0912 345 678"
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Bố</label>
                    <input
                      value={editStuDraft.fatherOccupation}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, fatherOccupation: e.target.value }))}
                      placeholder="VD: Kỹ sư Xây dựng"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Bố</label>
                    <input
                      type="email"
                      value={editStuDraft.fatherEmail}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, fatherEmail: e.target.value }))}
                      placeholder="bo.phuhuynh@gmail.com"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#BAE6FD] space-y-2.5">
                <div className="text-xs font-bold text-[#065F46]">3. Thông tin Mẹ</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên Mẹ</label>
                    <input
                      value={editStuDraft.motherFullName}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, motherFullName: e.target.value }))}
                      placeholder="VD: Bà Trần Thu Hương"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại Mẹ</label>
                    <input
                      value={editStuDraft.motherPhone}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, motherPhone: e.target.value }))}
                      placeholder="0988 123 456"
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nghề nghiệp Mẹ</label>
                    <input
                      value={editStuDraft.motherOccupation}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, motherOccupation: e.target.value }))}
                      placeholder="VD: Chuyên viên Ngân hàng"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Mẹ</label>
                    <input
                      type="email"
                      value={editStuDraft.motherEmail}
                      onChange={(e) => setEditStuDraft((p) => ({ ...p, motherEmail: e.target.value }))}
                      placeholder="me.phuhuynh@gmail.com"
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#BAE6FD]">
              <div className="text-xs font-bold text-[#0284C7] mb-2.5">
                4. Người đại diện liên kết Cổng Phụ huynh / Người giám hộ
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Họ và tên người giám hộ</label>
                  <input
                    value={editStuDraft.guardianName}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, guardianName: e.target.value }))}
                    placeholder="Nhập họ và tên người giám hộ..."
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mối quan hệ</label>
                  <select
                    value={editStuDraft.guardianRelationship}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, guardianRelationship: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Bố đẻ">Bố đẻ</option>
                    <option value="Mẹ đẻ">Mẹ đẻ</option>
                    <option value="Ông / Bà">Ông / Bà</option>
                    <option value="Anh / Chị">Anh / Chị</option>
                    <option value="Người giám hộ">Người giám hộ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    value={editStuDraft.guardianPhone}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, guardianPhone: e.target.value }))}
                    placeholder="VD: 0912 345 678"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email phụ huynh</label>
                  <input
                    type="email"
                    value={editStuDraft.guardianEmail}
                    onChange={(e) => setEditStuDraft((p) => ({ ...p, guardianEmail: e.target.value }))}
                    placeholder="phuhuynh@gmail.com"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-[#E6F3FE] border border-[#93C5FD]">
                <button
                  type="button"
                  onClick={() => setEditingStudentId(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu cập nhật học sinh & Bố Mẹ
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="p-4 border-b border-slate-100">
          <FilterBar
            className=""
            searchValue={rosterSearch}
            onSearchChange={setRosterSearch}
            searchPlaceholder="Tìm tên học sinh, mã Bộ GDĐT, lớp, tên / SĐT / email của Bố hoặc Mẹ..."
            selects={[
              {
                id: "roster-class",
                ariaLabel: "Lọc theo lớp học",
                value: rosterFilterClassId,
                onChange: setRosterFilterClassId,
                options: [
                  { value: "ALL", label: "Tất cả lớp học" },
                  ...(sisData?.classes || []).map((c: any) => ({
                    value: c.class_id,
                    label: `Lớp ${c.class_name}`,
                  })),
                ],
              },
              {
                id: "roster-gender",
                ariaLabel: "Lọc theo giới tính",
                value: rosterFilterGender,
                onChange: setRosterFilterGender,
                options: [
                  { value: "ALL", label: "Tất cả giới tính" },
                  { value: "Nam", label: "Nam" },
                  { value: "Nữ", label: "Nữ" },
                ],
              },
              {
                id: "roster-guardian",
                ariaLabel: "Lọc theo thông tin phụ huynh",
                value: rosterFilterGuardian,
                onChange: setRosterFilterGuardian,
                options: [
                  { value: "ALL", label: "Tất cả hồ sơ PH" },
                  { value: "LINKED", label: "Đã có thông tin PH" },
                  { value: "UNLINKED", label: "Chưa cập nhật PH" },
                ],
              },
              {
                id: "roster-exemption",
                ariaLabel: "Lọc theo diện chính sách",
                value: rosterFilterExemption,
                onChange: setRosterFilterExemption,
                options: [
                  { value: "ALL", label: "Tất cả diện thu phí" },
                  { value: "EXEMPT", label: "Có miễn giảm chính sách" },
                  { value: "NONE", label: "Mức thu chuẩn" },
                ],
              },
            ]}
            resultCount={filteredStudents.length}
            totalCount={allStudents.length}
            onReset={() => {
              setRosterSearch("");
              setRosterFilterClassId("ALL");
              setRosterFilterGender("ALL");
              setRosterFilterGuardian("ALL");
              setRosterFilterExemption("ALL");
            }}
          />
        </div>

        {!sisData ? (
          <div className="p-6 text-sm text-slate-500">Đang tải danh sách học sinh toàn trường...</div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            {allStudents.length === 0
              ? "Chưa có hồ sơ học sinh trong đơn vị."
              : "Không tìm thấy hồ sơ học sinh nào khớp với điều kiện lọc."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Mã Bộ GDĐT</th>
                  <th className="py-3 px-4">Họ và tên học sinh</th>
                  <th className="py-3 px-4">Lớp & GVCN</th>
                  <th className="py-3 px-4">Ngày sinh · Giới tính</th>
                  <th className="py-3 px-4">Thông tin Bố · Mẹ</th>
                  <th className="py-3 px-4">Học tập · Rèn luyện</th>
                  <th className="py-3 px-4 text-right">Chính sách</th>
                  <th className="py-3 px-4 text-right bg-[#EEF7FF] text-[#0369A1] font-bold border-l border-[#DBEAFE]">
                    Hồ sơ & Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredStudents.map((st: any) => {
                  const cls = classMap.get(st.current_class_id);
                  const avgScore = avgScoreByStudent.get(st.student_id);
                  const exemptPct = Number(st.policy_exemption_pct || 0);
                  const isConfirmingDel = confirmDeleteStudentId === st.student_id;
                  const hasParents = Boolean(st.father_full_name || st.mother_full_name || st.guardian_name);

                  return (
                    <tr
                      key={st.student_id}
                      onClick={() => setViewingStudentId(st.student_id)}
                      className="hover:bg-[#F0F9FF]/80 cursor-pointer transition-colors group"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {st.moet_student_code}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 group-hover:text-[#0284C7] group-hover:underline">
                          {st.full_name}
                        </div>
                        <div className="text-[11px] text-[#0284C7] font-medium mt-0.5">
                          Bấm xem hồ sơ &amp; Bố Mẹ →
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD] text-xs font-semibold">
                          Lớp {st.class_name || cls?.class_name || "—"}
                        </span>
                        {(st.homeroom_teacher_name || cls?.homeroom_teacher_name) && (
                          <div className="text-xs text-slate-500 mt-1">
                            GVCN: {st.homeroom_teacher_name || cls?.homeroom_teacher_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-700">{String(st.date_of_birth).slice(0, 10)}</div>
                        <div className="text-xs text-slate-500 mt-0.5">Giới tính: {st.gender}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {st.father_full_name || st.mother_full_name ? (
                          <div className="space-y-1 text-xs">
                            {st.father_full_name && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="px-1.5 py-0.2 rounded bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] font-bold text-[10px]">
                                  Bố
                                </span>
                                <span className="font-semibold text-slate-900">{st.father_full_name}</span>
                                {st.father_phone && (
                                  <span className="font-mono text-slate-500">({st.father_phone})</span>
                                )}
                              </div>
                            )}
                            {st.mother_full_name && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="px-1.5 py-0.2 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] font-bold text-[10px]">
                                  Mẹ
                                </span>
                                <span className="font-semibold text-slate-900">{st.mother_full_name}</span>
                                {st.mother_phone && (
                                  <span className="font-mono text-slate-500">({st.mother_phone})</span>
                                )}
                              </div>
                            )}
                          </div>
                        ) : hasParents ? (
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900">
                                {st.guardian_name.replace(/\s*\(PH.*\)$/i, "")}
                              </span>
                              {st.guardian_relationship && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600">
                                  {st.guardian_relationship}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-500">
                              {st.guardian_phone ? `SĐT: ${st.guardian_phone}` : "Chưa có SĐT"}
                            </div>
                          </div>
                        ) : canEnrollStudent ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditStudent(st);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Bổ sung Bố · Mẹ
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Chưa cập nhật Bố · Mẹ</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs text-slate-700">
                          {avgScore ? (
                            <>
                              ĐTB môn: <strong className="font-mono text-[#0284C7]">{avgScore}</strong>
                            </>
                          ) : st.academic_rating ? (
                            <>
                              Học tập: <strong>{formatRatingVi(st.academic_rating)}</strong>
                            </>
                          ) : (
                            "Đang cập nhật điểm kỳ"
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Rèn luyện: <strong>{formatRatingVi(st.conduct_rating) || "Tốt"}</strong>
                          {Number(st.unexcused_absences || 0) > 0
                            ? ` · Vắng KP: ${st.unexcused_absences}`
                            : ""}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {exemptPct > 0 ? (
                          <StatusBadge code="APPROVED" customLabel={`Miễn giảm ${exemptPct}%`} />
                        ) : (
                          <span className="text-xs text-slate-500">Mức thu chuẩn</span>
                        )}
                      </td>
                      <td
                        onClick={(e) => e.stopPropagation()}
                        className="py-3.5 px-4 text-right whitespace-nowrap bg-[#F8FBFF]/60 border-l border-slate-100"
                      >
                        {isConfirmingDel ? (
                          <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5]">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(st)}
                              className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudentId(null)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                            <button
                              type="button"
                              onClick={() => setViewingStudentId(st.student_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1B70C0] bg-[#2584DB] hover:bg-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Hồ sơ
                            </button>
                            {canEnrollStudent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLifecycleModal({
                                      open: true,
                                      initialTab: "TRANSFER",
                                      students: [st],
                                      sourceClass: classMap.get(st.current_class_id) || null,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#C8E0F8] bg-[#EDF5FD] hover:bg-[#1677D2] hover:text-white text-[#1677D2] text-xs font-bold cursor-pointer"
                                  title="Chuyển lớp, chuyển trường (cùng/ngoài hệ thống), xét lên lớp hoặc xét tốt nghiệp"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  Chuyển / Lên lớp
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditStudent(st)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Sửa
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentId(st.student_id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Xóa
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      )}

      <StudentLifecycleModal
        open={lifecycleModal.open}
        onClose={() => setLifecycleModal((prev) => ({ ...prev, open: false }))}
        initialTab={lifecycleModal.initialTab}
        targetStudents={lifecycleModal.students}
        sourceClass={lifecycleModal.sourceClass}
        allClasses={sisData?.classes || []}
        schoolLevel={sisData?.school?.school_level}
        terminalGradeLevel={terminalGradeLevel}
        onSuccess={onRefresh}
        notify={notify}
      />

      {viewingStudent && (() => {
        const vCls = classMap.get(viewingStudent.current_class_id);
        const vAvgScore = avgScoreByStudent.get(viewingStudent.student_id);
        const vExemptPct = Number(viewingStudent.policy_exemption_pct || 0);
        const vTeacherName = viewingStudent.homeroom_teacher_name || vCls?.homeroom_teacher_name || "Đang cập nhật";
        const vRoomCode = viewingStudent.room_code || vCls?.room_code || "Phòng chính khóa";

        return (
          <div
            onClick={() => setViewingStudentId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label={`Hồ sơ chi tiết học sinh ${viewingStudent.full_name}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-[#7DD3FC] shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 bg-[#EEF7FF] border- border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#2584DB] text-white flex items-center justify-center font-bold text-base shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{viewingStudent.full_name}</h3>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] border border-[#7DD3FC] text-xs font-bold">
                        Lớp {viewingStudent.class_name || vCls?.class_name || "—"}
                      </span>
                      <StatusBadge code="ACTIVE" customLabel="Đang theo học chính khóa" />
                    </div>
                    <p className="text-xs text-slate-600 font-mono mt-0.5">
                      Mã định danh Bộ GDĐT: <strong>{viewingStudent.moet_student_code}</strong> · Phòng học: {vRoomCode}
                    </p>
                  </div>
                </div>

                <div className="inline-flex items-center gap-2 p-1 rounded-xl bg-white border border-[#BAE6FD]">
                  {canEnrollStudent && (
                    <button
                      type="button"
                      onClick={() => startEditStudent(viewingStudent)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1B70C0] bg-[#2584DB] hover:bg-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Chỉnh sửa hồ sơ &amp; Bố Mẹ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingStudentId(null)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Đóng
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto p-5 space-y-5 flex-1">
                {/* 1. Thông tin Học sinh & Kết quả Học tập */}
                <div>
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                    1. Thông tin Học sinh &amp; Học tập
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Họ và tên học sinh</div>
                      <div className="font-bold text-slate-900 mt-0.5">{viewingStudent.full_name}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Ngày sinh &amp; Giới tính</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        <span className="font-mono">{String(viewingStudent.date_of_birth).slice(0, 10)}</span> ·{" "}
                        {viewingStudent.gender}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Giáo viên chủ nhiệm</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{vTeacherName}</div>
                      {viewingStudent.homeroom_teacher_email && (
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {viewingStudent.homeroom_teacher_email}
                        </div>
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Kết quả học tập &amp; ĐTB kỳ</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {vAvgScore ? (
                          <>
                            ĐTB: <span className="font-mono text-[#0284C7] font-bold">{vAvgScore}</span>
                          </>
                        ) : (
                          formatRatingVi(viewingStudent.academic_rating) || "Đang tổng hợp"
                        )}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Rèn luyện &amp; Chuyên cần</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {formatRatingVi(viewingStudent.conduct_rating) || "Tốt"}
                        {Number(viewingStudent.unexcused_absences || 0) > 0
                          ? ` · Vắng KP: ${viewingStudent.unexcused_absences} buổi`
                          : " · Chuyên cần đầy đủ"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Chính sách học phí</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {vExemptPct > 0 ? `Hưởng miễn giảm ${vExemptPct}%` : "Mức thu chuẩn"}
                      </div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3 p-3 rounded-xl bg-[#F8FBFF] border border-[#BAE6FD] flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs text-slate-500">Địa chỉ thường trú gia đình</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {viewingStudent.family_address || "Chưa cập nhật địa chỉ thường trú"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Thông tin Gia đình: Bố & Mẹ */}
                <div>
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                    2. Thông tin Phụ huynh — Bố &amp; Mẹ của Học sinh
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Thẻ Thông tin Bố */}
                    <div className="p-4 rounded-2xl bg-[#F0F9FF] border border-[#7DD3FC] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#BAE6FD]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#2584DB] text-white text-xs font-bold">
                          Thông tin Bố
                        </span>
                        <span className="text-[11px] font-medium text-[#0369A1]">Cha / Phụ huynh</span>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Họ và tên Bố</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {viewingStudent.father_full_name || "Chưa cập nhật họ tên Bố"}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs pt-1">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span>Số điện thoại:</span>
                          <strong className="font-mono text-slate-900">
                            {viewingStudent.father_phone || "Chưa cập nhật"}
                          </strong>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Briefcase className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span>Nghề nghiệp:</span>
                          <strong className="text-slate-900">
                            {viewingStudent.father_occupation || "Chưa cập nhật"}
                          </strong>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Mail className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span>Email:</span>
                          <strong className="font-mono text-slate-900 break-all">
                            {viewingStudent.father_email || "Chưa cập nhật"}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Thẻ Thông tin Mẹ */}
                    <div className="p-4 rounded-2xl bg-[#ECFDF5]/80 border border-[#6EE7B7] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#A7F3D0]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#059669] text-white text-xs font-bold">
                          Thông tin Mẹ
                        </span>
                        <span className="text-[11px] font-medium text-[#065F46]">Mẹ / Phụ huynh</span>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Họ và tên Mẹ</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {viewingStudent.mother_full_name || "Chưa cập nhật họ tên Mẹ"}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs pt-1">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                          <span>Số điện thoại:</span>
                          <strong className="font-mono text-slate-900">
                            {viewingStudent.mother_phone || "Chưa cập nhật"}
                          </strong>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Briefcase className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                          <span>Nghề nghiệp:</span>
                          <strong className="text-slate-900">
                            {viewingStudent.mother_occupation || "Chưa cập nhật"}
                          </strong>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Mail className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                          <span>Email:</span>
                          <strong className="font-mono text-slate-900 break-all">
                            {viewingStudent.mother_email || "Chưa cập nhật"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Tài khoản Người giám hộ liên kết Cổng Phụ huynh */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-800">
                      Người đại diện liên kết Cổng Phụ huynh &amp; Sổ liên lạc điện tử
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {viewingStudent.guardian_name ? (
                        <>
                          <strong>{viewingStudent.guardian_name.replace(/\s*\(PH.*\)$/i, "")}</strong> (
                          {viewingStudent.guardian_relationship || "Phụ huynh"})
                          {viewingStudent.guardian_phone ? ` · SĐT: ${viewingStudent.guardian_phone}` : ""}
                          {viewingStudent.guardian_email ? ` · Email: ${viewingStudent.guardian_email}` : ""}
                        </>
                      ) : (
                        "Chưa gắn tài khoản đăng nhập Cổng Phụ huynh riêng"
                      )}
                    </div>
                  </div>
                  <StatusBadge
                    code={viewingStudent.guardian_name ? "APPROVED" : "PENDING"}
                    customLabel={viewingStudent.guardian_name ? "Đã đồng bộ Sổ liên lạc" : "Chưa liên kết TK"}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

type ExecutiveSubTab = "OVERVIEW" | "CLASSES" | "TEACHERS" | "STUDENTS" | "MAIL_FEEDBACK";

export function ExecutivePortalPanel({
  biData,
  sisData,
  lcmsData,
  gradebookData,
  transcripts,
  mailFeedbackData,
  onRefresh,
  notify,
}: {
  biData: any;
  sisData?: any;
  lcmsData: any;
  gradebookData?: any;
  transcripts: any[];
  mailFeedbackData?: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const role = profile?.primary_role || "";
  const canBghApprove = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canSealStep4 = ["CLERK_SEAL", "PRINCIPAL"].includes(role);
  const canSeeApprovalBox = canBghApprove || canSealStep4;

  const [execTab, setExecTab] = useState<ExecutiveSubTab>("OVERVIEW");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskFilterStatus, setTaskFilterStatus] = useState("ALL");
  const [handledApprovalIds, setHandledApprovalIds] = useState<Record<string, boolean>>({});

  // CRUD State cho Nhiệm vụ trọng tâm "6 rõ"
  const [showAddTaskForm, setShowAddTaskForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [optimisticAddedTasks, setOptimisticAddedTasks] = useState<any[]>([]);
  const [optimisticTaskEdits, setOptimisticTaskEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedTaskIds, setOptimisticDeletedTaskIds] = useState<Record<string, boolean>>({});
  const [taskDraft, setTaskDraft] = useState({
    clearPerson: "",
    clearWork: "",
    clearDeadline: "2026-12-31",
    clearResponsibility: "Các tổ chuyên môn & Phòng Giáo vụ phối hợp",
    clearDeliverable: "100% báo cáo hoàn thành trên hệ thống",
    clearAuthority: profile?.full_name || "Hiệu trưởng",
    progressPct: "50",
    status: "ON_TRACK" as "ON_TRACK" | "AT_RISK" | "COMPLETED",
  });

  const allSixClearTasks = useMemo(() => {
    const base = biData?.sixClearTasks || [];
    const existingIds = new Set(base.map((t: any) => t.task_id));
    const pending = optimisticAddedTasks.filter((t) => !existingIds.has(t.task_id));
    return [...pending, ...base]
      .filter((t: any) => !optimisticDeletedTaskIds[t.task_id])
      .map((t: any) => (optimisticTaskEdits[t.task_id] ? { ...t, ...optimisticTaskEdits[t.task_id] } : t));
  }, [biData?.sixClearTasks, optimisticAddedTasks, optimisticDeletedTaskIds, optimisticTaskEdits]);

  const filteredSixClearTasks = useMemo(() => {
    return allSixClearTasks.filter((t: any) => {
      if (taskFilterStatus !== "ALL" && t.status !== taskFilterStatus) return false;
      return matchesVietnameseSearch(
        [
          t.clear_person,
          t.clear_work,
          t.clear_responsibility,
          t.clear_deliverable,
          t.clear_authority,
          String(t.clear_deadline).slice(0, 10),
        ],
        taskSearch
      );
    });
  }, [allSixClearTasks, taskFilterStatus, taskSearch]);

  if (!biData && !sisData) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
        Đang tải dữ liệu điều hành nhà trường...
      </div>
    );
  }

  const pendingBghMaterials = canBghApprove
    ? (lcmsData?.materials || []).filter(
        (m: any) => m.review_status === "BGH_APPROVAL_PENDING" && !handledApprovalIds[m.material_id]
      )
    : [];
  const pendingUnlockReqs = canBghApprove
    ? (gradebookData?.unlockRequests || []).filter(
        (u: any) => u.status === "PENDING" && !handledApprovalIds[u.unlock_id]
      )
    : [];
  const pendingStep3 = canBghApprove
    ? (transcripts || []).filter((t: any) => t.status === "HOMEROOM_SIGNED" && !handledApprovalIds[`s3:${t.transcript_id}`])
    : [];
  const pendingStep4 = canSealStep4
    ? (transcripts || []).filter((t: any) => t.status === "PRINCIPAL_SIGNED" && !handledApprovalIds[`s4:${t.transcript_id}`])
    : [];
  const totalPendingActions =
    pendingBghMaterials.length + pendingUnlockReqs.length + pendingStep3.length + pendingStep4.length;

  const staffCount = sisData?.staff?.length ?? 0;
  const studentCount = sisData?.students?.length ?? 0;

  const approveMaterial = async (id: string) => {
    setHandledApprovalIds((prev) => ({ ...prev, [id]: true }));
    notify("Đã phê duyệt phát hành học liệu vào kho dùng chung toàn trường.");
    try {
      await api.request(`/lcms/materials/${id}/review`, {
        method: "POST",
        body: JSON.stringify({
          stage: "BGH_APPROVE",
          note: "Ban Giám hiệu phê duyệt phát hành vào Kho chuẩn & Edge LAN",
        }),
      });
      void onRefresh().finally(() => {
        setHandledApprovalIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      });
    } catch (e: any) {
      setHandledApprovalIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(e.message, true);
    }
  };

  const reviewUnlock = async (unlockId: string, decision: "APPROVED" | "REJECTED") => {
    setHandledApprovalIds((prev) => ({ ...prev, [unlockId]: true }));
    notify(
      decision === "APPROVED"
        ? "Đã phê duyệt mở khóa dòng Sổ điểm cho giáo viên bộ môn cập nhật."
        : "Đã từ chối đề nghị mở khóa sổ điểm."
    );
    try {
      await api.request(`/gradebook/unlock-requests/${unlockId}/review`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      void onRefresh().finally(() => {
        setHandledApprovalIds((prev) => {
          const next = { ...prev };
          delete next[unlockId];
          return next;
        });
      });
    } catch (e: any) {
      setHandledApprovalIds((prev) => {
        const next = { ...prev };
        delete next[unlockId];
        return next;
      });
      notify(e.message, true);
    }
  };

  const signStep = async (transcriptId: string, stepOrder: 3 | 4) => {
    const k = `s${stepOrder}:${transcriptId}`;
    setHandledApprovalIds((prev) => ({ ...prev, [k]: true }));
    notify(
      stepOrder === 3
        ? "Đã ký duyệt Học bạ ở cấp Hiệu trưởng (Bước 3)."
        : "Đã đóng dấu số nhà trường kèm dấu thời gian TSA (Bước 4)."
    );
    try {
      await api.request(`/transcripts/${transcriptId}/sign-step`, {
        method: "POST",
        body: JSON.stringify({ stepOrder }),
      });
      void onRefresh().finally(() => {
        setHandledApprovalIds((prev) => {
          const next = { ...prev };
          delete next[k];
          return next;
        });
      });
    } catch (e: any) {
      setHandledApprovalIds((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
      notify(e.message, true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Điều hành nhà trường"
        description={
          canSeeApprovalBox
            ? "Theo dõi chỉ số chuyển đổi số theo Quyết định 4725, quản lý danh sách giáo viên - học sinh toàn trường và xử lý hồ sơ trình ký."
            : "Theo dõi chỉ số chuyển đổi số chuyên môn theo Quyết định 4725, tra cứu đội ngũ giảng dạy, học sinh và nhiệm vụ năm học."
        }
        actions={
          <StatusBadge
            code="APPROVED"
            customLabel={biData?.qd4725Scorecard?.overallLevel || "Đang đánh giá"}
          />
        }
      />

      <SegmentedTabs<ExecutiveSubTab>
        active={execTab}
        onChange={setExecTab}
        tabs={[
          { id: "OVERVIEW", label: "Tổng quan & Phê duyệt", badge: totalPendingActions },
          { id: "CLASSES", label: `Quản lý lớp học (${(sisData?.classes || []).length})` },
          { id: "TEACHERS", label: `Danh sách Giáo viên (${staffCount})` },
          { id: "STUDENTS", label: `Danh sách Học sinh (${studentCount})` },
          {
            id: "MAIL_FEEDBACK",
            label: "Cài đặt Gmail & Phản ánh",
            badge: (mailFeedbackData?.threads || []).filter(
              (t: any) => t.recipient_user_id === profile?.sub && t.status === "OPEN"
            ).length,
          },
        ]}
      />

      {execTab === "CLASSES" && (
        <ClassManagementPanel
          sisData={sisData}
          gradebookData={gradebookData}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {execTab === "MAIL_FEEDBACK" && (
        <GmailFeedbackPortalPanel
          mailFeedbackData={mailFeedbackData}
          onRefresh={onRefresh}
          notify={notify}
          embedded
        />
      )}

      {execTab === "TEACHERS" && (
        <SchoolTeachersDirectorySection
          sisData={sisData}
          canManageStaff={canBghApprove}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {execTab === "STUDENTS" && (
        <SchoolStudentsDirectorySection
          sisData={sisData}
          gradebookData={gradebookData}
          canEnrollStudent={canBghApprove}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {execTab === "OVERVIEW" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              data-card-btn="true"
              onClick={() => setExecTab("TEACHERS")}
              className="text-left bg-white hover:bg-[#F5FAFF] border border-[#93C5FD] hover:border-[#2584DB] rounded-xl p-4 transition-colors cursor-pointer group shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Đội ngũ Giáo viên & Cán bộ</span>
                <Users className="w-4 h-4 text-[#2584DB]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono text-[#0284C7]">{staffCount}</span>
                <span className="text-xs text-slate-500">nhân sự toàn trường</span>
              </div>
              <div className="mt-2.5 inline-flex items-center px-3 py-1 rounded-lg bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1] group-hover:bg-[#2584DB] group-hover:text-white transition-colors">
                Xem danh sách giáo viên & phân công dạy →
              </div>
            </button>

            <button
              type="button"
              data-card-btn="true"
              onClick={() => setExecTab("CLASSES")}
              className="text-left bg-white hover:bg-[#F5FAFF] border border-[#93C5FD] hover:border-[#2584DB] rounded-xl p-4 transition-colors cursor-pointer group shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Quản lý Lớp học &amp; Tài sản lớp</span>
                <Briefcase className="w-4 h-4 text-[#2584DB]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono text-[#0284C7]">{(sisData?.classes || []).length}</span>
                <span className="text-xs text-slate-500">
                  lớp · {(sisData?.classAssets || []).length} hạng mục tài sản
                </span>
              </div>
              <div className="mt-2.5 inline-flex items-center px-3 py-1 rounded-lg bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1] group-hover:bg-[#2584DB] group-hover:text-white transition-colors">
                Bấm vào từng lớp xem HS &amp; Tivi, Quạt, Bàn ghế →
              </div>
            </button>

            <button
              type="button"
              data-card-btn="true"
              onClick={() => setExecTab("STUDENTS")}
              className="text-left bg-white hover:bg-[#F5FAFF] border border-[#93C5FD] hover:border-[#2584DB] rounded-xl p-4 transition-colors cursor-pointer group shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Danh sách Học sinh toàn trường</span>
                <GraduationCap className="w-4 h-4 text-[#2584DB]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono text-[#0284C7]">{studentCount}</span>
                <span className="text-xs text-slate-500">
                  học sinh · {(sisData?.classes || []).length} lớp học
                </span>
              </div>
              <div className="mt-2.5 inline-flex items-center px-3 py-1 rounded-lg bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1] group-hover:bg-[#2584DB] group-hover:text-white transition-colors">
                Xem danh sách học sinh, phụ huynh & học lực →
              </div>
            </button>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Hồ sơ trình Hiệu trưởng / BGH</div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold font-mono text-slate-900">{totalPendingActions}</span>
                <span className="text-xs text-slate-500">hồ sơ chờ duyệt / ký số</span>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                Học bạ đã đóng dấu: {biData?.kpis?.transcriptSealedPct ?? 0}% · Không tiền mặt:{" "}
                {biData?.kpis?.cashlessPaidPct ?? 0}%
              </div>
            </div>
          </div>

          {biData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-medium text-slate-500">Chuyển đổi số Dạy - Học</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono text-[#0284C7]">
                    {biData.qd4725Scorecard?.teachingPillarScore ?? 0}
                  </span>
                  <span className="text-xs text-slate-500">/ 100 điểm</span>
                </div>
                <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#3898EC]"
                    style={{ width: `${biData.qd4725Scorecard?.teachingPillarScore || 0}%` }}
                  />
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  Học liệu chuẩn: {biData.kpis?.lcmsApprovedCount}/{biData.kpis?.lcmsTotalCount} bài
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-medium text-slate-500">Chuyển đổi số Quản trị</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono text-[#065F46]">
                    {biData.qd4725Scorecard?.governancePillarScore ?? 0}
                  </span>
                  <span className="text-xs text-slate-500">/ 100 điểm</span>
                </div>
                <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#065F46]"
                    style={{ width: `${biData.qd4725Scorecard?.governancePillarScore || 0}%` }}
                  />
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  GV đạt chuẩn năng lực AI: {biData.kpis?.staffAiTrainedPct}%
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-medium text-slate-500">Học bạ đã đóng dấu số</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono text-slate-900">
                    {biData.kpis?.transcriptSealedPct ?? 0}%
                  </span>
                </div>
                <div className="mt-3 text-xs text-slate-500">Đủ chữ ký 4 bước & dấu thời gian</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-medium text-slate-500">Thu phí không tiền mặt</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono text-slate-900">
                    {biData.kpis?.cashlessPaidPct ?? 0}%
                  </span>
                </div>
                <div className="mt-3 text-xs text-slate-500">Đối soát tự động qua mã VietQR</div>
              </div>
            </div>
          )}

          {canSeeApprovalBox && (
            <SectionCard
              title="Hồ sơ chờ lãnh đạo phê duyệt & ký số"
              subtitle="Tập hợp học liệu cấp trường, phiếu xin mở khóa sổ điểm và học bạ đã rà soát từ cấp lớp"
              moduleTag="M1.1"
              headerRight={
                <span className="text-xs font-medium text-slate-500">
                  {totalPendingActions > 0 ? `${totalPendingActions} hồ sơ cần xử lý` : "Đã xử lý hết"}
                </span>
              }
            >
              {totalPendingActions === 0 ? (
                <div className="py-4 text-sm text-slate-600">
                  Hiện không có hồ sơ nào chờ duyệt phát hành hoặc chờ ký ở thẩm quyền của bạn.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingBghMaterials.map((m: any) => (
                    <div
                      key={m.material_id}
                      className="p-4 rounded-xl border border-[#BAE6FD] bg-white flex flex-col justify-between gap-3"
                    >
                      <div>
                        <StatusBadge code="BGH_APPROVAL_PENDING" />
                        <div className="font-bold text-sm text-slate-900 mt-2">{m.title}</div>
                        <p className="text-xs text-slate-600 mt-1">{m.dept_review_note}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex items-center">
                        <button
                          type="button"
                          onClick={() => approveMaterial(m.material_id)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                        >
                          Duyệt phát hành học liệu
                        </button>
                      </div>
                    </div>
                  ))}

                  {pendingUnlockReqs.map((u: any) => (
                    <div
                      key={u.unlock_id}
                      className="p-4 rounded-xl border border-[#FCD34D] bg-[#FFFBEB]/80 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <StatusBadge code="PENDING" customLabel="Phiếu xin mở khóa sổ điểm" />
                        <div className="font-bold text-sm text-slate-900 mt-2">
                          HS {u.student_name} — {SUBJECT_NAMES[u.subject_code] || u.subject_code} (Lớp {u.class_name})
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Người trình: <strong>{u.requester_name}</strong> · Lý do: {u.reason}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-[#FCD34D] flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => reviewUnlock(u.unlock_id, "APPROVED")}
                          className="px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                        >
                          Duyệt mở khóa
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewUnlock(u.unlock_id, "REJECTED")}
                          className="px-3.5 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  ))}

                  {pendingStep3.map((t: any) => (
                    <div
                      key={t.transcript_id}
                      className="p-4 rounded-xl border border-[#BAE6FD] bg-white flex flex-col justify-between gap-3"
                    >
                      <div>
                        <StatusBadge code="HOMEROOM_SIGNED" />
                        <div className="font-bold text-sm text-slate-900 mt-2">
                          Học bạ em {t.student_name} — Lớp {t.class_name}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Đã đủ chữ ký của giáo viên bộ môn và giáo viên chủ nhiệm.
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex items-center">
                        <button
                          type="button"
                          onClick={() => signStep(t.transcript_id, 3)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                        >
                          Ký duyệt Hiệu trưởng (Bước 3)
                        </button>
                      </div>
                    </div>
                  ))}

                  {pendingStep4.map((t: any) => (
                    <div
                      key={t.transcript_id}
                      className="p-4 rounded-xl border border-[#6EE7B7] bg-white flex flex-col justify-between gap-3"
                    >
                      <div>
                        <StatusBadge code="PRINCIPAL_SIGNED" />
                        <div className="font-bold text-sm text-slate-900 mt-2">
                          Học bạ em {t.student_name} — Lớp {t.class_name}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Hiệu trưởng đã ký duyệt, sẵn sàng đóng dấu pháp nhân.
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] flex items-center">
                        <button
                          type="button"
                          onClick={() => signStep(t.transcript_id, 4)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                        >
                          Đóng dấu số nhà trường (Bước 4)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}

          <SectionCard
            title='Theo dõi nhiệm vụ trọng tâm ("6 rõ")'
            subtitle="Mỗi đầu việc gắn rõ người chủ trì, nội dung, hạn hoàn thành, phối hợp, đầu ra và cấp duyệt"
            moduleTag="M5.4"
            noPadding
            headerRight={
              canBghApprove ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTaskId(null);
                    setTaskDraft({
                      clearPerson: "",
                      clearWork: "",
                      clearDeadline: "2026-12-31",
                      clearResponsibility: "Các tổ chuyên môn & Phòng Giáo vụ phối hợp",
                      clearDeliverable: "100% hồ sơ nghiệm thu trên hệ thống",
                      clearAuthority: profile?.full_name || "Hiệu trưởng",
                      progressPct: "25",
                      status: "ON_TRACK",
                    });
                    setShowAddTaskForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showAddTaskForm ? "Đóng biểu mẫu" : "Thêm nhiệm vụ mới"}
                </button>
              ) : undefined
            }
          >
            {canBghApprove && (showAddTaskForm || editingTaskId) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const prog = Math.max(0, Math.min(100, Number(taskDraft.progressPct) || 0));
                  if (!taskDraft.clearPerson.trim() || !taskDraft.clearWork.trim()) {
                    notify("Vui lòng nhập Người chủ trì và Nội dung công việc.", true);
                    return;
                  }
                  if (editingTaskId) {
                    const targetId = editingTaskId;
                    const patch = {
                      clear_person: taskDraft.clearPerson.trim(),
                      clear_work: taskDraft.clearWork.trim(),
                      clear_deadline: taskDraft.clearDeadline,
                      clear_responsibility: taskDraft.clearResponsibility.trim(),
                      clear_deliverable: taskDraft.clearDeliverable.trim(),
                      clear_authority: taskDraft.clearAuthority.trim(),
                      progress_pct: prog,
                      status: taskDraft.status,
                    };
                    setOptimisticTaskEdits((prev) => ({ ...prev, [targetId]: patch }));
                    setEditingTaskId(null);
                    notify("Đã cập nhật nhiệm vụ điều hành 6 rõ.");
                    try {
                      await api.request(`/bi/six-clear-tasks/${targetId}`, {
                        method: "PUT",
                        body: JSON.stringify({
                          clearPerson: patch.clear_person,
                          clearWork: patch.clear_work,
                          clearDeadline: patch.clear_deadline,
                          clearResponsibility: patch.clear_responsibility,
                          clearDeliverable: patch.clear_deliverable,
                          clearAuthority: patch.clear_authority,
                          progressPct: patch.progress_pct,
                          status: patch.status,
                        }),
                      });
                      void onRefresh().finally(() => {
                        setOptimisticTaskEdits((prev) => {
                          const next = { ...prev };
                          delete next[targetId];
                          return next;
                        });
                      });
                    } catch (err: any) {
                      setOptimisticTaskEdits((prev) => {
                        const next = { ...prev };
                        delete next[targetId];
                        return next;
                      });
                      notify(err.message, true);
                    }
                  } else {
                    const tempId = `temp-task-${Date.now()}`;
                    const newRow = {
                      task_id: tempId,
                      clear_person: taskDraft.clearPerson.trim(),
                      clear_work: taskDraft.clearWork.trim(),
                      clear_deadline: taskDraft.clearDeadline,
                      clear_responsibility: taskDraft.clearResponsibility.trim(),
                      clear_deliverable: taskDraft.clearDeliverable.trim(),
                      clear_authority: taskDraft.clearAuthority.trim(),
                      progress_pct: prog,
                      status: taskDraft.status,
                    };
                    setOptimisticAddedTasks((prev) => [newRow, ...prev]);
                    setShowAddTaskForm(false);
                    notify("Đã thêm nhiệm vụ điều hành 6 rõ mới.");
                    try {
                      await api.request("/bi/six-clear-tasks", {
                        method: "POST",
                        body: JSON.stringify({
                          clearPerson: newRow.clear_person,
                          clearWork: newRow.clear_work,
                          clearDeadline: newRow.clear_deadline,
                          clearResponsibility: newRow.clear_responsibility,
                          clearDeliverable: newRow.clear_deliverable,
                          clearAuthority: newRow.clear_authority,
                          progressPct: newRow.progress_pct,
                          status: newRow.status,
                        }),
                      });
                      void onRefresh().finally(() => {
                        setOptimisticAddedTasks((prev) => prev.filter((x) => x.task_id !== tempId));
                      });
                    } catch (err: any) {
                      setOptimisticAddedTasks((prev) => prev.filter((x) => x.task_id !== tempId));
                      notify(err.message, true);
                    }
                  }
                }}
                className="p-4 bg-[#F8FBFF] border-b border-[#BAE6FD] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                <div className="sm:col-span-2 lg:col-span-4 text-xs font-bold text-[#0284C7]">
                  {editingTaskId ? 'Chỉnh sửa nhiệm vụ trọng tâm ("6 rõ")' : 'Giao nhiệm vụ trọng tâm ("6 rõ") mới'}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">1. Rõ người chủ trì *</label>
                  <input
                    required
                    value={taskDraft.clearPerson}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearPerson: e.target.value }))}
                    placeholder="VD: ThS. Trần Thu Hà & Tổ Toán"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">2. Rõ nội dung công việc *</label>
                  <input
                    required
                    value={taskDraft.clearWork}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearWork: e.target.value }))}
                    placeholder="Nhập nội dung nhiệm vụ..."
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">3. Rõ hạn hoàn thành</label>
                  <input
                    type="date"
                    value={taskDraft.clearDeadline}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearDeadline: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">4. Rõ phối hợp</label>
                  <input
                    value={taskDraft.clearResponsibility}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearResponsibility: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">5. Rõ sản phẩm đầu ra</label>
                  <input
                    value={taskDraft.clearDeliverable}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearDeliverable: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">6. Rõ cấp phê duyệt</label>
                  <input
                    value={taskDraft.clearAuthority}
                    onChange={(e) => setTaskDraft((p) => ({ ...p, clearAuthority: e.target.value }))}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="flex items-end gap-1.5">
                  <div className="w-18">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tiến độ %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={taskDraft.progressPct}
                      onChange={(e) => setTaskDraft((p) => ({ ...p, progressPct: e.target.value }))}
                      className="w-full px-2 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Trạng thái</label>
                    <select
                      value={taskDraft.status}
                      onChange={(e) => setTaskDraft((p) => ({ ...p, status: e.target.value as any }))}
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ON_TRACK">Đúng tiến độ</option>
                      <option value="AT_RISK">Cần đôn đốc</option>
                      <option value="COMPLETED">Hoàn thành</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddTaskForm(false);
                      setEditingTaskId(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}

            <div className="p-4 border-b border-slate-100">
              <FilterBar
                className=""
                searchValue={taskSearch}
                onSearchChange={setTaskSearch}
                searchPlaceholder="Tìm người chủ trì, nội dung đầu việc, sản phẩm đầu ra..."
                selects={[
                  {
                    id: "six-clear-status",
                    ariaLabel: "Lọc theo tiến độ nhiệm vụ",
                    value: taskFilterStatus,
                    onChange: setTaskFilterStatus,
                    options: [
                      { value: "ALL", label: "Tất cả tiến độ" },
                      { value: "ON_TRACK", label: "Đúng tiến độ" },
                      { value: "AT_RISK", label: "Cần đôn đốc" },
                      { value: "COMPLETED", label: "Đã hoàn thành" },
                    ],
                  },
                ]}
                resultCount={filteredSixClearTasks.length}
                totalCount={allSixClearTasks.length}
                onReset={() => {
                  setTaskSearch("");
                  setTaskFilterStatus("ALL");
                }}
              />
            </div>

            {filteredSixClearTasks.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                {allSixClearTasks.length === 0
                  ? "Chưa có danh mục nhiệm vụ điều hành trong học kỳ này."
                  : "Không có nhiệm vụ nào khớp với điều kiện lọc hiện tại."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Người chủ trì</th>
                      <th className="py-3 px-4">Nội dung công việc</th>
                      <th className="py-3 px-4">Hạn hoàn thành</th>
                      <th className="py-3 px-4">Phối hợp</th>
                      <th className="py-3 px-4">Sản phẩm đầu ra</th>
                      <th className="py-3 px-4">Cấp phê duyệt</th>
                      <th className="py-3 px-4 text-right">Tiến độ</th>
                      {canBghApprove && (
                        <th className="py-3 px-4 text-right bg-[#EEF7FF] text-[#0369A1] font-bold border-l border-[#DBEAFE]">
                          Vùng thao tác
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13px]">
                    {filteredSixClearTasks.map((t: any) => {
                      const isConfirmDel = confirmDeleteTaskId === t.task_id;
                      return (
                        <tr key={t.task_id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4 font-semibold text-slate-900">{t.clear_person}</td>
                          <td className="py-3.5 px-4 text-slate-700">{t.clear_work}</td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                            {String(t.clear_deadline).slice(0, 10)}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{t.clear_responsibility}</td>
                          <td className="py-3.5 px-4 text-slate-700">{t.clear_deliverable}</td>
                          <td className="py-3.5 px-4 text-slate-600">{t.clear_authority}</td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <StatusBadge code={t.status} customLabel={`${t.progress_pct}%`} />
                          </td>
                          {canBghApprove && (
                            <td className="py-3.5 px-4 text-right whitespace-nowrap bg-[#F8FBFF]/60 border-l border-slate-100">
                              {isConfirmDel ? (
                                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5]">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const tid = t.task_id;
                                      setConfirmDeleteTaskId(null);
                                      setOptimisticDeletedTaskIds((prev) => ({ ...prev, [tid]: true }));
                                      notify("Đã xóa nhiệm vụ khỏi bảng theo dõi 6 rõ.");
                                      try {
                                        await api.request(`/bi/six-clear-tasks/${tid}`, { method: "DELETE" });
                                        void onRefresh().finally(() => {
                                          setOptimisticDeletedTaskIds((prev) => {
                                            const next = { ...prev };
                                            delete next[tid];
                                            return next;
                                          });
                                        });
                                      } catch (err: any) {
                                        setOptimisticDeletedTaskIds((prev) => {
                                          const next = { ...prev };
                                          delete next[tid];
                                          return next;
                                        });
                                        notify(err.message, true);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Xác nhận
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTaskId(null)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowAddTaskForm(false);
                                      setConfirmDeleteTaskId(null);
                                      setEditingTaskId(t.task_id);
                                      setTaskDraft({
                                        clearPerson: t.clear_person || "",
                                        clearWork: t.clear_work || "",
                                        clearDeadline: String(t.clear_deadline || "2026-12-31").slice(0, 10),
                                        clearResponsibility: t.clear_responsibility || "",
                                        clearDeliverable: t.clear_deliverable || "",
                                        clearAuthority: t.clear_authority || "",
                                        progressPct: String(t.progress_pct ?? 0),
                                        status: t.status || "ON_TRACK",
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Sửa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTaskId(t.task_id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Xóa
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}

type AcademicSubTab = "CLASSES" | "GRADEBOOK" | "TIMETABLE" | "TRANSCRIPTS" | "ROSTER" | "TEACHERS";

interface EditingScoreDraft {
  tx1: string;
  tx2: string;
  tx3: string;
  tx4: string;
  midterm_score: string;
  final_score: string;
  teacher_comment: string;
}

export function SisGradebookTranscriptPanel({
  sisData,
  gradebookData,
  transcripts,
  onRefresh,
  notify,
}: {
  sisData: any;
  gradebookData: any;
  transcripts: any[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const role = profile?.primary_role || "";
  const userId = profile?.sub || "";

  const isClerkOnly = role === "CLERK_SEAL";
  const canEnrollStudent = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(role);
  const canViewStaffDirectory = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HEAD_OF_DEPT"].includes(role);
  const canManageStaff = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(role);
  const canGenerateTranscripts = ["PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HOMEROOM_TEACHER"].includes(role);
  const canLockTerm = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canSignStep3 = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canSignStep4 = ["CLERK_SEAL", "PRINCIPAL"].includes(role);
  const canAmendTranscript = role === "PRINCIPAL";

  // ABAC chính xác đến từng Lớp - Môn được phân công và từng Lớp chủ nhiệm của giáo viên đang đăng nhập
  const myAssignedClassSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const a of sisData?.teachingAssignments || []) {
      if (a.teacher_id === userId) {
        set.add(`${a.class_id}:${a.subject_code}`);
      }
    }
    return set;
  }, [sisData?.teachingAssignments, userId]);

  const myHomeroomClassIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of sisData?.classes || []) {
      if (c.homeroom_teacher_id === userId) {
        set.add(c.class_id);
      }
    }
    return set;
  }, [sisData?.classes, userId]);

  const hasAnyTeacherRow = useMemo(
    () => (gradebookData?.entries || []).some((g: any) => myAssignedClassSubjects.has(`${g.class_id}:${g.subject_code}`)),
    [gradebookData?.entries, myAssignedClassSubjects]
  );

  const [optimisticScoreRows, setOptimisticScoreRows] = useState<Record<string, any>>({});
  const [handledProposalIds, setHandledProposalIds] = useState<Record<string, boolean>>({});
  const [optimisticUnlockEntryIds, setOptimisticUnlockEntryIds] = useState<Record<string, boolean>>({});
  const [optimisticTranscriptStatus, setOptimisticTranscriptStatus] = useState<Record<string, string>>({});

  // Chỉ hiển thị điểm đề xuất thuộc đúng lớp - môn giáo viên đó phụ trách
  const myPendingProposals = useMemo(
    () =>
      (gradebookData?.proposedScores || []).filter(
        (p: any) =>
          p.status === "PENDING_TEACHER" &&
          !handledProposalIds[p.proposal_id] &&
          myAssignedClassSubjects.has(`${p.class_id}:${p.subject_code}`)
      ),
    [gradebookData?.proposedScores, handledProposalIds, myAssignedClassSubjects]
  );

  const openTranscriptsCount = (transcripts || []).filter((t: any) => {
    if (isClerkOnly) return t.status === "PRINCIPAL_SIGNED";
    return t.status !== "ISSUED_LOCKED" && t.status !== "SUPERSEDED";
  }).length;

  const allowedTabs = useMemo(() => {
    if (isClerkOnly) {
      return [{ id: "TRANSCRIPTS" as AcademicSubTab, label: "Đóng dấu Học bạ số", badge: openTranscriptsCount }];
    }
    const base: Array<{ id: AcademicSubTab; label: string; badge?: number }> = [
      { id: "CLASSES", label: `Quản lý lớp học (${sisData?.classes?.length || 0})` },
      { id: "GRADEBOOK", label: "Sổ điểm môn học", badge: myPendingProposals.length },
      { id: "TIMETABLE", label: `Thời khóa biểu (${sisData?.timetable?.length || 0})` },
      { id: "TRANSCRIPTS", label: "Ký số Học bạ (4 bước)", badge: openTranscriptsCount },
      { id: "ROSTER", label: `Danh sách Học sinh (${sisData?.students?.length || 0})` },
    ];
    if (canViewStaffDirectory) {
      base.push({ id: "TEACHERS", label: `Danh sách Giáo viên (${sisData?.staff?.length || 0})` });
    }
    return base;
  }, [
    isClerkOnly,
    myPendingProposals.length,
    openTranscriptsCount,
    sisData?.timetable?.length,
    sisData?.students?.length,
    sisData?.staff?.length,
    canViewStaffDirectory,
  ]);

  const [subTab, setSubTab] = useState<AcademicSubTab>(allowedTabs[0].id);

  // Filter Sổ điểm, Học bạ & Hồ sơ học sinh
  const [gbSearch, setGbSearch] = useState("");
  const [filterClassId, setFilterClassId] = useState<string>("");
  const [filterSubject, setFilterSubject] = useState<string>("");
  const [filterLockStatus, setFilterLockStatus] = useState<string>("ALL");

  const [trSearch, setTrSearch] = useState("");
  const [trFilterClassId, setTrFilterClassId] = useState("ALL");
  const [trFilterStatus, setTrFilterStatus] = useState("ALL");

  // State sửa toàn bộ các cột điểm trên dòng đang chọn
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState<EditingScoreDraft>({
    tx1: "",
    tx2: "",
    tx3: "",
    tx4: "",
    midterm_score: "",
    final_score: "",
    teacher_comment: "",
  });

  useEffect(() => {
    if (!allowedTabs.some((t) => t.id === subTab)) {
      setSubTab(allowedTabs[0].id);
    }
  }, [allowedTabs, subTab]);

  const filteredGradebookEntries = useMemo(() => {
    return (gradebookData?.entries || [])
      .map((raw: any) => (optimisticScoreRows[raw.entry_id] ? { ...raw, ...optimisticScoreRows[raw.entry_id] } : raw))
      .filter((g: any) => {
        if (filterClassId && g.class_id !== filterClassId) return false;
        if (filterSubject && g.subject_code !== filterSubject) return false;
        if (filterLockStatus === "OPEN" && g.lock_status !== "OPEN") return false;
        if (filterLockStatus === "LOCKED" && g.lock_status === "OPEN") return false;
        if (filterLockStatus === "MY_SUBJECTS" && !myAssignedClassSubjects.has(`${g.class_id}:${g.subject_code}`)) {
          return false;
        }
        return matchesVietnameseSearch(
          [g.student_name, g.moet_student_code, SUBJECT_NAMES[g.subject_code], g.teacher_comment],
          gbSearch
        );
      });
  }, [gradebookData?.entries, optimisticScoreRows, filterClassId, filterSubject, filterLockStatus, gbSearch, myAssignedClassSubjects]);

  const filteredTranscripts = useMemo(() => {
    return (transcripts || [])
      .map((t: any) =>
        optimisticTranscriptStatus[t.transcript_id]
          ? { ...t, status: optimisticTranscriptStatus[t.transcript_id] }
          : t
      )
      .filter((t: any) => {
        if (trFilterClassId !== "ALL" && t.class_id !== trFilterClassId) return false;
        if (trFilterStatus !== "ALL" && t.status !== trFilterStatus) return false;
        return matchesVietnameseSearch(
          [t.student_name, t.moet_student_code, t.class_name, `v${t.version_no}`, t.amendment_reason],
          trSearch
        );
      });
  }, [transcripts, optimisticTranscriptStatus, trFilterClassId, trFilterStatus, trSearch]);

  const startEditingRow = (g: any) => {
    setEditingEntryId(g.entry_id);
    setScoreDraft({
      tx1: g.tx1 !== null && g.tx1 !== undefined ? String(g.tx1) : "",
      tx2: g.tx2 !== null && g.tx2 !== undefined ? String(g.tx2) : "",
      tx3: g.tx3 !== null && g.tx3 !== undefined ? String(g.tx3) : "",
      tx4: g.tx4 !== null && g.tx4 !== undefined ? String(g.tx4) : "",
      midterm_score: g.midterm_score !== null && g.midterm_score !== undefined ? String(g.midterm_score) : "",
      final_score: g.final_score !== null && g.final_score !== undefined ? String(g.final_score) : "",
      teacher_comment: g.teacher_comment || "",
    });
  };

  const parseOptionalScore = (raw: string, label: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const val = Number(trimmed);
    if (Number.isNaN(val) || val < 0 || val > 10) {
      throw new Error(`Điểm cột ${label} phải là số từ 0.0 đến 10.0 (hoặc để trống).`);
    }
    return val;
  };

  const handleSaveScore = async (entryId: string) => {
    try {
      const payload = {
        tx1: parseOptionalScore(scoreDraft.tx1, "TX1"),
        tx2: parseOptionalScore(scoreDraft.tx2, "TX2"),
        tx3: parseOptionalScore(scoreDraft.tx3, "TX3"),
        tx4: parseOptionalScore(scoreDraft.tx4, "TX4"),
        midterm_score: parseOptionalScore(scoreDraft.midterm_score, "Giữa kỳ"),
        final_score: parseOptionalScore(scoreDraft.final_score, "Cuối kỳ"),
        teacher_comment: scoreDraft.teacher_comment.trim() || null,
        reason: "Giáo viên bộ môn cập nhật điểm đánh giá và nhận xét môn học theo TT 22/2021",
      };

      setOptimisticScoreRows((prev) => ({
        ...prev,
        [entryId]: {
          tx1: payload.tx1,
          tx2: payload.tx2,
          tx3: payload.tx3,
          tx4: payload.tx4,
          midterm_score: payload.midterm_score,
          final_score: payload.final_score,
          teacher_comment: payload.teacher_comment,
        },
      }));
      setEditingEntryId(null);
      notify("Đã lưu điểm, tự động tính lại điểm trung bình môn (TT 22) và ghi nhật ký kiểm toán WORM.");

      await api.request(`/gradebook/entries/${entryId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      void onRefresh().finally(() => {
        setOptimisticScoreRows((prev) => {
          const next = { ...prev };
          delete next[entryId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticScoreRows((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleRequestUnlock = async (entryId: string) => {
    setOptimisticUnlockEntryIds((prev) => ({ ...prev, [entryId]: true }));
    notify("Đã gửi Phiếu đề nghị mở khóa sửa điểm trình Ban Giám hiệu phê duyệt.");
    try {
      await api.request(`/gradebook/entries/${entryId}/unlock-requests`, {
        method: "POST",
        body: JSON.stringify({
          reason: "Đề nghị Ban Giám hiệu mở khóa dòng điểm để cập nhật kết quả chấm phúc khảo / bổ sung điểm.",
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticUnlockEntryIds((prev) => {
          const next = { ...prev };
          delete next[entryId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticUnlockEntryIds((prev) => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleLockClassTerm = async (classId: string) => {
    notify("Đã khóa sổ điểm học kỳ của lớp. Mọi chỉnh sửa sau thời điểm này bắt buộc qua phiếu xin mở khóa.");
    try {
      await api.request(`/gradebook/classes/${classId}/lock`, { method: "POST" });
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  const handleAcceptProposed = async (proposalId: string) => {
    setHandledProposalIds((prev) => ({ ...prev, [proposalId]: true }));
    notify("Đã chuyển Điểm đề xuất vào Sổ điểm chính thức và tính lại điểm trung bình kỳ.");
    try {
      await api.request(`/gradebook/proposed/${proposalId}/accept`, { method: "POST" });
      void onRefresh().finally(() => {
        setHandledProposalIds((prev) => {
          const next = { ...prev };
          delete next[proposalId];
          return next;
        });
      });
    } catch (err: any) {
      setHandledProposalIds((prev) => {
        const next = { ...prev };
        delete next[proposalId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleRejectProposed = async (proposalId: string) => {
    setHandledProposalIds((prev) => ({ ...prev, [proposalId]: true }));
    notify("Đã từ chối Điểm đề xuất này khỏi hộp thư chờ.");
    try {
      await api.request(`/gradebook/proposed/${proposalId}/reject`, { method: "POST" });
      void onRefresh().finally(() => {
        setHandledProposalIds((prev) => {
          const next = { ...prev };
          delete next[proposalId];
          return next;
        });
      });
    } catch (err: any) {
      setHandledProposalIds((prev) => {
        const next = { ...prev };
        delete next[proposalId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleGenerateTranscripts = async () => {
    const targetClassId =
      (role === "HOMEROOM_TEACHER" && Array.from(myHomeroomClassIds)[0]) ||
      filterClassId ||
      sisData?.classes?.[0]?.class_id;
    if (!targetClassId) {
      notify("Chưa tìm thấy lớp học để khởi tạo gói Học bạ số.", true);
      return;
    }
    try {
      const res = await api.request("/transcripts/generate", {
        method: "POST",
        body: JSON.stringify({ classId: targetClassId }),
      });
      if (res.generatedCount > 0) {
        notify(`Đã khởi tạo ${res.generatedCount} gói Học bạ số mới từ dữ liệu Sổ điểm chờ ký Bước 1!`);
      } else {
        notify("Tất cả học sinh đang theo học của lớp đã có gói Học bạ số hoạt động trong năm học này.");
      }
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  const handleSignStep = async (transcriptId: string, stepOrder: 1 | 2 | 3 | 4, subjectCode?: string) => {
    if (stepOrder >= 2) {
      const nextStatusMap: Record<number, string> = {
        2: "HOMEROOM_SIGNED",
        3: "PRINCIPAL_SIGNED",
        4: "ISSUED_LOCKED",
      };
      setOptimisticTranscriptStatus((prev) => ({ ...prev, [transcriptId]: nextStatusMap[stepOrder] }));
    }
    notify(
      `Đã ký số Học bạ bước ${stepOrder}${subjectCode ? ` (${SUBJECT_NAMES[subjectCode] || subjectCode})` : ""}.`
    );
    try {
      await api.request(`/transcripts/${transcriptId}/sign-step`, {
        method: "POST",
        body: JSON.stringify({ stepOrder, subjectCode }),
      });
      void onRefresh().finally(() => {
        setOptimisticTranscriptStatus((prev) => {
          const next = { ...prev };
          delete next[transcriptId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticTranscriptStatus((prev) => {
        const next = { ...prev };
        delete next[transcriptId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleAmend = async (transcriptId: string) => {
    setOptimisticTranscriptStatus((prev) => ({ ...prev, [transcriptId]: "SUPERSEDED" }));
    notify("Đang lưu trữ nguyên vẹn bản cũ và mở phiên bản đính chính mới chờ ký lại từ bước 1...");
    try {
      await api.request(`/transcripts/${transcriptId}/amend`, {
        method: "POST",
        body: JSON.stringify({
          reason: "Biên bản phúc khảo số 12/BB-CVA: Điều chỉnh điểm tổng kết và phát hành bản đính chính hợp pháp",
        }),
      });
      notify("Đã lưu trữ nguyên vẹn bản cũ và mở phiên bản đính chính mới chờ ký lại từ bước 1.");
      void onRefresh().finally(() => {
        setOptimisticTranscriptStatus((prev) => {
          const next = { ...prev };
          delete next[transcriptId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticTranscriptStatus((prev) => {
        const next = { ...prev };
        delete next[transcriptId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const pendingUnlockIdsByEntry = useMemo(() => {
    const set = new Set<string>();
    for (const u of gradebookData?.unlockRequests || []) {
      if (u.status === "PENDING") set.add(u.entry_id);
    }
    for (const k of Object.keys(optimisticUnlockEntryIds)) {
      set.add(k);
    }
    return set;
  }, [gradebookData?.unlockRequests, optimisticUnlockEntryIds]);

  return (
    <div>
      <PageHeader
        title={isClerkOnly ? "Đóng dấu Học bạ số nhà trường" : "Học vụ, Sổ điểm & Học bạ số"}
        description={
          isClerkOnly
            ? "Kiểm tra tính toàn vẹn chuỗi chữ ký của giáo viên và Hiệu trưởng trước khi đóng dấu số pháp nhân nhà trường."
            : "Quản lý danh sách học sinh, cập nhật đầy đủ các cột sổ điểm theo Thông tư 22 và ký số Học bạ 4 bước."
        }
      />

      {allowedTabs.length > 1 && (
        <SegmentedTabs<AcademicSubTab> active={subTab} onChange={setSubTab} tabs={allowedTabs} />
      )}

      {!isClerkOnly && subTab === "GRADEBOOK" && (
        <div className="space-y-4">
          {myPendingProposals.length > 0 && (
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-2">
              <div className="text-sm font-semibold text-[#92400E]">
                Hộp thư Điểm đề xuất chờ giáo viên bộ môn xác nhận (từ Khảo thí M4.3 & Bài tập LMS M4.1):
              </div>
              <div className="flex flex-wrap gap-2.5">
                {myPendingProposals.map((p: any) => (
                  <div
                    key={p.proposal_id}
                    className="inline-flex flex-wrap items-center gap-2 bg-white px-3 py-2 rounded-lg border border-[#FDE68A] text-slate-800 text-xs"
                  >
                    <span>
                      <strong>{p.student_name}</strong> · {SUBJECT_NAMES[p.subject_code] || p.subject_code} (
                      {p.target_column.toUpperCase()}):{" "}
                      <strong className="font-mono text-sm text-[#0284C7]">{p.proposed_score}</strong>
                      {p.exam_title && <span className="text-slate-500 ml-1">· {p.exam_title}</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAcceptProposed(p.proposal_id)}
                      className="px-3 py-1 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white font-bold cursor-pointer"
                    >
                      Duyệt vào sổ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectProposed(p.proposal_id)}
                      className="px-2.5 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] font-bold cursor-pointer"
                    >
                      Bỏ qua
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <SectionCard
            title="Bảng điểm học kỳ (Thông tư 22/2021/TT-BGDĐT)"
            subtitle="Nút cập nhật điểm chỉ hiển thị trên đúng lớp và môn học tài khoản của bạn được phân công giảng dạy"
            moduleTag="M3.2"
            noPadding
            headerRight={
              canLockTerm && (sisData?.classes?.[0]?.class_id || filterClassId) ? (
                <button
                  type="button"
                  onClick={() => handleLockClassTerm(filterClassId || sisData.classes[0].class_id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#F59E0B] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Khóa sổ kỳ
                </button>
              ) : undefined
            }
          >
            <div className="p-4 border-b border-slate-100">
              <FilterBar
                className=""
                searchValue={gbSearch}
                onSearchChange={setGbSearch}
                searchPlaceholder="Tìm họ tên, mã học sinh, nhận xét môn học..."
                selects={[
                  {
                    id: "gb-class",
                    ariaLabel: "Lọc theo lớp học",
                    value: filterClassId,
                    onChange: setFilterClassId,
                    options: [
                      { value: "", label: "Tất cả lớp" },
                      ...(sisData?.classes || []).map((c: any) => ({
                        value: c.class_id,
                        label: `Lớp ${c.class_name}`,
                      })),
                    ],
                  },
                  {
                    id: "gb-subject",
                    ariaLabel: "Lọc theo môn học",
                    value: filterSubject,
                    onChange: setFilterSubject,
                    options: [
                      { value: "", label: "Tất cả môn học" },
                      { value: "TOAN", label: "Toán học" },
                      { value: "NGU_VAN", label: "Ngữ văn" },
                      { value: "TIN_AI", label: "Tin học & AI" },
                      { value: "TIENG_ANH", label: "Tiếng Anh" },
                      { value: "VAT_LY", label: "Vật lí" },
                    ],
                  },
                  {
                    id: "gb-lock",
                    ariaLabel: "Lọc theo trạng thái sổ điểm",
                    value: filterLockStatus,
                    onChange: setFilterLockStatus,
                    options: [
                      { value: "ALL", label: "Tất cả trạng thái sổ" },
                      ...(hasAnyTeacherRow ? [{ value: "MY_SUBJECTS", label: "Lớp - Môn tôi dạy" }] : []),
                      { value: "OPEN", label: "Đang mở nhập điểm" },
                      { value: "LOCKED", label: "Đã khóa sổ" },
                    ],
                  },
                ]}
                resultCount={filteredGradebookEntries.length}
                totalCount={(gradebookData?.entries || []).length}
                onReset={() => {
                  setGbSearch("");
                  setFilterClassId("");
                  setFilterSubject("");
                  setFilterLockStatus("ALL");
                }}
              />
            </div>

            {filteredGradebookEntries.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">Chưa có dòng dữ liệu sổ điểm phù hợp bộ lọc hiện tại.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Mã học sinh</th>
                      <th className="py-3 px-4">Họ và tên</th>
                      <th className="py-3 px-3">Môn học</th>
                      <th className="py-3 px-2 text-center">TX1</th>
                      <th className="py-3 px-2 text-center">TX2</th>
                      <th className="py-3 px-2 text-center">TX3</th>
                      <th className="py-3 px-2 text-center">TX4</th>
                      <th className="py-3 px-2 text-center">Giữa kỳ</th>
                      <th className="py-3 px-2 text-center">Cuối kỳ</th>
                      <th className="py-3 px-3 text-center">ĐTB kỳ</th>
                      <th className="py-3 px-4">Nhận xét</th>
                      {hasAnyTeacherRow && (
                        <th className="py-3 px-4 text-right bg-[#EEF7FF] text-[#0369A1] font-bold border-l border-[#DBEAFE]">
                          Vùng thao tác
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13px]">
                    {filteredGradebookEntries.map((g: any) => {
                      const isMySubjectRow = myAssignedClassSubjects.has(`${g.class_id}:${g.subject_code}`);
                      const canEditThisRow = g.lock_status === "OPEN" && isMySubjectRow;
                      const isEditing = canEditThisRow && editingEntryId === g.entry_id;
                      const hasPendingUnlock = pendingUnlockIdsByEntry.has(g.entry_id);

                      const renderScoreCell = (field: keyof Omit<EditingScoreDraft, "teacher_comment">, rawVal: any) =>
                        isEditing ? (
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            value={scoreDraft[field]}
                            onChange={(e) => setScoreDraft((prev) => ({ ...prev, [field]: e.target.value }))}
                            placeholder="—"
                            className="w-14 px-1.5 py-1 border border-[#3898EC] rounded-md text-center font-mono text-xs bg-white"
                          />
                        ) : (
                          <span>{rawVal ?? "—"}</span>
                        );

                      return (
                        <tr key={g.entry_id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 font-mono text-xs text-slate-500">{g.moet_student_code}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {g.student_name}
                            {g.lock_status !== "OPEN" && (
                              <span className="ml-1.5 inline-block align-middle">
                                <StatusBadge code={g.lock_status} />
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-medium text-[#0284C7]">
                            {SUBJECT_NAMES[g.subject_code] || g.subject_code}
                          </td>
                          <td className="py-3 px-2 text-center font-mono">{renderScoreCell("tx1", g.tx1)}</td>
                          <td className="py-3 px-2 text-center font-mono">{renderScoreCell("tx2", g.tx2)}</td>
                          <td className="py-3 px-2 text-center font-mono">{renderScoreCell("tx3", g.tx3)}</td>
                          <td className="py-3 px-2 text-center font-mono">{renderScoreCell("tx4", g.tx4)}</td>
                          <td className="py-3 px-2 text-center font-mono">
                            {renderScoreCell("midterm_score", g.midterm_score)}
                          </td>
                          <td className="py-3 px-2 text-center font-mono">
                            {renderScoreCell("final_score", g.final_score)}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-[#065F46]">
                            {g.semester_avg ?? "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs">
                            {isEditing ? (
                              <input
                                type="text"
                                value={scoreDraft.teacher_comment}
                                onChange={(e) =>
                                  setScoreDraft((prev) => ({ ...prev, teacher_comment: e.target.value }))
                                }
                                placeholder="Nhập nhận xét môn học..."
                                className="w-48 px-2 py-1 border border-[#3898EC] rounded-md text-xs bg-white"
                              />
                            ) : (
                              <span className="block truncate">{g.teacher_comment || "—"}</span>
                            )}
                          </td>
                          {hasAnyTeacherRow && (
                            <td className="py-3 px-4 text-right whitespace-nowrap bg-[#F8FBFF]/60 border-l border-slate-100">
                              {canEditThisRow ? (
                                isEditing ? (
                                  <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7]">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveScore(g.entry_id)}
                                      className="px-3 py-1 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                                    >
                                      Lưu điểm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingEntryId(null)}
                                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                                    <button
                                      type="button"
                                      onClick={() => startEditingRow(g)}
                                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-xs font-bold text-[#0369A1] cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      Cập nhật điểm
                                    </button>
                                  </div>
                                )
                              ) : isMySubjectRow && g.lock_status !== "OPEN" ? (
                                hasPendingUnlock ? (
                                  <span className="text-xs text-amber-800 font-bold">Đang chờ BGH mở khóa</span>
                                ) : (
                                  <div className="inline-flex items-center p-1 rounded-xl bg-[#FFFBEB] border border-[#FCD34D]">
                                    <button
                                      type="button"
                                      onClick={() => handleRequestUnlock(g.entry_id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F59E0B] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold cursor-pointer"
                                    >
                                      <Unlock className="w-3 h-3" />
                                      Xin mở khóa
                                    </button>
                                  </div>
                                )
                              ) : null}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === "TRANSCRIPTS" && (
        <SectionCard
          title="Quy trình ký số Học bạ điện tử 4 chủ thể"
          subtitle="Mỗi tài khoản chỉ nhìn thấy nút ký tại đúng bước và đúng môn/lớp thuộc trách nhiệm pháp lý của mình"
          moduleTag="M3.3"
          headerRight={
            canGenerateTranscripts ? (
              <button
                type="button"
                onClick={handleGenerateTranscripts}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Khởi tạo Học bạ từ Sổ điểm
              </button>
            ) : undefined
          }
        >
          <FilterBar
            searchValue={trSearch}
            onSearchChange={setTrSearch}
            searchPlaceholder="Tìm họ tên học sinh, mã định danh, phiên bản..."
            selects={[
              {
                id: "tr-class",
                ariaLabel: "Lọc theo lớp học",
                value: trFilterClassId,
                onChange: setTrFilterClassId,
                options: [
                  { value: "ALL", label: "Tất cả lớp học" },
                  ...(sisData?.classes || []).map((c: any) => ({
                    value: c.class_id,
                    label: `Lớp ${c.class_name}`,
                  })),
                ],
              },
              {
                id: "tr-status",
                ariaLabel: "Lọc theo bước ký số Học bạ",
                value: trFilterStatus,
                onChange: setTrFilterStatus,
                options: [
                  { value: "ALL", label: "Tất cả bước ký số" },
                  { value: "SUBJECT_SIGNING", label: "Bước 1: Chờ GV bộ môn ký" },
                  { value: "SUBJECT_SIGNED", label: "Bước 2: Chờ GVCN ký xác nhận" },
                  { value: "HOMEROOM_SIGNED", label: "Bước 3: Chờ Hiệu trưởng duyệt" },
                  { value: "PRINCIPAL_SIGNED", label: "Bước 4: Chờ đóng dấu nhà trường" },
                  { value: "ISSUED_LOCKED", label: "Đã đóng dấu phát hành" },
                  { value: "SUPERSEDED", label: "Bản cũ (đã đính chính)" },
                ],
              },
            ]}
            resultCount={filteredTranscripts.length}
            totalCount={(transcripts || []).length}
            onReset={() => {
              setTrSearch("");
              setTrFilterClassId("ALL");
              setTrFilterStatus("ALL");
            }}
          />

          {filteredTranscripts.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              {(transcripts || []).length === 0
                ? 'Chưa có gói Học bạ số nào trong năm học này. Bấm "Khởi tạo Học bạ từ Sổ điểm" để kết xuất gói XML/PDF chờ ký.'
                : "Không có gói Học bạ số nào khớp với điều kiện lọc hiện tại."}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTranscripts.map((t: any) => {
                const signedSubjects = new Set(
                  (t.signatures || []).filter((s: any) => s.step_order === 1).map((s: any) => s.subject_code)
                );
                const classAssignedSubjects = (sisData?.teachingAssignments || [])
                  .filter((a: any) => a.class_id === t.class_id)
                  .map((a: any) => a.subject_code);
                const candidateSubjects: string[] =
                  classAssignedSubjects.length > 0
                    ? Array.from(new Set<string>(classAssignedSubjects))
                    : ["TOAN", "NGU_VAN", "TIN_AI"];

                const mySignableSubjectsStep1 = ["SUBJECT_SIGNING", "DRAFT_VALIDATED"].includes(t.status)
                  ? candidateSubjects.filter(
                      (sub) => !signedSubjects.has(sub) && myAssignedClassSubjects.has(`${t.class_id}:${sub}`)
                    )
                  : [];

                const step1AllDone =
                  !["SUBJECT_SIGNING", "DRAFT_VALIDATED"].includes(t.status) || signedSubjects.has("ALL_SUBJECTS");
                const canSignThisClassStep2 = t.status === "SUBJECT_SIGNED" && myHomeroomClassIds.has(t.class_id);
                const step2Done = (t.signatures || []).some((s: any) => s.step_order === 2);
                const step3Done = (t.signatures || []).some((s: any) => s.step_order === 3);
                const step4Done = t.status === "ISSUED_LOCKED";

                return (
                  <div
                    key={t.transcript_id}
                    className={`p-5 rounded-xl border ${
                      t.status === "SUPERSEDED"
                        ? "border-slate-200 bg-slate-50 opacity-75"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <FileSignature className="w-4 h-4 text-[#0284C7]" />
                          <span className="font-bold text-base text-slate-900">{t.student_name}</span>
                          <span className="text-xs text-slate-500">
                            Lớp {t.class_name} · Phiên bản v{t.version_no}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-1">
                          Mã học sinh: {t.moet_student_code}
                          {t.tsa_timestamp && ` · Đóng dấu lúc ${new Date(t.tsa_timestamp).toLocaleString("vi-VN")}`}
                        </div>
                      </div>
                      <StatusBadge code={t.status} />
                    </div>

                    {t.amendment_reason && (
                      <div className="mt-3 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
                        <strong>Lý do phát hành bản đính chính:</strong> {t.amendment_reason}
                      </div>
                    )}

                    <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                      <div
                        className={`p-3.5 rounded-xl border ${
                          mySignableSubjectsStep1.length > 0
                            ? "bg-[#EEF7FF] border border-[#3898EC]"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>Bước 1 · GV bộ môn</span>
                          {step1AllDone && <Check className="w-4 h-4 text-[#065F46]" />}
                        </div>
                        <div className="text-slate-600 mt-1">
                          Đã ký:{" "}
                          {signedSubjects.has("ALL_SUBJECTS")
                            ? "Đủ các môn"
                            : Array.from(signedSubjects)
                                .map((c: any) => SUBJECT_NAMES[c] || c)
                                .join(", ") || "Chưa ký"}
                        </div>
                        {mySignableSubjectsStep1.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {mySignableSubjectsStep1.map((sub) => (
                              <button
                                key={sub}
                                type="button"
                                onClick={() => handleSignStep(t.transcript_id, 1, sub)}
                                className="px-3 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white font-bold cursor-pointer"
                              >
                                Ký {SUBJECT_NAMES[sub] || sub}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div
                        className={`p-3.5 rounded-xl border ${
                          canSignThisClassStep2
                            ? "bg-[#EEF7FF] border border-[#3898EC]"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>Bước 2 · GV chủ nhiệm</span>
                          {step2Done && <Check className="w-4 h-4 text-[#065F46]" />}
                        </div>
                        <div className="text-slate-600 mt-1">
                          {step2Done ? "Đã xác nhận tổng hợp lớp" : "Chờ hoàn tất Bước 1"}
                        </div>
                        {canSignThisClassStep2 && (
                          <button
                            type="button"
                            onClick={() => handleSignStep(t.transcript_id, 2)}
                            className="mt-2.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white font-bold cursor-pointer"
                          >
                            GVCN ký xác nhận
                          </button>
                        )}
                      </div>

                      <div
                        className={`p-3.5 rounded-xl border ${
                          canSignStep3 && t.status === "HOMEROOM_SIGNED"
                            ? "bg-[#EEF7FF] border border-[#3898EC]"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>Bước 3 · Hiệu trưởng</span>
                          {step3Done && <Check className="w-4 h-4 text-[#065F46]" />}
                        </div>
                        <div className="text-slate-600 mt-1">
                          {step3Done ? "Đã ký duyệt lãnh đạo" : "Chờ hoàn tất Bước 2"}
                        </div>
                        {canSignStep3 && t.status === "HOMEROOM_SIGNED" && (
                          <button
                            type="button"
                            onClick={() => handleSignStep(t.transcript_id, 3)}
                            className="mt-2.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white font-bold cursor-pointer"
                          >
                            Hiệu trưởng ký duyệt
                          </button>
                        )}
                      </div>

                      <div
                        className={`p-3.5 rounded-xl border ${
                          canSignStep4 && t.status === "PRINCIPAL_SIGNED"
                            ? "bg-[#ECFDF5] border border-[#10B981]"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>Bước 4 · Đóng dấu trường</span>
                          {step4Done && <Check className="w-4 h-4 text-[#065F46]" />}
                        </div>
                        <div className="text-slate-600 mt-1">
                          {step4Done ? "Đã khóa sổ & đóng dấu TSA" : "Chờ hoàn tất Bước 3"}
                        </div>
                        {canSignStep4 && t.status === "PRINCIPAL_SIGNED" && (
                          <button
                            type="button"
                            onClick={() => handleSignStep(t.transcript_id, 4)}
                            className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white font-bold cursor-pointer"
                          >
                            <Stamp className="w-3.5 h-3.5" />
                            Đóng dấu nhà trường
                          </button>
                        )}
                        {canAmendTranscript && step4Done && (
                          <button
                            type="button"
                            onClick={() => handleAmend(t.transcript_id)}
                            className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] font-bold cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Lập phụ lục đính chính v{Number(t.version_no) + 1}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {!isClerkOnly && subTab === "CLASSES" && (
        <ClassManagementPanel
          sisData={sisData}
          gradebookData={gradebookData}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {!isClerkOnly && subTab === "TIMETABLE" && (
        <ClassTimetableView
          sisData={sisData}
          canEdit={["PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(role)}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {!isClerkOnly && subTab === "ROSTER" && (
        <SchoolStudentsDirectorySection
          sisData={sisData}
          gradebookData={gradebookData}
          canEnrollStudent={canEnrollStudent}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {!isClerkOnly && subTab === "TEACHERS" && canViewStaffDirectory && (
        <SchoolTeachersDirectorySection
          sisData={sisData}
          canManageStaff={canManageStaff}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}
    </div>
  );
}
