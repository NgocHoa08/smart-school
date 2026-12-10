import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  Award,
  Building2,
  GraduationCap,
  History,
  LogOut,
  RotateCcw,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, StatCard } from "./ui/EnterpriseUi";
import { FilterBar, matchesVietnameseSearch, SectionCard, SegmentedTabs } from "./ui/SharedUi";

type MovementsSubTab = "ARCHIVE" | "LOG";

const MOVEMENT_META: Record<
  string,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  TRANSFER_CLASS: {
    label: "Chuyển lớp nội bộ",
    badgeClass: "bg-[#EDF5FD] text-[#1677D2] border-[#C8E0F8]",
    icon: ArrowRightLeft,
  },
  TRANSFER_SCHOOL_OUT_SYSTEM: {
    label: "Chuyển trường (Cùng hệ thống · Đi)",
    badgeClass: "bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]",
    icon: Building2,
  },
  TRANSFER_SCHOOL_IN_SYSTEM: {
    label: "Chuyển trường (Cùng hệ thống · Đến)",
    badgeClass: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    icon: Building2,
  },
  TRANSFER_SCHOOL_EXTERNAL_DROPOUT: {
    label: "Nghỉ học / Chuyển trường ngoài",
    badgeClass: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    icon: LogOut,
  },
  PROMOTE_GRADE: {
    label: "Xét lên lớp",
    badgeClass: "bg-[#EDF5FD] text-[#0369A1] border-[#BAE6FD]",
    icon: TrendingUp,
  },
  GRADUATE: {
    label: "Tốt nghiệp cuối cấp",
    badgeClass: "bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]",
    icon: GraduationCap,
  },
  RESTORE_ACTIVE: {
    label: "Khôi phục theo học",
    badgeClass: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    icon: RotateCcw,
  },
};

const GRAD_RANK_VI: Record<string, string> = {
  EXCELLENT: "Xuất sắc",
  GOOD: "Giỏi",
  FAIR: "Khá",
  AVERAGE: "Trung bình",
  PASS: "Đạt",
};

function getLifecycleStatusBadge(status?: string) {
  switch (status) {
    case "GRADUATED":
      return { label: "Đã tốt nghiệp", cls: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]" };
    case "DROPPED_OUT":
      return { label: "Nghỉ học (Chuyển ngoài HT)", cls: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]" };
    case "TRANSFERRED_OUT":
      return { label: "Đã chuyển đi", cls: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]" };
    case "RESERVED":
      return { label: "Bảo lưu", cls: "bg-[#F5F7FB] text-[#475569] border-[#E5EAF1]" };
    default:
      return { label: status || "Lưu trữ", cls: "bg-[#F5F7FB] text-[#475569] border-[#E5EAF1]" };
  }
}

