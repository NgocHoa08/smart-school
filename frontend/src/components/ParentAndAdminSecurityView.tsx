import React, { useEffect, useMemo, useState } from "react";
import { FileSignature, HeartPulse, RefreshCw, Wrench } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  cleanMojibakeDisplay,
  FilterBar,
  formatRoleName,
  matchesVietnameseSearch,
  PageHeader,
  SectionCard,
  SegmentedTabs,
  StatusBadge,
} from "./ui/SharedUi";
import { ClassTimetableView } from "./ClassTimetableView";
import { GmailFeedbackPortalPanel } from "./GmailFeedbackView";
import { PeopleDirectoryAdminPanel } from "./PeopleDirectoryAdminPanel";
import { ClassManagementPanel } from "./ClassManagementPanel";

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
};

function todayVnDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

type ParentSubTab = "TIMETABLE" | "PARENT_PORTAL" | "MAIL_FEEDBACK" | "FINANCE" | "HEALTH_ASSETS";

export function ParentFinanceHealthPanel({
  parentData,
  resourceData,
  sisData,
  mailFeedbackData,
  onRefresh,
  notify,
}: {
  parentData: any;
  resourceData: any;
  sisData?: any;
  mailFeedbackData?: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const role = profile?.primary_role || "PARENT";
  const isParent = role === "PARENT";

  const canSeeParentPortalTab = ["PARENT", "HOMEROOM_TEACHER", "REGISTRAR", "PRINCIPAL", "VICE_PRINCIPAL"].includes(
    role
  );
  const canApproveLeave = ["HOMEROOM_TEACHER", "PRINCIPAL", "VICE_PRINCIPAL", "REGISTRAR"].includes(role);
  const canSeeFinanceTab = ["PARENT", "ACCOUNTANT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canSettleInvoice = ["PARENT", "ACCOUNTANT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canViewHealth = ["PARENT", "SCHOOL_NURSE", "HOMEROOM_TEACHER", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canViewAssets = ["ASSET_MANAGER", "HOMEROOM_TEACHER", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canSeeHealthAssetsTab = canViewHealth || canViewAssets;

  const unpaidCount = (resourceData?.invoices || []).filter((i: any) => i.status === "UNPAID").length;

  const canEditTimetableInPortal = ["HOMEROOM_TEACHER", "REGISTRAR", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);

  const allowedTabs = useMemo(() => {
    const list: Array<{ id: ParentSubTab; label: string; badge?: number }> = [];
    if (canSeeParentPortalTab) {
      list.push({
        id: "TIMETABLE",
        label: isParent ? "Lịch học của con" : "Thời khóa biểu lớp",
      });
      list.push({
        id: "PARENT_PORTAL",
        label: isParent ? "Xin phép & Quyền riêng tư" : "Đơn xin phép & Đồng thuận",
      });
      list.push({
        id: "MAIL_FEEDBACK",
        label: isParent ? "Gửi phản ánh qua Mail" : "Hộp thư Gmail & Phản ánh",
        badge: isParent
          ? (mailFeedbackData?.threads || []).filter((t: any) => (t.replies || []).length > 0).length
          : (mailFeedbackData?.threads || []).filter(
              (t: any) => t.recipient_user_id === profile?.sub && t.status === "OPEN"
            ).length,
      });
    }
    if (canSeeFinanceTab) {
      list.push({
        id: "FINANCE",
        label: isParent ? "Học phí của con" : "Khoản thu VietQR",
        badge: unpaidCount,
      });
    }
    if (canSeeHealthAssetsTab) {
      const label =
        role === "SCHOOL_NURSE"
          ? "Hồ sơ Y tế học đường"
          : role === "ASSET_MANAGER"
            ? "Thiết bị phòng học"
            : isParent
              ? "Sức khỏe của con"
              : "Y tế & Thiết bị lớp học";
      list.push({ id: "HEALTH_ASSETS", label });
    }
    return list;
  }, [canSeeParentPortalTab, canSeeFinanceTab, canSeeHealthAssetsTab, isParent, role, unpaidCount]);

  const [subTab, setSubTab] = useState<ParentSubTab>(allowedTabs[0]?.id || "TIMETABLE");
  const [selectedChildId, setSelectedChildId] = useState<string>("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveFromDate, setLeaveFromDate] = useState<string>(todayVnDate);
  const [leaveToDate, setLeaveToDate] = useState<string>(todayVnDate);

  // Bộ lọc cho các tab Phụ huynh & Nghiệp vụ
  const [leaveSearch, setLeaveSearch] = useState("");
  const [leaveFilterStatus, setLeaveFilterStatus] = useState("ALL");

  const [consentSearch, setConsentSearch] = useState("");
  const [consentFilterState, setConsentFilterState] = useState("ALL");

  const [finSearch, setFinSearch] = useState("");
  const [finFilterStatus, setFinFilterStatus] = useState("ALL");

  const [healthSearch, setHealthSearch] = useState("");
  const [assetSearch, setAssetSearch] = useState("");
  const [assetFilterStatus, setAssetFilterStatus] = useState("ALL");
  const [optimisticConsents, setOptimisticConsents] = useState<Record<string, boolean>>({});
  const [optimisticLeaveStatus, setOptimisticLeaveStatus] = useState<Record<string, string>>({});
  const [optimisticInvoiceStatus, setOptimisticInvoiceStatus] = useState<Record<string, string>>({});
  const [optimisticAssetStatus, setOptimisticAssetStatus] = useState<Record<string, string>>({});

  const filteredLeaveRequests = useMemo(() => {
    return (parentData?.requests || [])
      .map((r: any) =>
        optimisticLeaveStatus[r.request_id] ? { ...r, status: optimisticLeaveStatus[r.request_id] } : r
      )
      .filter((r: any) => {
        if (leaveFilterStatus !== "ALL" && r.status !== leaveFilterStatus) return false;
        return matchesVietnameseSearch(
          [r.applicant_name, r.student_name, r.class_name, r.reason, r.from_date, r.to_date],
          leaveSearch
        );
      });
  }, [parentData?.requests, optimisticLeaveStatus, leaveFilterStatus, leaveSearch]);

  const filteredConsents = useMemo(() => {
    return (parentData?.consents || []).filter((c: any) => {
      if (consentFilterState === "GRANTED" && !c.granted) return false;
      if (consentFilterState === "REVOKED" && c.granted) return false;
      return matchesVietnameseSearch([c.purpose_description, c.purpose_code, c.student_name], consentSearch);
    });
  }, [parentData?.consents, consentFilterState, consentSearch]);

  const filteredInvoices = useMemo(() => {
    return (resourceData?.invoices || [])
      .map((inv: any) =>
        optimisticInvoiceStatus[inv.invoice_id] ? { ...inv, status: optimisticInvoiceStatus[inv.invoice_id] } : inv
      )
      .filter((inv: any) => {
        if (finFilterStatus !== "ALL" && inv.status !== finFilterStatus) return false;
        return matchesVietnameseSearch(
          [inv.student_name, inv.title, inv.vietqr_dynamic_ref, inv.einvoice_no],
          finSearch
        );
      });
  }, [resourceData?.invoices, optimisticInvoiceStatus, finFilterStatus, finSearch]);

  const filteredHealthRecords = useMemo(() => {
    return (resourceData?.healthRecords || []).filter((h: any) =>
      matchesVietnameseSearch(
        [h.student_name, h.bhyt_code_masked, h.allergy_canteen_flag, h.pe_safety_flag, h.medical_detail],
        healthSearch
      )
    );
  }, [resourceData?.healthRecords, healthSearch]);

  const filteredAssets = useMemo(() => {
    return (resourceData?.assets || [])
      .map((a: any) => (optimisticAssetStatus[a.asset_id] ? { ...a, health_status: optimisticAssetStatus[a.asset_id] } : a))
      .filter((a: any) => {
        if (assetFilterStatus !== "ALL" && a.health_status !== assetFilterStatus) return false;
        return matchesVietnameseSearch([a.asset_name, a.qr_code, a.room_code, a.category], assetSearch);
      });
  }, [resourceData?.assets, optimisticAssetStatus, assetFilterStatus, assetSearch]);

  const childrenList = parentData?.children || [];
  const activeChild = useMemo(
    () => childrenList.find((c: any) => c.student_id === selectedChildId) || childrenList[0] || null,
    [childrenList, selectedChildId]
  );

  useEffect(() => {
    if (childrenList.length > 0 && !childrenList.some((c: any) => c.student_id === selectedChildId)) {
      setSelectedChildId(childrenList[0].student_id);
    }
  }, [childrenList, selectedChildId]);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === subTab)) {
      setSubTab(allowedTabs[0].id);
    }
  }, [allowedTabs, subTab]);

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) {
      notify("Chưa tìm thấy hồ sơ học sinh liên kết với tài khoản phụ huynh.", true);
      return;
    }
    if (!leaveReason.trim()) {
      notify("Vui lòng nhập lý do xin nghỉ phép trước khi gửi.", true);
      return;
    }
    if (leaveToDate < leaveFromDate) {
      notify("Ngày kết thúc nghỉ phép không được nhỏ hơn ngày bắt đầu.", true);
      return;
    }
    const submittedReason = leaveReason.trim();
    setLeaveReason("");
    try {
      await api.request("/portals/parent/leave-requests", {
        method: "POST",
        body: JSON.stringify({
          studentId: activeChild.student_id,
          reason: submittedReason,
          fromDate: leaveFromDate,
          toDate: leaveToDate,
        }),
      });
      notify("Đã gửi đơn xin nghỉ phép điện tử tới giáo viên chủ nhiệm.");
      void onRefresh();
    } catch (err: any) {
      setLeaveReason(submittedReason);
      notify(err.message, true);
    }
  };

  const reviewRequest = async (reqId: string, decision: "APPROVED" | "REJECTED") => {
    setOptimisticLeaveStatus((prev) => ({ ...prev, [reqId]: decision }));
    notify(
      decision === "APPROVED"
        ? "Đã duyệt đơn xin nghỉ phép và đồng bộ sang sổ chuyên cần."
        : "Đã từ chối đơn xin phép và phản hồi tới phụ huynh."
    );
    try {
      await api.request(`/portals/parent/requests/${reqId}/review`, {
        method: "POST",
        body: JSON.stringify({
          status: decision,
          note:
            decision === "APPROVED"
              ? "GVCN đã duyệt đơn phép và cập nhật chuyên cần có phép."
              : "GVCN đề nghị phụ huynh trao đổi thêm thông tin.",
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticLeaveStatus((prev) => {
          const next = { ...prev };
          delete next[reqId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticLeaveStatus((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const payVietQr = async (invoiceId: string) => {
    setOptimisticInvoiceStatus((prev) => ({ ...prev, [invoiceId]: "PAID" }));
    notify("Đã xác nhận thanh toán VietQR — đang phát hành hóa đơn điện tử...");
    try {
      const inv = await api.request(`/finance/invoices/${invoiceId}/settle-vietqr`, { method: "POST" });
      notify(`Đã gạch nợ thành công và cấp hóa đơn điện tử ${inv.einvoice_no}.`);
      void onRefresh().finally(() => {
        setOptimisticInvoiceStatus((prev) => {
          const next = { ...prev };
          delete next[invoiceId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticInvoiceStatus((prev) => {
        const next = { ...prev };
        delete next[invoiceId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const toggleConsent = async (studentId: string, purposeCode: string, nextGranted: boolean) => {
    const key = `${studentId}:${purposeCode}`;
    setOptimisticConsents((prev) => ({ ...prev, [key]: nextGranted }));
    notify("Đã cập nhật thiết lập quyền riêng tư dữ liệu của học sinh.");
    try {
      await api.request("/privacy/consents", {
        method: "PUT",
        body: JSON.stringify({ studentId, purposeCode, granted: nextGranted }),
      });
      void onRefresh().finally(() => {
        setOptimisticConsents((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticConsents((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      notify(err.message, true);
    }
  };

  const reportQrTicket = async (assetId: string) => {
    setOptimisticAssetStatus((prev) => ({ ...prev, [assetId]: "MAINTENANCE_NEEDED" }));
    notify("Đã ghi nhận phiếu bảo trì thiết bị — đang gợi ý phòng học dự phòng...");
    try {
      const tk = await api.request(`/assets/${assetId}/maintenance-tickets`, {
        method: "POST",
        body: JSON.stringify({
          issueDescription: "Bút cảm ứng bảng tương tác lệch tâm nhẹ — báo kỹ thuật kiểm tra sau tiết 4.",
        }),
      });
      notify(`Đã ghi nhận phiếu bảo trì thiết bị. Phòng học dự phòng gợi ý: ${tk.suggested_backup_room}.`);
      void onRefresh().finally(() => {
        setOptimisticAssetStatus((prev) => {
          const next = { ...prev };
          delete next[assetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAssetStatus((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const resolveMaintenance = async (assetId: string) => {
    setOptimisticAssetStatus((prev) => ({ ...prev, [assetId]: "GOOD" }));
    notify("Đã nghiệm thu bảo trì và cập nhật trạng thái thiết bị Hoạt động tốt.");
    try {
      await api.request(`/assets/${assetId}/resolve-maintenance`, { method: "POST" });
      void onRefresh().finally(() => {
        setOptimisticAssetStatus((prev) => {
          const next = { ...prev };
          delete next[assetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAssetStatus((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const pageHeaderCopy =
    role === "SCHOOL_NURSE"
      ? {
          title: "Y tế học đường & An toàn bán trú",
          description: "Quản lý hồ sơ sức khỏe, lưu ý dị ứng thực phẩm và giải mã bệnh án chuyên môn bằng khóa KMS nhà trường.",
        }
      : role === "ACCOUNTANT"
        ? {
            title: "Tài chính không tiền mặt & Hóa đơn điện tử",
            description: "Theo dõi các khoản thu định danh, khấu trừ miễn giảm chính sách và đối soát gạch nợ tự động qua VietQR.",
          }
        : role === "ASSET_MANAGER"
          ? {
              title: "Quản lý Thiết bị phòng học thông minh",
              description: "Theo dõi tình trạng vận hành thiết bị theo phòng học và xử lý phiếu bảo trì quét mã QR.",
            }
          : isParent
            ? {
                title: "Cổng thông tin Phụ huynh",
                description: "Kiểm tra lịch học & dặn dò từng tiết của con, gửi đơn xin phép điện tử, quản lý quyền riêng tư dữ liệu, đóng học phí VietQR và theo dõi sức khỏe.",
              }
            : {
                title: "Phối hợp Phụ huynh, Lịch học & Nguồn lực lớp",
                description: "Cập nhật thời khóa biểu lớp, duyệt đơn xin nghỉ phép từ gia đình, nắm bắt lưu ý sức khỏe học sinh và báo bảo trì thiết bị giảng dạy.",
              };

  return (
    <div>
      <PageHeader title={pageHeaderCopy.title} description={pageHeaderCopy.description} />

      {allowedTabs.length > 1 && (
        <SegmentedTabs<ParentSubTab> active={subTab} onChange={setSubTab} tabs={allowedTabs} />
      )}

      {canSeeParentPortalTab && subTab === "TIMETABLE" && (
        isParent ? (
          <ClassTimetableView
            parentChild={activeChild}
            parentChildrenList={childrenList}
            onSelectParentChild={setSelectedChildId}
            parentTimetable={parentData?.timetable || []}
            onRequestLeaveForChild={() => setSubTab("PARENT_PORTAL")}
            canEdit={false}
            onRefresh={onRefresh}
            notify={notify}
          />
        ) : (
          <ClassTimetableView
            sisData={sisData}
            parentChild={!sisData ? activeChild : undefined}
            parentTimetable={!sisData ? parentData?.timetable || [] : undefined}
            canEdit={Boolean(sisData && canEditTimetableInPortal)}
            onRefresh={onRefresh}
            notify={notify}
          />
        )
      )}

      {canSeeParentPortalTab && subTab === "MAIL_FEEDBACK" && (
        <GmailFeedbackPortalPanel
          mailFeedbackData={mailFeedbackData}
          onRefresh={onRefresh}
          notify={notify}
          embedded
        />
      )}

      {canSeeParentPortalTab && subTab === "PARENT_PORTAL" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              <SectionCard
                title="Đơn xin nghỉ phép trực tuyến"
                subtitle={
                  isParent
                    ? "Đơn xin phép được chuyển trực tiếp tới giáo viên chủ nhiệm lớp của con"
                    : "Danh sách đơn xin phép từ phụ huynh gửi tới lớp"
                }
                moduleTag="M1.4"
              >
                {isParent && activeChild && (
                  <div className="mb-4 p-3.5 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-sm flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#0284C7]">
                        Học sinh: {activeChild.full_name} — Lớp {activeChild.class_name}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Mã định danh: {activeChild.moet_student_code} · Quan hệ: {activeChild.relationship}
                      </div>
                    </div>
                    {childrenList.length > 1 && (
                      <select
                        value={activeChild.student_id}
                        onChange={(e) => setSelectedChildId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-[#BAE6FD] rounded-lg bg-white text-[#0284C7] font-semibold"
                      >
                        {childrenList.map((c: any) => (
                          <option key={c.student_id} value={c.student_id}>
                            {c.full_name} (Lớp {c.class_name})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {isParent && (
                  <form onSubmit={submitLeave} className="space-y-2.5 mb-4">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Nghỉ từ ngày</label>
                        <input
                          type="date"
                          required
                          value={leaveFromDate}
                          onChange={(e) => {
                            setLeaveFromDate(e.target.value);
                            if (leaveToDate < e.target.value) setLeaveToDate(e.target.value);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Đến hết ngày</label>
                        <input
                          type="date"
                          required
                          value={leaveToDate}
                          min={leaveFromDate}
                          onChange={(e) => setLeaveToDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2 p-2 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                      <input
                        required
                        value={leaveReason}
                        onChange={(e) => setLeaveReason(e.target.value)}
                        placeholder="Nhập lý do xin nghỉ học..."
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        Gửi đơn phép
                      </button>
                    </div>
                  </form>
                )}

                <FilterBar
                  searchValue={leaveSearch}
                  onSearchChange={setLeaveSearch}
                  searchPlaceholder="Tìm học sinh, phụ huynh, lý do nghỉ..."
                  selects={[
                    {
                      id: "leave-status",
                      ariaLabel: "Lọc trạng thái đơn xin phép",
                      value: leaveFilterStatus,
                      onChange: setLeaveFilterStatus,
                      options: [
                        { value: "ALL", label: "Tất cả đơn" },
                        { value: "PENDING", label: "Chờ duyệt" },
                        { value: "APPROVED", label: "Đã duyệt" },
                        { value: "REJECTED", label: "Từ chối" },
                      ],
                    },
                  ]}
                  resultCount={filteredLeaveRequests.length}
                  totalCount={(parentData?.requests || []).length}
                  onReset={() => {
                    setLeaveSearch("");
                    setLeaveFilterStatus("ALL");
                  }}
                />

                {filteredLeaveRequests.length === 0 ? (
                  <div className="py-4 text-sm text-slate-500">
                    {(parentData?.requests || []).length === 0
                      ? "Chưa có đơn xin nghỉ phép nào."
                      : "Không có đơn xin phép nào khớp điều kiện lọc."}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredLeaveRequests.map((r: any) => (
                      <div
                        key={r.request_id}
                        className="p-3.5 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900">
                            {r.applicant_name}
                            {r.student_name && (
                              <span className="text-xs font-normal text-[#0284C7] ml-1.5">
                                · HS {r.student_name} {r.class_name ? `(Lớp ${r.class_name})` : ""}
                              </span>
                            )}
                          </div>
                          {r.from_date && (
                            <div className="text-xs font-mono text-slate-500 mt-0.5">
                              Thời gian: {String(r.from_date).slice(0, 10)} →{" "}
                              {String(r.to_date || r.from_date).slice(0, 10)}
                            </div>
                          )}
                          <div className="text-xs text-slate-600 mt-0.5">{r.reason}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusBadge code={r.status} />
                          {canApproveLeave && r.status === "PENDING" && (
                            <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                              <button
                                type="button"
                                onClick={() => reviewRequest(r.request_id, "APPROVED")}
                                className="px-3 py-1 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                              >
                                Duyệt đơn
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewRequest(r.request_id, "REJECTED")}
                                className="px-3 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>

            <div className="lg:col-span-6">
              <SectionCard
                title="Sổ đồng thuận dữ liệu cá nhân trẻ em"
                subtitle={
                  isParent
                    ? "Phụ huynh chủ động cấp hoặc rút lại sự đồng ý theo từng mục đích sử dụng"
                    : "Trạng thái đồng thuận dữ liệu do phụ huynh thiết lập theo Luật BVDLCN 91/2025"
                }
                moduleTag="M7.2"
              >
                <FilterBar
                  searchValue={consentSearch}
                  onSearchChange={setConsentSearch}
                  searchPlaceholder="Tìm mục đích sử dụng dữ liệu, học sinh..."
                  selects={[
                    {
                      id: "consent-state",
                      ariaLabel: "Lọc trạng thái đồng thuận",
                      value: consentFilterState,
                      onChange: setConsentFilterState,
                      options: [
                        { value: "ALL", label: "Tất cả mục đích" },
                        { value: "GRANTED", label: "Đang đồng ý" },
                        { value: "REVOKED", label: "Đã rút đồng ý" },
                      ],
                    },
                  ]}
                  resultCount={filteredConsents.length}
                  totalCount={(parentData?.consents || []).length}
                  onReset={() => {
                    setConsentSearch("");
                    setConsentFilterState("ALL");
                  }}
                />

                {filteredConsents.length === 0 ? (
                  <div className="py-4 text-sm text-slate-500">
                    {(parentData?.consents || []).length === 0
                      ? "Chưa có thiết lập đồng thuận dữ liệu nào được ghi nhận."
                      : "Không có bản ghi đồng thuận nào khớp điều kiện lọc."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredConsents.map((c: any) => {
                      const effectiveGranted =
                        optimisticConsents[`${c.student_id}:${c.purpose_code}`] ?? Boolean(c.granted);
                      return (
                      <div
                        key={c.consent_id}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{c.purpose_description}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {c.student_name && <strong className="text-slate-700 mr-1.5">{c.student_name} ·</strong>}
                            Mã mục đích: <span className="font-mono">{c.purpose_code}</span> · Lưu {c.retention_months}{" "}
                            tháng
                          </div>
                        </div>
                        {isParent ? (
                          <div className="p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleConsent(c.student_id, c.purpose_code, !effectiveGranted)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                effectiveGranted
                                  ? "bg-[#ECFDF5] text-[#065F46] border-[#34D399] hover:bg-[#059669] hover:text-white"
                                  : "bg-[#FEF2F2] text-[#B91C1C] border-[#F87171] hover:bg-[#DC2626] hover:text-white"
                              }`}
                            >
                              {effectiveGranted ? "Đang đồng ý (Bấm tắt)" : "Đã tắt (Bấm bật)"}
                            </button>
                          </div>
                        ) : (
                          <StatusBadge
                            code={effectiveGranted ? "APPROVED" : "DISMISSED_FALSE_POSITIVE"}
                            customLabel={effectiveGranted ? "PH đã đồng ý" : "PH đã rút"}
                          />
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </SectionCard>
            </div>
          </div>

          {isParent && activeChild && (
            <SectionCard
              title={`Kết quả học tập & Học bạ số của em ${activeChild.full_name}`}
              subtitle="Chỉ hiển thị điểm số và gói Học bạ số pháp lý của đúng người con được xác thực giám hộ (ABAC)"
              moduleTag="M1.4 · M3.2 · M3.3"
            >
              <div className="space-y-4">
                {(parentData?.scores || []).filter((s: any) => s.student_id === activeChild.student_id).length === 0 ? (
                  <div className="text-sm text-slate-500">Chưa có dữ liệu điểm công bố cho học sinh này.</div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="py-2.5 px-4">Môn học</th>
                          <th className="py-2.5 px-2.5 text-center">TX1</th>
                          <th className="py-2.5 px-2.5 text-center">TX2</th>
                          <th className="py-2.5 px-2.5 text-center">TX3</th>
                          <th className="py-2.5 px-2.5 text-center">TX4</th>
                          <th className="py-2.5 px-2.5 text-center">Giữa kỳ</th>
                          <th className="py-2.5 px-2.5 text-center">Cuối kỳ</th>
                          <th className="py-2.5 px-3 text-center">ĐTB kỳ</th>
                          <th className="py-2.5 px-4">Nhận xét giáo viên bộ môn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[13px]">
                        {(parentData?.scores || [])
                          .filter((s: any) => s.student_id === activeChild.student_id)
                          .map((g: any) => (
                            <tr key={g.entry_id}>
                              <td className="py-2.5 px-4 font-semibold text-[#0284C7]">
                                {SUBJECT_NAMES[g.subject_code] || g.subject_code}
                              </td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.tx1 ?? "—"}</td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.tx2 ?? "—"}</td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.tx3 ?? "—"}</td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.tx4 ?? "—"}</td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.midterm_score ?? "—"}</td>
                              <td className="py-2.5 px-2.5 text-center font-mono">{g.final_score ?? "—"}</td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-[#065F46]">
                                {g.semester_avg ?? "—"}
                              </td>
                              <td className="py-2.5 px-4 text-slate-600">{g.teacher_comment || "—"}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {(parentData?.transcripts || []).filter((t: any) => t.student_id === activeChild.student_id).map(
                  (tr: any) => (
                    <div
                      key={tr.transcript_id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <FileSignature className="w-4 h-4 text-[#0284C7]" />
                        <span className="font-semibold text-slate-900">
                          Học bạ số pháp lý phiên bản v{tr.version_no}
                        </span>
                        <span className="font-mono text-slate-400">
                          · SHA-256: {String(tr.sha256_digest).slice(0, 16)}…
                        </span>
                      </div>
                      <StatusBadge code={tr.status} />
                    </div>
                  )
                )}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {canSeeFinanceTab && subTab === "FINANCE" && (
        <SectionCard
          title="Danh sách khoản thu & Hóa đơn điện tử"
          subtitle="Tự động khấu trừ miễn giảm chính sách và gạch nợ tức thời qua mã VietQR định danh"
          moduleTag="M3.4"
        >
          <FilterBar
            searchValue={finSearch}
            onSearchChange={setFinSearch}
            searchPlaceholder="Tìm học sinh, khoản thu, mã VietQR, số hóa đơn..."
            selects={[
              {
                id: "fin-status",
                ariaLabel: "Lọc trạng thái thanh toán",
                value: finFilterStatus,
                onChange: setFinFilterStatus,
                options: [
                  { value: "ALL", label: "Tất cả khoản thu" },
                  { value: "UNPAID", label: "Chưa thanh toán" },
                  { value: "PAID", label: "Đã thanh toán" },
                ],
              },
            ]}
            resultCount={filteredInvoices.length}
            totalCount={(resourceData?.invoices || []).length}
            onReset={() => {
              setFinSearch("");
              setFinFilterStatus("ALL");
            }}
          />

          {filteredInvoices.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {(resourceData?.invoices || []).length === 0
                ? "Chưa có khoản thu nào trong học kỳ hiện tại."
                : "Không có khoản thu nào khớp với điều kiện lọc."}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInvoices.map((inv: any) => (
                <div
                  key={inv.invoice_id}
                  className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {inv.student_name} — {inv.title}
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-3">
                      <span>
                        Số tiền cần đóng:{" "}
                        <strong className="font-mono text-slate-900">
                          {Number(inv.net_amount).toLocaleString("vi-VN")} đ
                        </strong>
                      </span>
                      <span className="font-mono text-slate-500">Mã VietQR: {inv.vietqr_dynamic_ref}</span>
                      {inv.einvoice_no && <span className="font-mono text-[#065F46]">HĐĐT: {inv.einvoice_no}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 p-1.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                    <StatusBadge code={inv.status} />
                    {canSettleInvoice && inv.status === "UNPAID" && (
                      <button
                        type="button"
                        onClick={() => payVietQr(inv.invoice_id)}
                        className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                      >
                        Thanh toán VietQR
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {canSeeHealthAssetsTab && subTab === "HEALTH_ASSETS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canViewHealth && (
            <div className={canViewAssets ? "lg:col-span-6" : "lg:col-span-12"}>
              <SectionCard
                title="Hồ sơ sức khỏe & Lưu ý bán trú"
                subtitle="Chi tiết bệnh án được mã hóa riêng; chỉ nhân viên Y tế học đường mới mở khóa được nội dung gốc"
                moduleTag="M3.4 · M7.1"
              >
                <FilterBar
                  searchValue={healthSearch}
                  onSearchChange={setHealthSearch}
                  searchPlaceholder="Tìm học sinh, mã BHYT, lưu ý dị ứng..."
                  resultCount={filteredHealthRecords.length}
                  totalCount={(resourceData?.healthRecords || []).length}
                  onReset={() => setHealthSearch("")}
                />

                {filteredHealthRecords.length === 0 ? (
                  <div className="py-4 text-sm text-slate-500">Không tìm thấy hồ sơ sức khỏe khớp điều kiện lọc.</div>
                ) : (
                  <div className="space-y-3">
                    {filteredHealthRecords.map((h: any) => (
                    <div key={h.record_id} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                          <HeartPulse className="w-4 h-4 text-[#991B1B]" />
                          {h.student_name}
                        </span>
                        <span className="font-mono text-xs text-slate-500">{h.bhyt_code_masked}</span>
                      </div>
                      <div className="text-xs text-[#92400E] font-medium">
                        Dị ứng / Bán trú: {h.allergy_canteen_flag}
                      </div>
                      <div className="text-xs text-slate-600">Thể chất: {h.pe_safety_flag}</div>
                      {role === "SCHOOL_NURSE" && (
                        <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] font-medium mt-1">
                          Bệnh án giải mã KMS: {h.medical_detail}
                        </div>
                      )}
                    </div>
                  ))}
                  </div>
                )}
              </SectionCard>
            </div>
          )}

          {canViewAssets && (
            <div className={canViewHealth ? "lg:col-span-6" : "lg:col-span-12"}>
              <SectionCard
                title="Thiết bị phòng học thông minh"
                subtitle="Quét mã QR tại lớp để báo kỹ thuật kiểm tra và gợi ý phòng học thay thế"
                moduleTag="M3.4"
              >
                <FilterBar
                  searchValue={assetSearch}
                  onSearchChange={setAssetSearch}
                  searchPlaceholder="Tìm tên thiết bị, mã QR, phòng học..."
                  selects={[
                    {
                      id: "asset-status",
                      ariaLabel: "Lọc tình trạng thiết bị",
                      value: assetFilterStatus,
                      onChange: setAssetFilterStatus,
                      options: [
                        { value: "ALL", label: "Tất cả tình trạng" },
                        { value: "GOOD", label: "Hoạt động tốt" },
                        { value: "MAINTENANCE_NEEDED", label: "Cần kiểm tra / bảo trì" },
                      ],
                    },
                  ]}
                  resultCount={filteredAssets.length}
                  totalCount={(resourceData?.assets || []).length}
                  onReset={() => {
                    setAssetSearch("");
                    setAssetFilterStatus("ALL");
                  }}
                />

                <div className="space-y-3">
                  {filteredAssets.length === 0 ? (
                    <div className="py-4 text-sm text-slate-500">Không tìm thấy thiết bị nào khớp điều kiện lọc.</div>
                  ) : (
                    filteredAssets.map((a: any) => (
                    <div
                      key={a.asset_id}
                      className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                          <Wrench className="w-4 h-4 text-[#0284C7]" />
                          {a.asset_name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono mt-1">
                          {a.qr_code} · Phòng {a.room_code} · {a.usage_hours} giờ sử dụng
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                        <StatusBadge code={a.health_status} />
                        {a.health_status === "MAINTENANCE_NEEDED" ? (
                          <button
                            type="button"
                            onClick={() => resolveMaintenance(a.asset_id)}
                            className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                          >
                            Nghiệm thu xong
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => reportQrTicket(a.asset_id)}
                            className="px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-xs font-bold text-[#0369A1] cursor-pointer"
                          >
                            Báo bảo trì
                          </button>
                        )}
                      </div>
                    </div>
                    ))
                  )}
                  {(resourceData?.maintenanceTickets || []).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Phiếu bảo trì gần nhất:</div>
                      {(resourceData?.maintenanceTickets || []).slice(0, 3).map((tk: any) => (
                        <div
                          key={tk.ticket_id}
                          className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                        >
                          <span className="text-slate-700 truncate">
                            <strong>{tk.room_code}:</strong> {tk.issue_description}
                          </span>
                          <StatusBadge
                            code={tk.status === "RESOLVED" ? "APPROVED" : "PENDING"}
                            customLabel={tk.status === "RESOLVED" ? "Đã xử lý" : "Đang mở"}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>
          )}

          {canViewAssets && (sisData?.classes || []).length > 0 && (
            <div className="lg:col-span-12">
              <ClassManagementPanel
                sisData={sisData}
                onRefresh={onRefresh}
                notify={notify}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type AdminSubTab = "PEOPLE" | "INFRA_SYNC" | "WORM_AUDIT" | "ARCHITECTURE";

export function AdminArchitectureAndSecurityPanel({
  archData,
  outboxData,
  wormData,
  opsInfraData,
  peopleData,
  onRefresh,
  onDirectoryChanged,
  notify,
}: {
  archData: any;
  outboxData: any;
  wormData: any;
  opsInfraData: any;
  peopleData?: any;
  onRefresh: () => Promise<void>;
  onDirectoryChanged?: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const isSchoolAdmin = profile?.primary_role === "SCHOOL_ADMIN";
  const canManageAllPeople = isSchoolAdmin || profile?.primary_role === "PRINCIPAL";
  const [subTab, setSubTab] = useState<AdminSubTab>("INFRA_SYNC");

  useEffect(() => {
    if (!canManageAllPeople && subTab === "PEOPLE") {
      setSubTab("INFRA_SYNC");
    }
    if (!isSchoolAdmin && subTab === "WORM_AUDIT") {
      setSubTab("INFRA_SYNC");
    }
  }, [canManageAllPeople, isSchoolAdmin, subTab]);

  // Bộ lọc cho các tab Quản trị & An toàn thông tin
  const [outboxSearch, setOutboxSearch] = useState("");
  const [outboxFilterStatus, setOutboxFilterStatus] = useState("ALL");
  const [vlanSearch, setVlanSearch] = useState("");

  const [wormSearch, setWormSearch] = useState("");
  const [wormFilterRole, setWormFilterRole] = useState("ALL");

  const [archSearch, setArchSearch] = useState("");
  const [archFilterLayer, setArchFilterLayer] = useState("ALL");

  const filteredOutboxEvents = useMemo(() => {
    return (outboxData?.events || []).filter((ev: any) => {
      if (outboxFilterStatus !== "ALL" && ev.status !== outboxFilterStatus) return false;
      return matchesVietnameseSearch(
        [ev.event_type, ev.target_connector, ev.idempotency_key, ev.last_error],
        outboxSearch
      );
    });
  }, [outboxData?.events, outboxFilterStatus, outboxSearch]);

  const filteredVlans = useMemo(() => {
    return (opsInfraData?.vlanSegments || []).filter((v: any) =>
      matchesVietnameseSearch([v.vlan_name, v.cidr_subnet, v.isolation_policy], vlanSearch)
    );
  }, [opsInfraData?.vlanSegments, vlanSearch]);

  const wormRoles = useMemo(() => {
    const roles = new Set<string>();
    for (const w of wormData?.records || []) {
      if (w.actor_role) roles.add(w.actor_role);
    }
    return Array.from(roles);
  }, [wormData?.records]);

  const filteredWormRecords = useMemo(() => {
    return (wormData?.records || []).filter((w: any) => {
      if (wormFilterRole !== "ALL" && w.actor_role !== wormFilterRole) return false;
      return matchesVietnameseSearch(
        [
          w.seq_no,
          w.action_code,
          w.actor_role,
          formatRoleName(w.actor_role),
          cleanMojibakeDisplay(w.reason),
          w.target_entity,
          w.curr_hash,
        ],
        wormSearch
      );
    });
  }, [wormData?.records, wormFilterRole, wormSearch]);

  const filteredArchModules = useMemo(() => {
    return (archData?.modules || []).filter((m: any) => {
      if (archFilterLayer !== "ALL" && String(m.layer) !== archFilterLayer) return false;
      return matchesVietnameseSearch([m.code, m.name, m.ssot, m.metric, `Lớp ${m.layer}`], archSearch);
    });
  }, [archData?.modules, archFilterLayer, archSearch]);

  const dlqCount = (outboxData?.events || []).filter((e: any) => e.status === "DLQ").length;

  const replayDlq = async (eventId: string) => {
    try {
      await api.request(`/integration/dlq/${eventId}/replay`, { method: "POST" });
      notify("Đã chuẩn hoá mã danh mục và đồng bộ lại bản ghi lỗi thành công.");
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  const runMoetRecon = async () => {
    try {
      const r = await api.request("/integration/reconcile-moet", { method: "POST" });
      notify(
        r.status === "MATCHED_100"
          ? `Đối soát CSDL ngành Giáo dục khớp 100% (${r.local_total_count} hồ sơ học bạ).`
          : `Phát hiện ${r.discrepancy_count} bản ghi chờ xử lý lại trong hàng đợi lỗi.`
      );
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  const simulateMalwareQuarantine = async () => {
    try {
      const scan = await api.request("/security/quarantine/scan", {
        method: "POST",
        body: JSON.stringify({
          filename: "tai-lieu-gia-mao.pdf",
          declaredMime: "application/pdf",
          headerHexSample: "4D5A900003000000",
        }),
      });
      notify(`Cổng kiểm dịch tệp (M7.4) đã cô lập tệp .exe giả mạo .pdf: ${scan.threat_reason}`, true);
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
      void onRefresh();
    }
  };

  const simulateDbaTamperWorm = async () => {
    try {
      await api.request("/security/worm-audit/simulate-tamper", { method: "POST" });
    } catch (err: any) {
      notify(`Đã chặn hành vi sửa/xóa nhật ký kiểm toán đúng thiết kế: ${err.message}`, true);
    } finally {
      void onRefresh();
    }
  };

  const simulateTenantSpoofing = async () => {
    try {
      await api.request("/sis/overview", {}, "99999999-9999-4999-8999-999999999999");
    } catch (err: any) {
      notify(`Đã chặn truy cập giả mạo mã trường học: ${err.message}`, true);
    } finally {
      void onRefresh();
    }
  };

  const runDrDrill = async () => {
    try {
      const d = await api.request("/security/dr-drill", { method: "POST", body: JSON.stringify({}) });
      notify(
        `Hoàn tất diễn tập sao lưu khôi phục: RPO = ${d.measured_rpo_minutes} phút, RTO = ${d.measured_rto_minutes} phút.`
      );
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    }
  };

  return (
    <div>
      <PageHeader
        title="Quản trị hệ thống & An toàn thông tin"
        description={
          isSchoolAdmin
            ? "Giám sát cô lập dữ liệu giữa các trường học, đối soát liên thông Bộ GDĐT, phân vùng mạng VLAN và kiểm tra nhật ký kiểm toán bất biến."
            : "Giám sát cô lập dữ liệu giữa các trường học, đối soát liên thông Bộ GDĐT và trạng thái phân vùng mạng VLAN."
        }
        actions={
          <div className="flex flex-wrap gap-2 p-2 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
            <button
              type="button"
              onClick={simulateMalwareQuarantine}
              className="px-3 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
            >
              Kiểm thử chặn tệp giả mạo (.exe)
            </button>
            <button
              type="button"
              onClick={simulateTenantSpoofing}
              className="px-3 py-1.5 rounded-lg border border-[#F59E0B] bg-[#FEF3C7] hover:bg-[#D97706] hover:text-white text-[#92400E] text-xs font-bold cursor-pointer"
            >
              Kiểm thử chặn giả mạo trường
            </button>
            {isSchoolAdmin && (
              <button
                type="button"
                onClick={simulateDbaTamperWorm}
                className="px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
              >
                Kiểm thử khóa chống xóa nhật ký
              </button>
            )}
          </div>
        }
      />

      <SegmentedTabs<AdminSubTab>
        active={subTab}
        onChange={setSubTab}
        tabs={[
          ...(canManageAllPeople
            ? [
                {
                  id: "PEOPLE" as AdminSubTab,
                  label: `Sửa thông tin mọi người (${peopleData?.summary?.totalPeople ?? peopleData?.people?.length ?? 0})`,
                },
              ]
            : []),
          { id: "INFRA_SYNC", label: "Cô lập RLS, Đồng bộ & Mạng VLAN", badge: dlqCount },
          ...(isSchoolAdmin
            ? [{ id: "WORM_AUDIT" as AdminSubTab, label: `Nhật ký kiểm toán (${wormData?.totalRecords ?? 0})` }]
            : []),
          { id: "ARCHITECTURE", label: "Trạng thái 31 phân hệ" },
        ]}
      />

      {canManageAllPeople && subTab === "PEOPLE" && (
        <PeopleDirectoryAdminPanel
          initialData={peopleData}
          onRefresh={onRefresh}
          onDirectoryChanged={onDirectoryChanged}
          notify={notify}
          embedded
        />
      )}

      {subTab === "INFRA_SYNC" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Chế độ kết nối cơ sở dữ liệu</div>
              <div className="font-mono font-bold text-sm text-[#0284C7] mt-1.5">
                {archData?.databaseMode || "CLOUD_SUPABASE_EDGE_RLS"}
              </div>
              <div className="text-xs text-slate-500 mt-1">PostgreSQL 17 · Singapore</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Cô lập dữ liệu đa trường (FORCE RLS)</div>
              <div className="font-mono font-bold text-sm text-[#065F46] mt-1.5">
                Rò rỉ chéo = {archData?.rlsProof?.crossTenantLeakedCount ?? 0} bản ghi
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Tổng số trường trên cụm: {archData?.rlsProof?.totalTenantsInCluster ?? 2}
              </div>
            </div>
            {isSchoolAdmin ? (
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Toàn vẹn chuỗi băm nhật ký WORM</div>
                <div className="font-bold text-sm text-[#065F46] mt-1.5">
                  {wormData?.chainIntact ? "Nguyên vẹn 100% (SHA-256)" : "Đang kiểm tra"}
                </div>
                <div className="text-xs text-slate-500 mt-1">{wormData?.totalRecords ?? 0} bản ghi đã niêm phong</div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Hạ tầng phân vùng mạng VLAN</div>
                <div className="font-bold text-sm text-[#065F46] mt-1.5">
                  {(opsInfraData?.vlanSegments || []).length || 5} phân vùng VLAN cô lập
                </div>
                <div className="text-xs text-slate-500 mt-1">Tách biệt máy chủ học vụ, phòng thi &amp; IoT</div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              <SectionCard
                title="Hàng đợi liên thông & Đối soát Bộ GDĐT"
                subtitle="Đảm bảo không mất gói tin và tự động xử lý lại khi cổng ngoài bận"
                moduleTag="M6.3 · M6.4"
                headerRight={
                  <button
                    type="button"
                    onClick={runMoetRecon}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Đối soát CSDL ngành
                  </button>
                }
              >
                <FilterBar
                  searchValue={outboxSearch}
                  onSearchChange={setOutboxSearch}
                  searchPlaceholder="Tìm sự kiện, mã đối chiếu, chi tiết lỗi..."
                  selects={[
                    {
                      id: "outbox-status",
                      ariaLabel: "Lọc trạng thái hàng đợi",
                      value: outboxFilterStatus,
                      onChange: setOutboxFilterStatus,
                      options: [
                        { value: "ALL", label: "Tất cả trạng thái" },
                        { value: "DELIVERED", label: "Đã đồng bộ" },
                        { value: "DLQ", label: "Lỗi cần xử lý (DLQ)" },
                        { value: "PENDING", label: "Đang chờ gửi" },
                      ],
                    },
                  ]}
                  resultCount={filteredOutboxEvents.length}
                  totalCount={(outboxData?.events || []).length}
                  onReset={() => {
                    setOutboxSearch("");
                    setOutboxFilterStatus("ALL");
                  }}
                />

                <div className="space-y-2.5">
                  {filteredOutboxEvents.length === 0 ? (
                    <div className="py-4 text-xs text-slate-500">Không có gói tin nào khớp điều kiện lọc.</div>
                  ) : (
                    filteredOutboxEvents.slice(0, 12).map((ev: any) => (
                    <div
                      key={ev.event_id}
                      className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900 truncate">
                          {ev.event_type} → {ev.target_connector}
                        </div>
                        <div className="font-mono text-slate-500 truncate mt-0.5">{ev.idempotency_key}</div>
                        {ev.last_error && <div className="text-[#991B1B] mt-1">{ev.last_error}</div>}
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        <StatusBadge code={ev.status} />
                        {ev.status === "DLQ" && (
                          <button
                            type="button"
                            onClick={() => replayDlq(ev.event_id)}
                            className="px-3 py-1 rounded-lg bg-[#D97706] hover:bg-[#B45309] border border-[#92400E] text-white font-bold cursor-pointer"
                          >
                            Đồng bộ lại
                          </button>
                        )}
                      </div>
                    </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </div>

            <div className="lg:col-span-6">
              <SectionCard
                title="Phân vùng 5 mạng VLAN & Sao lưu khôi phục"
                subtitle="Tách biệt hoàn toàn mạng máy chủ học vụ, phòng thi, giáo viên, IoT và khách"
                moduleTag="M7.5 · M7.6"
                headerRight={
                  <button
                    type="button"
                    onClick={runDrDrill}
                    className="px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                  >
                    Diễn tập khôi phục DR
                  </button>
                }
              >
                <FilterBar
                  searchValue={vlanSearch}
                  onSearchChange={setVlanSearch}
                  searchPlaceholder="Tìm tên VLAN, dải IP, chính sách cô lập..."
                  resultCount={filteredVlans.length}
                  totalCount={(opsInfraData?.vlanSegments || []).length}
                  onReset={() => setVlanSearch("")}
                />

                <div className="space-y-2.5">
                  {filteredVlans.length === 0 ? (
                    <div className="py-4 text-xs text-slate-500">Không có phân vùng VLAN nào khớp bộ lọc.</div>
                  ) : (
                    filteredVlans.map((v: any) => (
                    <div
                      key={v.segment_id}
                      className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {v.vlan_name}{" "}
                          <span className="font-mono text-xs font-normal text-slate-500">({v.cidr_subnet})</span>
                        </div>
                        <div className="text-slate-600 mt-0.5">{v.isolation_policy}</div>
                      </div>
                      <span className="font-mono font-semibold text-[#065F46] shrink-0">
                        {v.active_devices} thiết bị
                      </span>
                    </div>
                    ))
                  )}
                  {(opsInfraData?.drDrills || []).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Kết quả diễn tập gần nhất:</div>
                      {(opsInfraData?.drDrills || []).slice(0, 2).map((dr: any) => (
                        <div
                          key={dr.drill_id}
                          className="p-2.5 rounded-lg bg-[#ECFDF5]/60 border border-[#A7F3D0] flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-slate-800 truncate">{dr.scenario_name}</span>
                          <span className="font-mono font-semibold text-[#065F46] shrink-0 ml-2">
                            RPO {dr.measured_rpo_minutes}p · RTO {dr.measured_rto_minutes}p
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>
          </div>
        </div>
      )}

      {isSchoolAdmin && subTab === "WORM_AUDIT" && (
        <SectionCard
          title="Nhật ký kiểm toán bất biến (WORM SHA-256)"
          subtitle="Mọi thao tác nhạy cảm đều nối chuỗi mã băm mật mã và bị khóa cứng sửa/xóa bởi Trigger PostgreSQL"
          moduleTag="M7.3"
          noPadding
        >
          <div className="p-4 border-b border-slate-100">
            <FilterBar
              className=""
              searchValue={wormSearch}
              onSearchChange={setWormSearch}
              searchPlaceholder="Tìm mã sự kiện, chi tiết lý do, mã băm SHA-256..."
              selects={[
                {
                  id: "worm-role",
                  ariaLabel: "Lọc theo vai trò thực hiện",
                  value: wormFilterRole,
                  onChange: setWormFilterRole,
                  options: [
                    { value: "ALL", label: "Tất cả vai trò" },
                    ...wormRoles.map((r) => ({
                      value: r,
                      label: formatRoleName(r),
                    })),
                  ],
                },
              ]}
              resultCount={filteredWormRecords.length}
              totalCount={(wormData?.records || []).length}
              onReset={() => {
                setWormSearch("");
                setWormFilterRole("ALL");
              }}
            />
          </div>

          {filteredWormRecords.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Không tìm thấy bản ghi nhật ký kiểm toán nào khớp điều kiện lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Thứ tự</th>
                    <th className="py-3 px-4">Sự kiện</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Chi tiết lý do</th>
                    <th className="py-3 px-4">Mã băm SHA-256</th>
                    <th className="py-3 px-4 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredWormRecords.slice(0, 30).map((w: any) => (
                    <tr key={w.audit_id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-slate-500">#{w.seq_no}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#0284C7]">{w.action_code}</td>
                      <td className="py-3 px-4 text-slate-700">{formatRoleName(w.actor_role)}</td>
                      <td className="py-3 px-4 text-slate-600 max-w-sm truncate">
                        {cleanMojibakeDisplay(w.reason || w.target_entity)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400">
                        {String(w.curr_hash).slice(0, 16)}…
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 whitespace-nowrap">
                        {new Date(w.recorded_at).toLocaleString("vi-VN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {subTab === "ARCHITECTURE" && (
        <SectionCard
          title="Danh mục 31 phân hệ trên 7 lớp kiến trúc"
          subtitle="Trạng thái kết nối trực tiếp với các bảng dữ liệu trên Cloud Supabase"
        >
          <FilterBar
            searchValue={archSearch}
            onSearchChange={setArchSearch}
            searchPlaceholder="Tìm mã phân hệ (M1.1..M7.6), tên phân hệ, bảng dữ liệu..."
            selects={[
              {
                id: "arch-layer",
                ariaLabel: "Lọc theo lớp kiến trúc",
                value: archFilterLayer,
                onChange: setArchFilterLayer,
                options: [
                  { value: "ALL", label: "Tất cả 7 lớp kiến trúc" },
                  { value: "1", label: "Lớp 1 · Cổng giao diện theo vai trò" },
                  { value: "2", label: "Lớp 2 · Định danh SSO, VNeID & ABAC" },
                  { value: "3", label: "Lớp 3 · Học vụ SIS, Sổ điểm & Học bạ" },
                  { value: "4", label: "Lớp 4 · LMS, LCMS, Khảo thí & Lớp thông minh" },
                  { value: "5", label: "Lớp 5 · AI có kiểm soát, Cảnh báo & BI" },
                  { value: "6", label: "Lớp 6 · Dữ liệu chủ, RLS & Liên thông Bộ" },
                  { value: "7", label: "Lớp 7 · Bảo mật, Luật 91, WORM & Mạng VLAN" },
                ],
              },
            ]}
            resultCount={filteredArchModules.length}
            totalCount={(archData?.modules || []).length}
            onReset={() => {
              setArchSearch("");
              setArchFilterLayer("ALL");
            }}
          />

          {filteredArchModules.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              Không có phân hệ nào khớp với điều kiện lọc hiện tại.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredArchModules.map((m: any) => (
                <div
                  key={m.code}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      Lớp {m.layer} · {m.code}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{m.name}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">{m.ssot}</div>
                  </div>
                  <StatusBadge code="APPROVED" customLabel={m.metric} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
