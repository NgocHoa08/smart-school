import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Award,
  Building2,
  Check,
  GraduationCap,
  Loader2,
  LogOut,
  PlusCircle,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ModalShell } from "./ui/EnterpriseUi";
import { SegmentedTabs } from "./ui/SharedUi";

export type LifecycleTabMode = "TRANSFER" | "PROMOTE" | "GRADUATE";
type TransferSubMode = "INTERNAL_CLASS" | "SYSTEM_SCHOOL" | "EXTERNAL_SCHOOL_DROPOUT";

interface SystemSchoolItem {
  school_id: string;
  moet_school_code: string;
  school_name: string;
  school_level: string;
  isCurrentSchool: boolean;
  terminalGradeLevel: number;
  classes: Array<{
    class_id: string;
    class_name: string;
    grade_level: number;
    room_code?: string;
  }>;
}

function suggestNextClassName(className?: string | null, fromGrade?: number | null): string {
  const raw = String(className || "").trim();
  const grade = Number(fromGrade || 0);
  if (raw && grade > 0 && raw.startsWith(String(grade))) {
    return `${grade + 1}${raw.slice(String(grade).length)}`;
  }
  if (grade > 0) return `${grade + 1}A1`;
  return "11A1";
}

function getLevelLabel(schoolLevel?: string | null, terminalGrade?: number): string {
  switch (String(schoolLevel || "").toUpperCase()) {
    case "PRIMARY":
      return `Tiểu học (Cuối cấp: Khối ${terminalGrade || 5})`;
    case "LOWER_SECONDARY":
      return `THCS (Cuối cấp: Khối ${terminalGrade || 9})`;
    case "UPPER_SECONDARY":
      return `THPT (Cuối cấp: Khối ${terminalGrade || 12})`;
    default:
      return `Phổ thông (Cuối cấp: Khối ${terminalGrade || 12})`;
  }
}