export function StudentMovementsPanel({
  sisData,
  onRefresh,
  notify,
}: {
  sisData: any;
  onRefresh: () => Promise<void> | void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const { profile } = useAuth();
  const canRestore = ["SCHOOL_ADMIN", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(profile?.primary_role || "");

  const classes: any[] = sisData?.classes || [];
  const inactiveStudents: any[] = sisData?.inactiveStudents || [];
  const movements: any[] = sisData?.studentMovements || [];

  const [tab, setTab] = useState<MovementsSubTab>("ARCHIVE");
  const [archiveSearch, setArchiveSearch] = useState("");
  const [archiveStatusFilter, setArchiveStatusFilter] = useState("ALL");

  const [logSearch, setLogSearch] = useState("");
  const [logTypeFilter, setLogTypeFilter] = useState("ALL");

  const [restoringStudentId, setRestoringStudentId] = useState<string | null>(null);
  const [restoreClassId, setRestoreClassId] = useState("");
  const [restoreSubmitting, setRestoreSubmitting] = useState(false);

  const graduatedCount = inactiveStudents.filter((s) => s.lifecycle_status === "GRADUATED").length;
  const dropoutCount = inactiveStudents.filter(
    (s) => s.lifecycle_status === "DROPPED_OUT" || s.lifecycle_status === "TRANSFERRED_OUT"
  ).length;
  const transferCount = movements.filter((m) =>
    ["TRANSFER_CLASS", "TRANSFER_SCHOOL_OUT_SYSTEM", "TRANSFER_SCHOOL_IN_SYSTEM", "TRANSFER_SCHOOL_EXTERNAL_DROPOUT"].includes(
      m.movement_type
    )
  ).length;
  const promotedCount = movements.filter((m) => m.movement_type === "PROMOTE_GRADE").length;

  const filteredArchive = useMemo(() => {
    return inactiveStudents.filter((s) => {
      if (archiveStatusFilter !== "ALL" && s.lifecycle_status !== archiveStatusFilter) return false;
      return matchesVietnameseSearch(
        [
          s.full_name,
          s.moet_student_code,
          s.last_class_name,
          s.graduation_year,
          s.graduation_decision_no,
          s.external_destination_school,
          s.lifecycle_note,
        ],
        archiveSearch
      );
    });
  }, [inactiveStudents, archiveStatusFilter, archiveSearch]);

  const filteredLogs = useMemo(() => {
    return movements.filter((m) => {
      if (logTypeFilter !== "ALL" && m.movement_type !== logTypeFilter) return false;
      return matchesVietnameseSearch(
        [
          m.student_name,
          m.moet_student_code,
          m.from_class_name,
          m.to_class_name,
          m.from_school_name,
          m.to_school_name,
          m.external_school_name,
          m.decision_no,
          m.reason,
          m.actor_name,
        ],
        logSearch
      );
    });
  }, [movements, logTypeFilter, logSearch]);

  const handleConfirmRestore = async (student: any) => {
    const clsId = restoreClassId || classes[0]?.class_id;
    if (!clsId) {
      notify("Chưa có lớp tiếp nhận để khôi phục học sinh.", true);
      return;
    }
    setRestoreSubmitting(true);
    try {
      const res = await api.request(`/sis/students/${student.student_id}/restore`, {
        method: "POST",
        body: JSON.stringify({ targetClassId: clsId }),
      });
      notify(res?.message || `Đã khôi phục học sinh ${student.full_name} quay lại theo học.`);
      setRestoringStudentId(null);
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || "Không thể khôi phục học sinh.", true);
    } finally {
      setRestoreSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 ths-view-enter">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={GraduationCap}
          tone="emerald"
          label="Cựu học sinh đã tốt nghiệp"
          value={graduatedCount}
          description="Lưu trữ trọn đời Học bạ số & quyết định tốt nghiệp"
          trendLabel="Tốt nghiệp"
          trendDirection="up"
        />
        <StatCard
          icon={LogOut}
          tone="rose"
          label="Nghỉ học / Chuyển trường ngoài"
          value={dropoutCount}
          description="Trường mới không thuộc THS-SIMS · Hồ sơ được lưu trữ"
          trendLabel="Lưu trữ"
          trendDirection="neutral"
        />
        <StatCard
          icon={ArrowRightLeft}
          tone="primary"
          label="Lượt chuyển lớp & chuyển trường"
          value={transferCount}
          description="Bao gồm chuyển lớp nội bộ & liên thông cùng hệ thống"
          trendLabel="Ghi nhận WORM"
          trendDirection="up"
        />
        <StatCard
          icon={TrendingUp}
          tone="navy"
          label="Lượt xét lên lớp"
          value={promotedCount}
          description="Lên khối mới khi hoàn thành năm học (VD: 10 → 11)"
          trendLabel="Đồng bộ SIS"
          trendDirection="up"
        />
      </div>

      <SegmentedTabs<MovementsSubTab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "ARCHIVE", label: `Đã tốt nghiệp & Nghỉ học (${inactiveStudents.length})` },
          { id: "LOG", label: `Nhật ký Biến động (${movements.length})` },
        ]}
      />

      {tab === "ARCHIVE" && (
        <SectionCard
          title="Sổ Cựu học sinh (Đã tốt nghiệp) & Học sinh nghỉ học / chuyển trường ngoài"
          subtitle="Bảo toàn đầy đủ lịch sử điểm, Học bạ số và thông tin quyết định. Ban Giám hiệu / Giáo vụ có thể khôi phục học lại nếu cần."
          moduleTag="M3.1 · Vòng đời HS"
          noPadding
        >
          <div className="p-4 border-b border-[#E5EAF1]">
            <FilterBar
              className=""
              searchValue={archiveSearch}
              onSearchChange={setArchiveSearch}
              searchPlaceholder="Tìm họ tên học sinh, mã Bộ GDĐT, lớp cuối, trường chuyển đến, số QĐ..."
              selects={[
                {
                  id: "archive-status",
                  ariaLabel: "Lọc trạng thái",
                  value: archiveStatusFilter,
                  onChange: setArchiveStatusFilter,
                  options: [
                    { value: "ALL", label: "Tất cả trạng thái lưu trữ" },
                    { value: "GRADUATED", label: "Đã tốt nghiệp cuối cấp" },
                    { value: "DROPPED_OUT", label: "Nghỉ học / Chuyển trường ngoài HT" },
                    { value: "TRANSFERRED_OUT", label: "Đã chuyển đi (Lưu trữ)" },
                    { value: "RESERVED", label: "Bảo lưu kết quả" },
                  ],
                },
              ]}
              resultCount={filteredArchive.length}
              totalCount={inactiveStudents.length}
              onReset={() => {
                setArchiveSearch("");
                setArchiveStatusFilter("ALL");
              }}
            />
          </div>

          {filteredArchive.length === 0 ? (
            <EmptyState
              icon={Award}
              title="Chưa có học sinh nào trong danh sách lưu trữ"
              description="Khi xét tốt nghiệp cuối cấp hoặc chuyển học sinh sang trường ngoài hệ thống, hồ sơ sẽ tự động hiển thị tại đây."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="py-3 px-4">Học sinh &amp; Mã HS</th>
                    <th className="py-3 px-4">Lớp cuối cùng</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4">Chi tiết tốt nghiệp / Trường chuyển đến</th>
                    {canRestore && <th className="py-3 px-4 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {filteredArchive.map((s) => {
                    const badge = getLifecycleStatusBadge(s.lifecycle_status);
                    const isRestoring = restoringStudentId === s.student_id;
                    return (
                      <tr key={s.student_id} className="hover:bg-[#F5F7FB]/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#16365C]">{s.full_name}</div>
                          <div className="text-xs font-mono text-slate-500 mt-0.5">{s.moet_student_code}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {s.last_class_name ? (
                            <span className="px-2 py-0.5 rounded-md bg-[#F5F7FB] border border-[#E5EAF1] font-semibold text-[#16365C]">
                              Lớp {s.last_class_name}
                              {s.last_grade_level ? ` (K${s.last_grade_level})` : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 max-w-md">
                          {s.lifecycle_status === "GRADUATED" ? (
                            <div className="space-y-0.5">
                              <div>
                                Năm TN: <strong className="text-[#16365C]">{s.graduation_year || "—"}</strong> · Xếp loại:{" "}
                                <strong className="text-[#047857]">
                                  {GRAD_RANK_VI[s.graduation_rank] || s.graduation_rank || "Đạt"}
                                </strong>
                              </div>
                              {s.graduation_decision_no && (
                                <div className="text-[11px] font-mono text-slate-500">Số QĐ: {s.graduation_decision_no}</div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              {s.external_destination_school && (
                                <div className="font-medium text-[#16365C]">
                                  Trường mới: {s.external_destination_school}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-500">{s.lifecycle_note || "Hồ sơ lưu trữ SIS"}</div>
                            </div>
                          )}
                        </td>
                        {canRestore && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isRestoring ? (
                              <div className="inline-flex items-center gap-1.5">
                                <select
                                  value={restoreClassId || classes[0]?.class_id || ""}
                                  onChange={(e) => setRestoreClassId(e.target.value)}
                                  className="px-2 py-1 text-xs bg-white border border-[#E5EAF1] rounded-lg"
                                >
                                  {classes.map((c) => (
                                    <option key={c.class_id} value={c.class_id}>
                                      Lớp {c.class_name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={restoreSubmitting}
                                  onClick={() => handleConfirmRestore(s)}
                                  className="px-2.5 py-1 rounded-lg bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRestoringStudentId(null)}
                                  className="px-2 py-1 rounded-lg border border-[#E5EAF1] bg-white text-xs text-slate-600 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setRestoringStudentId(s.student_id);
                                  setRestoreClassId(classes[0]?.class_id || "");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#EDF5FD] hover:border-[#C8E0F8] text-[#1677D2] text-xs font-semibold cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Khôi phục học lại
                              </button>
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
      )}

      {tab === "LOG" && (
        <SectionCard
          title="Nhật ký Biến động Học sinh (Chuyển lớp · Chuyển trường · Lên lớp · Tốt nghiệp)"
          subtitle="Mọi biến động đều được ghi vết không sửa đổi kèm trường đi/đến, lớp đi/đến, số quyết định và người thực hiện."
          moduleTag="M3.1 · Audit Log"
          noPadding
        >
          <div className="p-4 border-b border-[#E5EAF1]">
            <FilterBar
              className=""
              searchValue={logSearch}
              onSearchChange={setLogSearch}
              searchPlaceholder="Tìm học sinh, mã HS, lớp cũ/mới, trường cũ/mới, số quyết định..."
              selects={[
                {
                  id: "movement-type-filter",
                  ariaLabel: "Lọc loại biến động",
                  value: logTypeFilter,
                  onChange: setLogTypeFilter,
                  options: [
                    { value: "ALL", label: "Tất cả loại biến động" },
                    { value: "TRANSFER_CLASS", label: "Chuyển lớp nội bộ" },
                    { value: "TRANSFER_SCHOOL_OUT_SYSTEM", label: "Chuyển trường cùng HT (Đi)" },
                    { value: "TRANSFER_SCHOOL_IN_SYSTEM", label: "Chuyển trường cùng HT (Đến)" },
                    { value: "TRANSFER_SCHOOL_EXTERNAL_DROPOUT", label: "Nghỉ học / Chuyển trường ngoài" },
                    { value: "PROMOTE_GRADE", label: "Xét lên lớp" },
                    { value: "GRADUATE", label: "Tốt nghiệp cuối cấp" },
                    { value: "RESTORE_ACTIVE", label: "Khôi phục học lại" },
                  ],
                },
              ]}
              resultCount={filteredLogs.length}
              totalCount={movements.length}
              onReset={() => {
                setLogSearch("");
                setLogTypeFilter("ALL");
              }}
            />
          </div>

          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title="Chưa có biến động học sinh nào được ghi nhận"
              description="Thực hiện chuyển lớp, chuyển trường, xét lên lớp hoặc xét tốt nghiệp để xem nhật ký tại đây."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="py-3 px-4">Ngày hiệu lực</th>
                    <th className="py-3 px-4">Học sinh</th>
                    <th className="py-3 px-4">Loại biến động</th>
                    <th className="py-3 px-4">Lộ trình chuyển đổi</th>
                    <th className="py-3 px-4">Quyết định &amp; Lý do</th>
                    <th className="py-3 px-4">Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {filteredLogs.map((m) => {
                    const meta = MOVEMENT_META[m.movement_type] || {
                      label: m.movement_type,
                      badgeClass: "bg-[#F5F7FB] text-slate-700 border-[#E5EAF1]",
                      icon: History,
                    };
                    const Icon = meta.icon;
                    return (
                      <tr key={m.movement_id} className="hover:bg-[#F5F7FB]/70">
                        <td className="py-3 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                          {String(m.effective_date || m.created_at || "").slice(0, 10)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#16365C] text-xs">{m.student_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{m.moet_student_code}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            <Icon className="w-3 h-3" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {m.from_class_name && (
                              <span className="px-2 py-0.5 rounded bg-[#F5F7FB] border border-[#E5EAF1] font-medium">
                                {m.from_school_name && m.from_school_id !== m.to_school_id
                                  ? `${m.from_school_name} · `
                                  : ""}
                                Lớp {m.from_class_name}
                              </span>
                            )}
                            <ArrowRight className="w-3.5 h-3.5 text-[#1677D2] shrink-0" />
                            {m.movement_type === "GRADUATE" ? (
                              <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] font-bold">
                                Tốt nghiệp ({m.academic_year_name || "—"} ·{" "}
                                {GRAD_RANK_VI[m.graduation_rank] || m.graduation_rank || "Đạt"})
                              </span>
                            ) : m.movement_type === "TRANSFER_SCHOOL_EXTERNAL_DROPOUT" ? (
                              <span className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-semibold">
                                Nghỉ học ({m.external_school_name || "Ngoài hệ thống"})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-[#EDF5FD] border border-[#C8E0F8] text-[#16365C] font-bold">
                                {m.to_school_name && m.from_school_id !== m.to_school_id ? `${m.to_school_name} · ` : ""}
                                Lớp {m.to_class_name || "—"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                          {m.decision_no && (
                            <div className="font-mono text-[11px] font-semibold text-[#16365C]">QĐ: {m.decision_no}</div>
                          )}
                          <div className="text-[11px] text-slate-500 line-clamp-2">{m.reason || "—"}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {m.actor_name || m.performed_by_name || "Hệ thống"}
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
    </div>
  );
}