export function StudentLifecycleModal({
  open,
  onClose,
  initialTab = "TRANSFER",
  targetStudents,
  sourceClass,
  allClasses,
  schoolLevel,
  terminalGradeLevel = 12,
  onSuccess,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: LifecycleTabMode;
  targetStudents: any[];
  sourceClass?: any | null;
  allClasses: any[];
  schoolLevel?: string | null;
  terminalGradeLevel?: number;
  onSuccess: () => Promise<void> | void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const { profile } = useAuth();
  const isSingleStudent = targetStudents.length === 1;
  const primaryStudent = targetStudents[0] || null;
  const isAdminOrPrincipal = ["SCHOOL_ADMIN", "PRINCIPAL"].includes(profile?.primary_role || "");

  const [activeTab, setActiveTab] = useState<LifecycleTabMode>(initialTab);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Tab 1: Chuyển lớp / Chuyển trường
  const [transferMode, setTransferMode] = useState<TransferSubMode>("INTERNAL_CLASS");
  const [internalTargetClassId, setInternalTargetClassId] = useState("");
  const [systemSchools, setSystemSchools] = useState<SystemSchoolItem[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [targetSchoolId, setTargetSchoolId] = useState("");
  const [targetSystemClassId, setTargetSystemClassId] = useState("");
  const [externalSchoolName, setExternalSchoolName] = useState("");
  const [transferDecisionNo, setTransferDecisionNo] = useState("");
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [transferReason, setTransferReason] = useState("");

  // Tab 2: Lên lớp năm học mới
  const [promoteUseNewClass, setPromoteUseNewClass] = useState(false);
  const [promoteTargetClassId, setPromoteTargetClassId] = useState("");
  const [promoteNewClassName, setPromoteNewClassName] = useState("");
  const [promoteNewRoomCode, setPromoteNewRoomCode] = useState("");
  const [promoteAcademicYear, setPromoteAcademicYear] = useState("2026-2027");
  const [promoteDecisionNo, setPromoteDecisionNo] = useState("");
  const [promoteReason, setPromoteReason] = useState("");

  // Tab 3: Tốt nghiệp cuối cấp
  const [graduationYear, setGraduationYear] = useState("2025-2026");
  const [graduationRank, setGraduationRank] = useState("GOOD");
  const [graduationDecisionNo, setGraduationDecisionNo] = useState("QĐ-TN/2026");
  const [graduationDate, setGraduationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [graduationNote, setGraduationNote] = useState("");
  const [allowNonTerminalOverride, setAllowNonTerminalOverride] = useState(false);

  const currentClassId = sourceClass?.class_id || primaryStudent?.current_class_id || "";
  const currentClassName = sourceClass?.class_name || primaryStudent?.class_name || "";
  const currentGrade = Number(sourceClass?.grade_level || primaryStudent?.grade_level || 0);
  const nextGrade = currentGrade > 0 ? currentGrade + 1 : 11;

  const otherInternalClasses = useMemo(
    () => allClasses.filter((c) => c.class_id !== currentClassId),
    [allClasses, currentClassId]
  );

  const nextGradeClasses = useMemo(
    () => allClasses.filter((c) => Number(c.grade_level) === nextGrade),
    [allClasses, nextGrade]
  );

  const otherSystemSchools = useMemo(
    () => systemSchools.filter((s) => !s.isCurrentSchool),
    [systemSchools]
  );

  const selectedSystemSchool = useMemo(
    () => otherSystemSchools.find((s) => s.school_id === targetSchoolId) || null,
    [otherSystemSchools, targetSchoolId]
  );

  const selectedStudentsList = useMemo(
    () => targetStudents.filter((s) => selectedIds.includes(s.student_id)),
    [targetStudents, selectedIds]
  );

  const hasTerminalStudent = useMemo(
    () => selectedStudentsList.some((s) => Number(s.grade_level || currentGrade) >= terminalGradeLevel),
    [selectedStudentsList, currentGrade, terminalGradeLevel]
  );

  const hasNonTerminalStudent = useMemo(
    () => selectedStudentsList.some((s) => Number(s.grade_level || currentGrade) < terminalGradeLevel),
    [selectedStudentsList, currentGrade, terminalGradeLevel]
  );

  // Reset state whenever modal opens
  useEffect(() => {
    if (!open) return;
    setActiveTab(isSingleStudent ? initialTab : initialTab === "TRANSFER" ? "PROMOTE" : initialTab);
    setSelectedIds(targetStudents.map((s) => s.student_id));
    setTransferMode("INTERNAL_CLASS");
    setInternalTargetClassId(otherInternalClasses[0]?.class_id || "");
    setExternalSchoolName("");
    setTransferDecisionNo("");
    setTransferReason("");
    setTransferDate(new Date().toISOString().slice(0, 10));

    const suggestedName = suggestNextClassName(currentClassName, currentGrade);
    setPromoteNewClassName(suggestedName);
    setPromoteNewRoomCode(`P.${nextGrade}01`);
    if (nextGradeClasses.length > 0) {
      setPromoteUseNewClass(false);
      setPromoteTargetClassId(nextGradeClasses[0].class_id);
    } else {
      setPromoteUseNewClass(true);
      setPromoteTargetClassId("");
    }
    setPromoteDecisionNo("");
    setPromoteReason("");

    setGraduationYear("2025-2026");
    setGraduationRank("GOOD");
    setGraduationDecisionNo("QĐ-TN/2026");
    setGraduationDate(new Date().toISOString().slice(0, 10));
    setGraduationNote("");
    setAllowNonTerminalOverride(false);
  }, [open, initialTab, targetStudents.length, currentClassId]);

  // Load list of schools in THS-SIMS when switching to SYSTEM_SCHOOL transfer
  useEffect(() => {
    if (!open || activeTab !== "TRANSFER" || transferMode !== "SYSTEM_SCHOOL") return;
    if (systemSchools.length > 0) return;

    let cancelled = false;
    setLoadingSchools(true);
    api
      .request("/sis/system-schools-classes")
      .then((res) => {
        if (cancelled) return;
        const list: SystemSchoolItem[] = res?.schools || [];
        setSystemSchools(list);
        const others = list.filter((s) => !s.isCurrentSchool);
        if (others[0]) {
          setTargetSchoolId(others[0].school_id);
          setTargetSystemClassId(others[0].classes[0]?.class_id || "");
        }
      })
      .catch((err: any) => {
        if (!cancelled) notify(err?.message || "Không tải được danh sách trường trong hệ thống.", true);
      })
      .finally(() => {
        if (!cancelled) setLoadingSchools(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeTab, transferMode, systemSchools.length]);

  useEffect(() => {
    if (!selectedSystemSchool) return;
    if (!selectedSystemSchool.classes.some((c) => c.class_id === targetSystemClassId)) {
      setTargetSystemClassId(selectedSystemSchool.classes[0]?.class_id || "");
    }
  }, [selectedSystemSchool, targetSystemClassId]);

  const toggleStudentSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === targetStudents.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(targetStudents.map((s) => s.student_id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (activeTab === "TRANSFER") {
      if (!primaryStudent) return;
      if (transferMode === "INTERNAL_CLASS" && !internalTargetClassId) {
        notify("Vui lòng chọn lớp mới cần chuyển đến.", true);
        return;
      }
      if (transferMode === "SYSTEM_SCHOOL" && (!targetSchoolId || !targetSystemClassId)) {
        notify("Vui lòng chọn đầy đủ Trường đích trong hệ thống và Lớp tiếp nhận.", true);
        return;
      }
      if (transferMode === "EXTERNAL_SCHOOL_DROPOUT" && !externalSchoolName.trim()) {
        notify("Vui lòng nhập tên trường mới ngoài hệ thống (hoặc lý do nghỉ học).", true);
        return;
      }

      setSubmitting(true);
      try {
        const res = await api.request(`/sis/students/${primaryStudent.student_id}/transfer`, {
          method: "POST",
          body: JSON.stringify({
            mode: transferMode,
            targetClassId: transferMode === "INTERNAL_CLASS" ? internalTargetClassId : targetSystemClassId,
            targetSchoolId: transferMode === "SYSTEM_SCHOOL" ? targetSchoolId : undefined,
            externalSchoolName: transferMode === "EXTERNAL_SCHOOL_DROPOUT" ? externalSchoolName.trim() : undefined,
            decisionNo: transferDecisionNo.trim() || undefined,
            effectiveDate: transferDate,
            reason: transferReason.trim() || undefined,
          }),
        });
        notify(res?.message || "Đã cập nhật chuyển lớp / chuyển trường thành công.");
        await onSuccess();
        onClose();
      } catch (err: any) {
        notify(err?.message || "Không thể xử lý chuyển học sinh.", true);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (activeTab === "PROMOTE") {
      if (selectedIds.length === 0) {
        notify("Vui lòng chọn ít nhất 1 học sinh để xét lên lớp.", true);
        return;
      }
      if (!promoteUseNewClass && !promoteTargetClassId) {
        notify("Vui lòng chọn lớp khối trên hoặc chuyển sang chế độ tạo nhanh lớp mới.", true);
        return;
      }
      if (promoteUseNewClass && !promoteNewClassName.trim()) {
        notify("Vui lòng nhập tên lớp mới ở khối trên (VD: 11A1, 9A2).", true);
        return;
      }

      setSubmitting(true);
      try {
        const res = await api.request("/sis/students/promote", {
          method: "POST",
          body: JSON.stringify({
            studentIds: selectedIds,
            targetClassId: promoteUseNewClass ? undefined : promoteTargetClassId,
            autoCreateClassName: promoteUseNewClass ? promoteNewClassName.trim() : undefined,
            targetRoomCode: promoteUseNewClass ? promoteNewRoomCode.trim() : undefined,
            academicYearName: promoteAcademicYear.trim() || "2026-2027",
            decisionNo: promoteDecisionNo.trim() || undefined,
            reason: promoteReason.trim() || undefined,
          }),
        });
        notify(res?.message || "Đã xét lên lớp thành công.");
        await onSuccess();
        onClose();
      } catch (err: any) {
        notify(err?.message || "Không thể xét lên lớp.", true);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (activeTab === "GRADUATE") {
      if (selectedIds.length === 0) {
        notify("Vui lòng chọn ít nhất 1 học sinh để xét tốt nghiệp.", true);
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.request("/sis/students/graduate", {
          method: "POST",
          body: JSON.stringify({
            studentIds: selectedIds,
            graduationYear: graduationYear.trim() || "2025-2026",
            graduationRank,
            decisionNo: graduationDecisionNo.trim() || undefined,
            effectiveDate: graduationDate,
            note: graduationNote.trim() || undefined,
            allowNonTerminalOverride,
          }),
        });
        notify(res?.message || "Đã xét tốt nghiệp cuối cấp thành công.");
        await onSuccess();
        onClose();
      } catch (err: any) {
        notify(err?.message || "Không thể xét tốt nghiệp.", true);
      } finally {
        setSubmitting(false);
      }
    }
  };

  const tabs: Array<{ id: LifecycleTabMode; label: string }> = isSingleStudent
    ? [
        { id: "TRANSFER", label: "1. Chuyển lớp / Chuyển trường" },
        { id: "PROMOTE", label: "2. Lên lớp năm học mới" },
        { id: "GRADUATE", label: "3. Tốt nghiệp cuối cấp" },
      ]
    : [
        { id: "PROMOTE", label: `Lên lớp hàng loạt (${selectedIds.length} HS)` },
        { id: "GRADUATE", label: `Tốt nghiệp cuối cấp (${selectedIds.length} HS)` },
      ];

  const modalTitle = isSingleStudent
    ? `Biến động học sinh · ${primaryStudent?.full_name || ""}`
    : `Xét lên lớp & Tốt nghiệp · Lớp ${currentClassName || "được chọn"}`;

  const modalSubtitle = isSingleStudent
    ? `Mã HS: ${primaryStudent?.moet_student_code || "—"} · Lớp hiện tại: ${currentClassName || "—"} (Khối ${currentGrade || "—"}) · ${getLevelLabel(schoolLevel, terminalGradeLevel)}`
    : `Chọn học sinh trong lớp ${currentClassName} (Khối ${currentGrade}) để xét lên Khối ${nextGrade} hoặc công nhận tốt nghiệp cuối cấp.`;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-xs font-semibold text-[#16365C] cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="student-lifecycle-form"
            disabled={
              submitting ||
              (activeTab === "PROMOTE" && hasTerminalStudent) ||
              (activeTab === "GRADUATE" && hasNonTerminalStudent && !allowNonTerminalOverride)
            }
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              activeTab === "TRANSFER" && transferMode === "EXTERNAL_SCHOOL_DROPOUT"
                ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                : activeTab === "GRADUATE"
                  ? "bg-[#059669] hover:bg-[#047857]"
                  : "bg-[#1677D2] hover:bg-[#1261AD]"
            }`}
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {activeTab === "TRANSFER"
              ? transferMode === "INTERNAL_CLASS"
                ? "Xác nhận chuyển lớp"
                : transferMode === "SYSTEM_SCHOOL"
                  ? "Chuyển thẳng sang trường mới"
                  : "Xác nhận nghỉ học (Chuyển trường ngoài)"
              : activeTab === "PROMOTE"
                ? `Xác nhận lên lớp (${selectedIds.length} HS)`
                : `Công nhận tốt nghiệp (${selectedIds.length} HS)`}
          </button>
        </>
      }
    >
      <form id="student-lifecycle-form" onSubmit={handleSubmit} className="space-y-4">
        <SegmentedTabs<LifecycleTabMode> active={activeTab} onChange={setActiveTab} tabs={tabs} />

        {/* ==================== TAB 1: CHUYỂN LỚP / CHUYỂN TRƯỜNG ==================== */}
        {activeTab === "TRANSFER" && isSingleStudent && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: "INTERNAL_CLASS" as TransferSubMode,
                    title: "Chuyển lớp nội bộ",
                    desc: "Đổi sang lớp khác trong cùng trường hiện tại",
                    icon: ArrowRightLeft,
                    accent: "border-[#1677D2] bg-[#EDF5FD] text-[#16365C]",
                  },
                  {
                    id: "SYSTEM_SCHOOL" as TransferSubMode,
                    title: "Chuyển trường cùng hệ thống",
                    desc: "Trường mới dùng THS-SIMS → chuyển thẳng hồ sơ & tài khoản",
                    icon: Building2,
                    accent: "border-[#059669] bg-[#ECFDF5] text-[#065F46]",
                  },
                  {
                    id: "EXTERNAL_SCHOOL_DROPOUT" as TransferSubMode,
                    title: "Trường ngoài hệ thống",
                    desc: "Trường mới không dùng hệ thống → coi như nghỉ học tại trường",
                    icon: LogOut,
                    accent: "border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]",
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = transferMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-card-btn="true"
                    onClick={() => setTransferMode(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? `${opt.accent} ring-1 ring-current/15`
                        : "border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 shrink-0" />
                      {active && (
                        <span className="w-4 h-4 rounded-full bg-[#1677D2] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold mt-2">{opt.title}</div>
                    <div className="text-[11px] opacity-80 mt-0.5 leading-snug">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            {transferMode === "INTERNAL_CLASS" && (
              <div className="p-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#16365C]">
                  <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5EAF1] font-mono">
                    Lớp {currentClassName || "—"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#1677D2]" />
                  <span>Chọn lớp mới trong trường</span>
                </div>
                {otherInternalClasses.length === 0 ? (
                  <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-[10px] p-3">
                    Hiện chưa có lớp nào khác trong trường để chuyển đến.
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">Lớp chuyển đến *</label>
                    <select
                      value={internalTargetClassId}
                      onChange={(e) => setInternalTargetClassId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      required
                    >
                      {otherInternalClasses.map((c) => (
                        <option key={c.class_id} value={c.class_id}>
                          Lớp {c.class_name} (Khối {c.grade_level} · Phòng {c.room_code || "—"} · GVCN:{" "}
                          {c.homeroom_teacher_name || "Chưa phân công"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {transferMode === "SYSTEM_SCHOOL" && (
              <div className="p-4 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60 space-y-3">
                <div className="text-xs font-bold text-[#065F46] flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  Chuyển liên thông trực tiếp sang trường cùng hệ thống THS-SIMS
                </div>
                <p className="text-[11px] text-[#047857] leading-relaxed">
                  Hồ sơ học sinh, tài khoản đăng nhập (nếu có), liên kết phụ huynh và sổ điểm mở sẽ được chuyển trực tiếp sang
                  trường đích và ghi nhận nhật ký bàn giao ở cả hai trường.
                </p>

                {loadingSchools ? (
                  <div className="flex items-center gap-2 text-xs text-slate-600 py-3">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1677D2]" />
                    Đang tải danh sách trường trong hệ thống THS-SIMS...
                  </div>
                ) : otherSystemSchools.length === 0 ? (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-[10px] p-3">
                    Chưa có trường thứ 2 nào khác trong hệ thống THS-SIMS. Nếu trường mới nằm ngoài hệ thống, vui lòng chọn
                    mục <strong>"Trường ngoài hệ thống"</strong>.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Trường đích trong hệ thống *</label>
                      <select
                        value={targetSchoolId}
                        onChange={(e) => setTargetSchoolId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        required
                      >
                        {otherSystemSchools.map((s) => (
                          <option key={s.school_id} value={s.school_id}>
                            {s.school_name} ({s.moet_school_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Lớp tiếp nhận tại trường mới *</label>
                      <select
                        value={targetSystemClassId}
                        onChange={(e) => setTargetSystemClassId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        required
                      >
                        {(selectedSystemSchool?.classes || []).map((c) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name} (Khối {c.grade_level} · {c.room_code || "Phòng chính khóa"})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {transferMode === "EXTERNAL_SCHOOL_DROPOUT" && (
              <div className="p-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 space-y-3">
                <div className="text-xs font-bold text-[#991B1B] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Trường mới không dùng hệ thống THS-SIMS → Cập nhật trạng thái Nghỉ học tại trường
                </div>
                <p className="text-[11px] text-[#B91C1C] leading-relaxed">
                  Học sinh sẽ được đưa khỏi sĩ số lớp đang học sang trạng thái <strong>Nghỉ học (DROPPED_OUT)</strong> và
                  tạm ngưng tài khoản đăng nhập. Toàn bộ Học bạ số &amp; điểm lịch sử vẫn được lưu trữ an toàn để tra cứu
                  hoặc khôi phục sau này.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#16365C] mb-1">
                    Tên trường mới chuyển tới (hoặc lý do thôi học) *
                  </label>
                  <input
                    type="text"
                    value={externalSchoolName}
                    onChange={(e) => setExternalSchoolName(e.target.value)}
                    placeholder="VD: Trường THPT Lê Quý Đôn (TP.HCM) — không dùng hệ thống THS-SIMS"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Số quyết định / Giấy giới thiệu</label>
                <input
                  type="text"
                  value={transferDecisionNo}
                  onChange={(e) => setTransferDecisionNo(e.target.value)}
                  placeholder="VD: QĐ-CT/2026-01"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Ngày hiệu lực</label>
                <input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Lý do / Ghi chú bàn giao</label>
              <textarea
                rows={2}
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                placeholder="Ghi chú chuyển lớp theo nguyện vọng gia đình, chuyển nơi cư trú..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              />
            </div>
          </div>
        )}

        {/* ==================== TAB 2: LÊN LỚP NĂM HỌC MỚI ==================== */}
        {activeTab === "PROMOTE" && (
          <div className="space-y-4">
            {hasTerminalStudent ? (
              <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] space-y-2.5">
                <div className="flex items-start gap-2.5 text-xs text-[#92400E]">
                  <GraduationCap className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Học sinh đang ở khối cuối cấp (Khối {terminalGradeLevel})!</div>
                    <p className="mt-1 leading-relaxed">
                      Theo cấp học của nhà trường ({getLevelLabel(schoolLevel, terminalGradeLevel)}), học sinh Khối{" "}
                      <strong>{terminalGradeLevel}</strong> đã hoàn thành chương trình cuối cấp — không lên lớp tiếp mà thực
                      hiện <strong>Xét tốt nghiệp cuối cấp</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("GRADUATE")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  Chuyển sang Xét tốt nghiệp cuối cấp
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-xl border border-[#C8E0F8] bg-[#EDF5FD]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#16365C]">
                    <TrendingUp className="w-4 h-4 text-[#1677D2]" />
                    <span>
                      Hoàn thành <strong>Khối {currentGrade || "—"}</strong> (Lớp {currentClassName || "—"})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#1677D2]" />
                    <span className="px-2 py-0.5 rounded-md bg-[#1677D2] text-white font-bold">
                      Lên Khối {nextGrade}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">
                    VD: Học hết lớp 10 → lên lớp 11 · Tự đồng bộ sổ điểm lớp mới
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#16365C]">Chọn lớp khối {nextGrade} tiếp nhận</span>
                    <button
                      type="button"
                      onClick={() => setPromoteUseNewClass((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1677D2] hover:underline cursor-pointer !shadow-none"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      {promoteUseNewClass ? "Chọn lớp có sẵn" : "Tạo nhanh lớp mới"}
                    </button>
                  </div>

                  {!promoteUseNewClass ? (
                    nextGradeClasses.length > 0 ? (
                      <select
                        value={promoteTargetClassId}
                        onChange={(e) => setPromoteTargetClassId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      >
                        {nextGradeClasses.map((c) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name} (Khối {c.grade_level} · Phòng {c.room_code || "—"} · Hiện có{" "}
                            {c.student_count ?? 0} HS)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-[10px] p-3">
                        Trường chưa có lớp sẵn ở Khối {nextGrade}. Hãy bấm <strong>"Tạo nhanh lớp mới"</strong> để hệ thống
                        tạo lớp <strong>{suggestNextClassName(currentClassName, currentGrade)}</strong> tự động!
                      </div>
                    )
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#16365C] mb-1">
                          Tên lớp mới (Khối {nextGrade}) *
                        </label>
                        <input
                          type="text"
                          value={promoteNewClassName}
                          onChange={(e) => setPromoteNewClassName(e.target.value)}
                          placeholder={`VD: ${suggestNextClassName(currentClassName, currentGrade)}`}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#16365C] mb-1">Phòng học dự kiến</label>
                        <input
                          type="text"
                          value={promoteNewRoomCode}
                          onChange={(e) => setPromoteNewRoomCode(e.target.value)}
                          placeholder={`VD: P.${nextGrade}01-SMART`}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Niên khóa mới</label>
                      <input
                        type="text"
                        value={promoteAcademicYear}
                        onChange={(e) => setPromoteAcademicYear(e.target.value)}
                        placeholder="2026-2027"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Số quyết định lên lớp</label>
                      <input
                        type="text"
                        value={promoteDecisionNo}
                        onChange={(e) => setPromoteDecisionNo(e.target.value)}
                        placeholder="VD: QĐ-LL/2026-01"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">Ghi chú xét lên lớp</label>
                    <input
                      type="text"
                      value={promoteReason}
                      onChange={(e) => setPromoteReason(e.target.value)}
                      placeholder="Hoàn thành chương trình năm học, đủ điều kiện lên lớp..."
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 3: TỐT NGHIỆP CUỐI CẤP ==================== */}
        {activeTab === "GRADUATE" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/70 flex items-start gap-2.5 text-xs text-[#065F46]">
              <Award className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Công nhận Tốt nghiệp cuối cấp · {getLevelLabel(schoolLevel, terminalGradeLevel)}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  Học sinh tốt nghiệp sẽ chuyển sang trạng thái <strong>Đã tốt nghiệp (GRADUATED)</strong>, được lưu vào{" "}
                  <strong>Sổ Cựu học sinh</strong> và bảo toàn trọn đời Học bạ số &amp; bảng điểm.
                </p>
              </div>
            </div>

            {hasNonTerminalStudent && (
              <div className="p-3.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] text-xs text-[#92400E] space-y-2">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  Danh sách có học sinh chưa ở khối cuối cấp (Khối {terminalGradeLevel}).
                </div>
                <p className="text-[11px]">
                  Thông thường chỉ học sinh Khối {terminalGradeLevel} mới xét tốt nghiệp; các khối dưới nên chọn{" "}
                  <strong>Lên lớp năm học mới</strong>.
                </p>
                {isAdminOrPrincipal && (
                  <label className="inline-flex items-center gap-2 text-[11px] font-semibold cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={allowNonTerminalOverride}
                      onChange={(e) => setAllowNonTerminalOverride(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#D97706]"
                    />
                    Xác nhận quyền Admin / Hiệu trưởng cho phép xét tốt nghiệp đặc cách
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFD]">
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Niên khóa tốt nghiệp *</label>
                <input
                  type="text"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  placeholder="2025-2026"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Xếp loại tốt nghiệp *</label>
                <select
                  value={graduationRank}
                  onChange={(e) => setGraduationRank(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  <option value="EXCELLENT">Xuất sắc</option>
                  <option value="GOOD">Giỏi</option>
                  <option value="FAIR">Khá</option>
                  <option value="AVERAGE">Trung bình</option>
                  <option value="PASS">Đạt công nhận tốt nghiệp</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Số quyết định tốt nghiệp</label>
                <input
                  type="text"
                  value={graduationDecisionNo}
                  onChange={(e) => setGraduationDecisionNo(e.target.value)}
                  placeholder="QĐ-TN/2026"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Ngày công nhận</label>
                <input
                  type="date"
                  value={graduationDate}
                  onChange={(e) => setGraduationDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#16365C] mb-1">Ghi chú hội đồng xét tốt nghiệp</label>
                <input
                  type="text"
                  value={graduationNote}
                  onChange={(e) => setGraduationNote(e.target.value)}
                  placeholder="Đủ điều kiện công nhận tốt nghiệp theo quy chế Bộ GD&ĐT..."
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ==================== DANH SÁCH CHỌN HỌC SINH (KHI XỬ LÝ HÀNG LOẠT THEO LỚP) ==================== */}
        {!isSingleStudent && (activeTab === "PROMOTE" || activeTab === "GRADUATE") && (
          <div className="rounded-xl border border-[#E5EAF1] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#F8FAFD] border-b border-[#E5EAF1] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#16365C]">
                <Users className="w-3.5 h-3.5 text-[#1677D2]" />
                Danh sách học sinh áp dụng ({selectedIds.length} / {targetStudents.length})
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-[11px] font-semibold text-[#1677D2] hover:underline cursor-pointer !shadow-none"
              >
                {selectedIds.length === targetStudents.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-[#E5EAF1] bg-white">
              {targetStudents.map((st) => {
                const checked = selectedIds.includes(st.student_id);
                return (
                  <label
                    key={st.student_id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs cursor-pointer transition-colors ${
                      checked ? "bg-[#EDF5FD]/50" : "hover:bg-[#F5F7FB]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStudentSelection(st.student_id)}
                        className="w-3.5 h-3.5 accent-[#1677D2] cursor-pointer"
                      />
                      <span className="font-semibold text-[#16365C] truncate">{st.full_name}</span>
                      <span className="font-mono text-[11px] text-slate-500">{st.moet_student_code}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F5F7FB] border border-[#E5EAF1] text-[11px] font-medium text-slate-600 shrink-0">
                      Lớp {st.class_name || currentClassName || "—"}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </form>
    </ModalShell>
  );
}
