import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Inbox,
  KeyRound,
  Mail,
  MailCheck,
  MessageSquareReply,
  Send,
  Settings,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  FilterBar,
  formatRoleName,
  matchesVietnameseSearch,
  PageHeader,
  SectionCard,
  SegmentedTabs,
  StatusBadge,
} from "./ui/SharedUi";

const FEEDBACK_CATEGORIES: Record<string, string> = {
  HOC_TAP_GIANG_DAY: "Học tập, bài giảng & lịch học",
  CHUYEN_CAN_NE_NEP: "Chuyên cần, nề nếp & tâm lý học đường",
  CO_SO_VAT_CHAT_BAN_TRU: "Phòng học thông minh, bán trú & y tế",
  GOP_Y_DIEU_HANH_BGH: "Góp ý & kiến nghị trực tiếp Ban Giám hiệu",
};

type StaffMailTab = "INBOX" | "GMAIL_SETUP";
type SenderMailTab = "COMPOSE" | "MY_SENT";

export interface GmailFeedbackViewProps {
  mailFeedbackData: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
  /** Nhúng bên trong cổng khác (ẩn PageHeader lớn nếu embedded=true) */
  embedded?: boolean;
}

export function GmailFeedbackPortalPanel({
  mailFeedbackData,
  onRefresh,
  notify,
  embedded = false,
}: GmailFeedbackViewProps) {
  const { profile } = useAuth();
  const role = profile?.primary_role || "STUDENT";
  const currentUserId = profile?.sub || "";
  const isStaffOrLeader = [
    "PRINCIPAL",
    "VICE_PRINCIPAL",
    "HEAD_OF_DEPT",
    "HOMEROOM_TEACHER",
    "SUBJECT_TEACHER",
    "REGISTRAR",
  ].includes(role);
  const isLeadership = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const isParent = role === "PARENT";
  const isStudent = role === "STUDENT";

  const [staffTab, setStaffTab] = useState<StaffMailTab>("INBOX");
  const [senderTab, setSenderTab] = useState<SenderMailTab>("COMPOSE");

  // --- State Cài đặt Gmail cho Giáo viên & Hiệu trưởng ---
  const [gmailAddress, setGmailAddress] = useState("");
  const [displayTitle, setDisplayTitle] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [autoSendAck, setAutoSendAck] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  // --- State Gửi phản ánh của Học sinh & Phụ huynh ---
  const [recipientGroupFilter, setRecipientGroupFilter] = useState<"ALL" | "LEADERSHIP" | "TEACHERS">("ALL");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [selectedRecipientId, setSelectedRecipientId] = useState("");
  const [senderReplyEmail, setSenderReplyEmail] = useState(profile?.email || "");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [category, setCategory] = useState("HOC_TAP_GIANG_DAY");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [submittingThread, setSubmittingThread] = useState(false);

  // --- State Hộp thư & Trả lời trực tiếp về Mail ---
  const [threadSearch, setThreadSearch] = useState("");
  const [threadStatusFilter, setThreadStatusFilter] = useState("ALL");
  const [threadScopeFilter, setThreadScopeFilter] = useState<"FOR_ME" | "ALL_SCHOOL">("FOR_ME");
  const [activeReplyThreadId, setActiveReplyThreadId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [markResolvedByThread, setMarkResolvedByThread] = useState<Record<string, boolean>>({});
  const [sendingReplyThreadId, setSendingReplyThreadId] = useState<string | null>(null);

  const [optimisticThreads, setOptimisticThreads] = useState<any[]>([]);
  const [optimisticReplies, setOptimisticReplies] = useState<Record<string, any[]>>({});
  const [optimisticThreadStatuses, setOptimisticThreadStatuses] = useState<Record<string, string>>({});

  // Đồng bộ dữ liệu cấu hình Gmail hiện tại của Giáo viên / Hiệu trưởng vào form
  useEffect(() => {
    const cfg = mailFeedbackData?.myMailConfig;
    if (cfg) {
      setGmailAddress(cfg.gmail_address || "");
      setDisplayTitle(cfg.display_title || "");
      setIsActive(Boolean(cfg.is_active));
      setAutoSendAck(Boolean(cfg.auto_send_ack));
    } else if (isStaffOrLeader && profile) {
      const suggestedUser = (profile.email || "giaovien").split("@")[0].replace(/[^a-z0-9._-]/gi, "");
      setGmailAddress((prev) => prev || `${suggestedUser}.cva@gmail.com`);
      setDisplayTitle(
        (prev) =>
          prev ||
          `${formatRoleName(profile.primary_role)} — Tiếp nhận phản ánh & trao đổi trực tiếp với Phụ huynh, Học sinh`
      );
      setIsActive(true);
      setAutoSendAck(true);
    }
  }, [mailFeedbackData?.myMailConfig, isStaffOrLeader, profile]);

  useEffect(() => {
    if (profile?.email && !senderReplyEmail) {
      setSenderReplyEmail(profile.email);
    }
  }, [profile?.email, senderReplyEmail]);

  const availableRecipients: any[] = mailFeedbackData?.availableRecipients || [];
  const linkedStudents: any[] = mailFeedbackData?.linkedStudents || [];

  useEffect(() => {
    if (linkedStudents.length > 0 && !linkedStudents.some((s) => s.student_id === selectedStudentId)) {
      setSelectedStudentId(linkedStudents[0].student_id);
    }
  }, [linkedStudents, selectedStudentId]);

  const filteredRecipients = useMemo(() => {
    return availableRecipients.filter((r) => {
      const isLeaderRole = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(r.primary_role);
      if (recipientGroupFilter === "LEADERSHIP" && !isLeaderRole) return false;
      if (recipientGroupFilter === "TEACHERS" && isLeaderRole) return false;
      return matchesVietnameseSearch(
        [
          r.full_name,
          formatRoleName(r.primary_role),
          r.gmail_address,
          r.display_title,
          r.department_name,
          r.homeroom_classes,
        ],
        recipientSearch
      );
    });
  }, [availableRecipients, recipientGroupFilter, recipientSearch]);

  useEffect(() => {
    if (filteredRecipients.length > 0 && !availableRecipients.some((r) => r.user_id === selectedRecipientId)) {
      setSelectedRecipientId(filteredRecipients[0].user_id);
    }
  }, [filteredRecipients, availableRecipients, selectedRecipientId]);

  const selectedRecipient = useMemo(
    () => availableRecipients.find((r) => r.user_id === selectedRecipientId) || null,
    [availableRecipients, selectedRecipientId]
  );

  const allThreads = useMemo(() => {
    const base = mailFeedbackData?.threads || [];
    const existingIds = new Set(base.map((t: any) => t.thread_id));
    const pending = optimisticThreads.filter((t) => !existingIds.has(t.thread_id));
    return [...pending, ...base].map((t: any) => {
      const extraReplies = (optimisticReplies[t.thread_id] || []).filter(
        (optRp) => !(t.replies || []).some((realRp: any) => realRp.reply_content === optRp.reply_content)
      );
      return {
        ...t,
        status: optimisticThreadStatuses[t.thread_id] || t.status,
        replies: [...(t.replies || []), ...extraReplies],
      };
    });
  }, [mailFeedbackData?.threads, optimisticThreads, optimisticReplies, optimisticThreadStatuses]);

  const filteredThreads = useMemo(() => {
    return allThreads.filter((t: any) => {
      if (isStaffOrLeader && isLeadership && threadScopeFilter === "FOR_ME" && t.recipient_user_id !== currentUserId) {
        return false;
      }
      if (threadStatusFilter !== "ALL" && t.status !== threadStatusFilter) return false;
      return matchesVietnameseSearch(
        [
          t.subject,
          t.content,
          t.sender_name,
          t.sender_email,
          t.recipient_name,
          t.recipient_gmail,
          t.student_name,
          t.class_name,
          FEEDBACK_CATEGORIES[t.category],
        ],
        threadSearch
      );
    });
  }, [allThreads, isStaffOrLeader, isLeadership, threadScopeFilter, currentUserId, threadStatusFilter, threadSearch]);

  const openForMeCount = useMemo(
    () => allThreads.filter((t: any) => t.recipient_user_id === currentUserId && t.status === "OPEN").length,
    [allThreads, currentUserId]
  );

  const repliedForSenderCount = useMemo(
    () => allThreads.filter((t: any) => (t.replies || []).length > 0).length,
    [allThreads]
  );

  // --- Handlers cho Giáo viên & Hiệu trưởng ---
  const handleSaveGmailConfig = async (e: React.FormEvent, clearPass = false) => {
    e.preventDefault();
    if (!gmailAddress.trim()) {
      notify("Vui lòng nhập địa chỉ Gmail tiếp nhận.", true);
      return;
    }
    setSavingConfig(true);
    try {
      await api.request("/portals/mail-feedback/config", {
        method: "PUT",
        body: JSON.stringify({
          gmailAddress: gmailAddress.trim().toLowerCase(),
          appPassword: clearPass ? "" : appPassword.trim() || undefined,
          clearAppPassword: clearPass,
          displayTitle: displayTitle.trim(),
          isActive,
          autoSendAck,
        }),
      });
      setAppPassword("");
      await onRefresh();
      notify(
        isActive
          ? `Đã lưu cài đặt Gmail (${gmailAddress.trim().toLowerCase()}). Tên & địa chỉ Gmail của bạn đã hiển thị để Học sinh và Phụ huynh lựa chọn!`
          : "Đã tạm tắt hiển thị hộp thư Gmail trên danh sách nhận phản ánh."
      );
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    try {
      const res = await api.request("/portals/mail-feedback/test-smtp", { method: "POST" });
      notify(res.note, !res.sentRealEmail);
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setTestingSmtp(false);
    }
  };

  // --- Handlers cho Học sinh & Phụ huynh ---
  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecipient) {
      notify("Vui lòng chọn Hiệu trưởng hoặc Giáo viên nhận phản ánh ở danh sách phía trên.", true);
      return;
    }
    if (!senderReplyEmail.trim()) {
      notify("Vui lòng nhập địa chỉ Email / Gmail của bạn để nhận thư phản hồi.", true);
      return;
    }
    if (!subject.trim() || !content.trim()) {
      notify("Vui lòng nhập đầy đủ Tiêu đề và Nội dung phản ánh.", true);
      return;
    }

    const tempId = `temp-fb-${Date.now()}`;
    const chosenStu = linkedStudents.find((s) => s.student_id === selectedStudentId);
    const optimisticRow = {
      thread_id: tempId,
      sender_user_id: currentUserId,
      sender_role: role,
      sender_name: profile?.full_name || "Người gửi",
      sender_email: senderReplyEmail.trim().toLowerCase(),
      student_name: chosenStu?.full_name,
      class_name: chosenStu?.class_name,
      recipient_user_id: selectedRecipient.user_id,
      recipient_name: selectedRecipient.full_name,
      recipient_role: selectedRecipient.primary_role,
      recipient_gmail: selectedRecipient.gmail_address,
      category,
      subject: subject.trim(),
      content: content.trim(),
      status: "OPEN",
      outbound_mail_status: "PENDING",
      outbound_mail_note: `Đang chuyển tới hộp thư ${selectedRecipient.gmail_address}...`,
      created_at: new Date().toISOString(),
      replies: [],
    };

    setOptimisticThreads((prev) => [optimisticRow, ...prev]);
    const savedSubj = subject.trim();
    const savedContent = content.trim();
    setSubject("");
    setContent("");
    setSenderTab("MY_SENT");
    setSubmittingThread(true);

    try {
      const created = await api.request("/portals/mail-feedback/threads", {
        method: "POST",
        body: JSON.stringify({
          recipientUserId: selectedRecipient.user_id,
          senderEmail: senderReplyEmail.trim().toLowerCase(),
          studentId: selectedStudentId || undefined,
          category,
          subject: savedSubj,
          content: savedContent,
        }),
      });
      notify(
        created.outbound_mail_status === "SENT_GMAIL_SMTP"
          ? `Đã gửi phản ánh trực tiếp qua SMTP Gmail tới ${selectedRecipient.full_name} (${selectedRecipient.gmail_address})! Phản hồi sẽ gửi thẳng về ${senderReplyEmail.trim().toLowerCase()}.`
          : `Đã gửi phản ánh tới ${selectedRecipient.full_name} (${selectedRecipient.gmail_address})! Khi thầy/cô trả lời, thư phản hồi sẽ gửi về ${senderReplyEmail.trim().toLowerCase()}.`
      );
      void onRefresh().finally(() => {
        setOptimisticThreads((prev) => prev.filter((x) => x.thread_id !== tempId));
      });
    } catch (err: any) {
      setOptimisticThreads((prev) => prev.filter((x) => x.thread_id !== tempId));
      setSubject(savedSubj);
      setContent(savedContent);
      setSenderTab("COMPOSE");
      notify(err.message, true);
    } finally {
      setSubmittingThread(false);
    }
  };

  const handleSendReplyToMail = async (thread: any) => {
    const replyText = (replyDrafts[thread.thread_id] || "").trim();
    if (!replyText) {
      notify("Vui lòng nhập nội dung phản hồi trước khi gửi về Mail.", true);
      return;
    }
    const markResolved = Boolean(markResolvedByThread[thread.thread_id]);
    const myCfgGmail = mailFeedbackData?.myMailConfig?.gmail_address || thread.recipient_gmail || profile?.email;

    const tempReply = {
      reply_id: `temp-rp-${Date.now()}`,
      thread_id: thread.thread_id,
      replier_name: profile?.full_name || "Giáo viên",
      replier_role: role,
      from_gmail: myCfgGmail,
      to_email: thread.sender_email,
      reply_content: replyText,
      mail_delivery_status: "PENDING",
      delivery_detail: `Đang gửi thư phản hồi tới ${thread.sender_email}...`,
      created_at: new Date().toISOString(),
    };

    setOptimisticReplies((prev) => ({
      ...prev,
      [thread.thread_id]: [...(prev[thread.thread_id] || []), tempReply],
    }));
    setOptimisticThreadStatuses((prev) => ({
      ...prev,
      [thread.thread_id]: markResolved ? "RESOLVED" : "REPLIED",
    }));
    setReplyDrafts((prev) => ({ ...prev, [thread.thread_id]: "" }));
    setActiveReplyThreadId(null);
    setSendingReplyThreadId(thread.thread_id);

    try {
      const res = await api.request(`/portals/mail-feedback/threads/${thread.thread_id}/reply`, {
        method: "POST",
        body: JSON.stringify({
          replyContent: replyText,
          markResolved,
        }),
      });
      const deliveryStatus = res.reply?.mail_delivery_status;
      notify(
        deliveryStatus === "SENT_GMAIL_SMTP"
          ? `Đã gửi email phản hồi thật từ Gmail tới hộp thư ${thread.sender_email} của ${thread.sender_name}!`
          : deliveryStatus === "SMTP_ERROR"
            ? res.reply?.delivery_detail
            : `Đã gửi phản hồi từ ${res.reply?.from_gmail} về hộp thư ${thread.sender_email} của ${thread.sender_name}!`,
        deliveryStatus === "SMTP_ERROR"
      );
      void onRefresh().finally(() => {
        setOptimisticReplies((prev) => {
          const next = { ...prev };
          delete next[thread.thread_id];
          return next;
        });
        setOptimisticThreadStatuses((prev) => {
          const next = { ...prev };
          delete next[thread.thread_id];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticReplies((prev) => {
        const next = { ...prev };
        delete next[thread.thread_id];
        return next;
      });
      setOptimisticThreadStatuses((prev) => {
        const next = { ...prev };
        delete next[thread.thread_id];
        return next;
      });
      setReplyDrafts((prev) => ({ ...prev, [thread.thread_id]: replyText }));
      notify(err.message, true);
    } finally {
      setSendingReplyThreadId(null);
    }
  };

  const myCfg = mailFeedbackData?.myMailConfig;

  return (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title={
            isStaffOrLeader
              ? "Cài đặt Gmail & Hộp thư Phản ánh Phụ huynh · Học sinh"
              : "Gửi Phản ánh & Nhận Phản hồi qua Gmail"
          }
          description={
            isStaffOrLeader
              ? "Thiết lập địa chỉ Gmail cá nhân/công vụ để Học sinh và Phụ huynh chọn gửi ý kiến, đồng thời gửi thư trả lời trực tiếp về Mail của người gửi."
              : "Chọn trực tiếp tên Hiệu trưởng hoặc Giáo viên đã cài đặt Gmail (hiển thị địa chỉ mail bên dưới) và nhận thư trả lời thẳng về Email của bạn."
          }
          actions={
            isStaffOrLeader ? (
              <StatusBadge
                code={myCfg?.is_active ? "APPROVED" : "PENDING"}
                customLabel={
                  myCfg?.is_active ? `Đang bật Gmail: ${myCfg.gmail_address}` : "Chưa bật Gmail tiếp nhận"
                }
              />
            ) : (
              <StatusBadge
                code="APPROVED"
                customLabel={`${availableRecipients.length} Thầy Cô & BGH đã mở hộp thư Gmail`}
              />
            )
          }
        />
      )}

      {/* ==================================================================================== */}
      {/* GIAO DIỆN GIÁO VIÊN & HIỆU TRƯỞNG: HỘP THƯ PHẢN ÁNH + CÀI ĐẶT GMAIL TIẾP NHẬN        */}
      {/* ==================================================================================== */}
      {isStaffOrLeader && (
        <>
          <SegmentedTabs<StaffMailTab>
            active={staffTab}
            onChange={setStaffTab}
            tabs={[
              {
                id: "INBOX",
                label: "Hộp thư Phản ánh từ Phụ huynh & Học sinh",
                badge: openForMeCount,
              },
              {
                id: "GMAIL_SETUP",
                label: myCfg?.is_active
                  ? `Cài đặt Gmail (${myCfg.gmail_address})`
                  : "Cài đặt Gmail tiếp nhận (Chưa bật)",
              },
            ]}
          />

          {/* Banner nhắc Giáo viên chưa setup Gmail */}
          {!myCfg?.is_active && staffTab === "INBOX" && (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border-2 border-[#F59E0B] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#92400E]">
                <strong className="text-sm block mb-0.5">
                  Tài khoản của bạn chưa bật hộp thư Gmail trên danh sách chọn của Học sinh &amp; Phụ huynh
                </strong>
                Hãy cài đặt địa chỉ Gmail để tên và email của bạn xuất hiện trong mục Gửi phản ánh của Học sinh &amp;
                Phụ huynh.
              </div>
              <button
                type="button"
                onClick={() => setStaffTab("GMAIL_SETUP")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Thiết lập Gmail ngay
              </button>
            </div>
          )}

          {/* TAB 2 (STAFF): CÀI ĐẶT GMAIL TIẾP NHẬN & GỬI SMTP */}
          {staffTab === "GMAIL_SETUP" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <SectionCard
                  title="Thiết lập Hộp thư Gmail của Giáo viên / Hiệu trưởng"
                  subtitle="Khi bật kích hoạt, Học sinh & Phụ huynh sẽ nhìn thấy tên của bạn kèm địa chỉ Gmail bên dưới để gửi phản ánh và nhận thư trả lời"
                  moduleTag="M1.1 · M1.2 · SMTP"
                >
                  <form onSubmit={(e) => handleSaveGmailConfig(e, false)} className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#0369A1]">
                          Hiển thị tên &amp; Gmail cho Học sinh, Phụ huynh lựa chọn
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Nếu tắt, tên và Gmail của bạn sẽ ẩn khỏi danh sách người nhận phản ánh
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsActive((v) => !v)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold border-2 cursor-pointer ${
                          isActive
                            ? "bg-[#059669] border-[#065F46] text-white"
                            : "bg-white border-slate-300 text-slate-700"
                        }`}
                      >
                        {isActive ? "Đang bật nhận phản ánh" : "Đang tạm tắt"}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          Địa chỉ Gmail tiếp nhận &amp; gửi thư phản hồi *
                        </label>
                        <input
                          type="email"
                          required
                          value={gmailAddress}
                          onChange={(e) => setGmailAddress(e.target.value)}
                          placeholder="VD: thayco.chuvanan@gmail.com"
                          className="w-full px-3.5 py-2 text-sm font-mono border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          Chức danh &amp; Lĩnh vực phụ trách (hiển thị kèm tên và Gmail) *
                        </label>
                        <input
                          type="text"
                          required
                          value={displayTitle}
                          onChange={(e) => setDisplayTitle(e.target.value)}
                          placeholder="VD: Hiệu trưởng — Tiếp nhận góp ý chất lượng giảng dạy & cơ sở vật chất"
                          className="w-full px-3.5 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    {/* Khung cấu hình Google App Password để bắn SMTP thật */}
                    <div className="p-4 rounded-xl bg-[#F8FBFF] border-2 border-[#BAE6FD] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-[#0369A1] flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-[#2584DB]" />
                          Mật khẩu ứng dụng Gmail 16 ký tự (Google App Password — Gửi Mail SMTP thật)
                        </label>
                        {myCfg?.has_app_password ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Đã mã hóa AES-256 &amp; sẵn sàng gửi SMTP thật
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-600 text-[11px] font-semibold">
                            Tuỳ chọn khi cần gửi ra hộp thư Gmail thật
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        Để hệ thống gửi email thật từ chính Gmail của bạn thẳng về hộp thư Gmail của Phụ huynh / Học
                        sinh qua <code>smtp.gmail.com</code>, hãy tạo{" "}
                        <a
                          href="https://myaccount.google.com/apppasswords"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#0284C7] underline"
                        >
                          Mật khẩu ứng dụng Google (16 ký tự) tại đây
                          <ExternalLink className="w-3 h-3" />
                        </a>{" "}
                        rồi dán vào ô dưới (mật khẩu được mã hóa khóa riêng KMS AES-256-GCM trước khi lưu):
                      </p>

                      <input
                        type="password"
                        value={appPassword}
                        onChange={(e) => setAppPassword(e.target.value)}
                        placeholder={
                          myCfg?.has_app_password
                            ? "•••••••••••••••• (Để trống nếu giữ nguyên mật khẩu ứng dụng đã lưu)"
                            : "VD: abcd efgh ijkl mnop (16 ký tự từ Google App Passwords)"
                        }
                        className="w-full px-3.5 py-2 text-xs font-mono border-2 border-slate-300 rounded-lg bg-white"
                      />

                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoSendAck}
                          onChange={(e) => setAutoSendAck(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>
                          Tự động gửi email xác nhận ngay cho Phụ huynh / Học sinh khi hệ thống nhận được phản ánh
                        </span>
                      </label>
                    </div>

                    <div className="p-2 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingConfig}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <MailCheck className="w-4 h-4" />
                          {savingConfig ? "Đang lưu cài đặt..." : "Lưu cài đặt Gmail"}
                        </button>

                        <button
                          type="button"
                          disabled={testingSmtp || !myCfg?.gmail_address}
                          onClick={handleTestSmtp}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border-2 border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {testingSmtp ? "Đang gửi thử..." : "Gửi Email kiểm thử"}
                        </button>
                      </div>

                      {myCfg?.has_app_password && (
                        <button
                          type="button"
                          disabled={savingConfig}
                          onClick={(e) => handleSaveGmailConfig(e as any, true)}
                          className="px-3 py-1.5 rounded-lg border-2 border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                        >
                          Gỡ App Password
                        </button>
                      )}
                    </div>
                  </form>
                </SectionCard>
              </div>

              {/* Cột phải: Xem trước thẻ hiển thị với Học sinh & Phụ huynh + Danh bạ trường */}
              <div className="lg:col-span-5 space-y-5">
                <SectionCard
                  title="Xem trước thẻ hiển thị với Học sinh & Phụ huynh"
                  subtitle="Đây là giao diện thẻ lựa chọn người nhận mà Học sinh và Phụ huynh nhìn thấy"
                >
                  <div
                    className={`p-4 rounded-xl border-2 space-y-2 ${
                      isActive ? "border-[#2584DB] bg-[#EEF7FF]" : "border-dashed border-slate-300 bg-slate-50 opacity-65"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{profile?.full_name}</div>
                        <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-white border border-[#93C5FD] text-[11px] font-bold text-[#0369A1]">
                          {formatRoleName(profile?.primary_role)}
                        </span>
                      </div>
                      <span className="w-6 h-6 rounded-full bg-[#2584DB] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="text-xs text-slate-700">{displayTitle || "Tiếp nhận phản ánh"}</div>
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border-2 border-[#3898EC] font-mono text-xs font-bold text-[#0369A1]">
                        <Mail className="w-3.5 h-3.5 text-[#2584DB]" />
                        {gmailAddress || "chua-nhap-gmail@gmail.com"}
                      </span>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title={`Giáo viên & Lãnh đạo đã mở Gmail (${availableRecipients.length})`}
                  subtitle="Danh sách đang hiển thị công khai trên Cổng Học sinh & Phụ huynh"
                >
                  <div className="space-y-2.5 max-h-[320px] overflow-y-auto">
                    {availableRecipients.map((r: any) => (
                      <div
                        key={r.user_id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{r.full_name}</div>
                          <div className="font-mono text-[#0369A1] font-semibold mt-0.5 truncate">
                            {r.gmail_address}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] font-bold shrink-0">
                          {formatRoleName(r.primary_role)}
                        </span>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            </div>
          )}

          {/* TAB 1 (STAFF): HỘP THƯ TIẾP NHẬN PHẢN ÁNH & GỬI PHẢN HỒI VỀ MAIL */}
          {staffTab === "INBOX" && (
            <SectionCard
              title="Hộp thư Phản ánh từ Phụ huynh & Học sinh"
              subtitle="Bấm Phản hồi để gửi câu trả lời trực tiếp về địa chỉ Email / Gmail của Phụ huynh và Học sinh"
              moduleTag="M1.1 · M1.4"
              headerRight={
                isLeadership ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setThreadScopeFilter("FOR_ME")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border-2 cursor-pointer ${
                        threadScopeFilter === "FOR_ME"
                          ? "bg-[#2584DB] border-[#1B70C0] text-white"
                          : "bg-white border-slate-300 text-slate-700"
                      }`}
                    >
                      Gửi tới tôi
                    </button>
                    <button
                      type="button"
                      onClick={() => setThreadScopeFilter("ALL_SCHOOL")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border-2 cursor-pointer ${
                        threadScopeFilter === "ALL_SCHOOL"
                          ? "bg-[#2584DB] border-[#1B70C0] text-white"
                          : "bg-white border-slate-300 text-slate-700"
                      }`}
                    >
                      Giám sát toàn trường ({allThreads.length})
                    </button>
                  </div>
                ) : undefined
              }
            >
              <FilterBar
                searchValue={threadSearch}
                onSearchChange={setThreadSearch}
                searchPlaceholder="Tìm tên Phụ huynh / Học sinh, email nhận phản hồi, tiêu đề..."
                selects={[
                  {
                    id: "fb-staff-status",
                    ariaLabel: "Lọc trạng thái phản ánh",
                    value: threadStatusFilter,
                    onChange: setThreadStatusFilter,
                    options: [
                      { value: "ALL", label: "Tất cả trạng thái" },
                      { value: "OPEN", label: "Chờ phản hồi" },
                      { value: "REPLIED", label: "Đã phản hồi về Mail" },
                      { value: "RESOLVED", label: "Đã giải quyết xong" },
                    ],
                  },
                ]}
                resultCount={filteredThreads.length}
                totalCount={allThreads.length}
                onReset={() => {
                  setThreadSearch("");
                  setThreadStatusFilter("ALL");
                }}
              />

              {filteredThreads.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Hiện chưa có thư phản ánh nào trong chế độ lọc này.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredThreads.map((t: any) => {
                    const isReplying = activeReplyThreadId === t.thread_id;
                    return (
                      <div
                        key={t.thread_id}
                        className="p-5 rounded-xl border-2 border-[#DBEAFE] bg-white space-y-3.5 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] border border-[#93C5FD] text-xs font-bold text-[#0369A1]">
                                {t.sender_role === "PARENT" ? "Phụ huynh gửi" : "Học sinh gửi"}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                                {FEEDBACK_CATEGORIES[t.category] || t.category}
                              </span>
                              <StatusBadge
                                code={t.status === "OPEN" ? "PENDING" : "APPROVED"}
                                customLabel={
                                  t.status === "OPEN"
                                    ? "Chờ phản hồi Mail"
                                    : t.status === "RESOLVED"
                                      ? "Đã hoàn tất & gửi Mail"
                                      : "Đã phản hồi về Mail"
                                }
                              />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 pt-1">{t.subject}</h3>
                            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span>
                                Người gửi: <strong className="text-slate-900">{t.sender_name}</strong>
                              </span>
                              {t.student_name && (
                                <span>
                                  · Học sinh:{" "}
                                  <strong className="text-[#0369A1]">
                                    {t.student_name} {t.class_name ? `(Lớp ${t.class_name})` : ""}
                                  </strong>
                                </span>
                              )}
                              <span>· Lúc {new Date(t.created_at).toLocaleString("vi-VN")}</span>
                            </div>
                          </div>

                          <div className="p-2 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] text-xs space-y-1">
                            <div className="font-bold text-[#0369A1] flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-[#2584DB]" />
                              <span>Mail nhận phản hồi:</span>
                              <span className="font-mono underline">{t.sender_email}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Người nhận: <strong>{t.recipient_name}</strong> ({t.recipient_gmail})
                            </div>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                          {t.content}
                        </div>

                        {/* Danh sách các thư phản hồi đã gửi về Mail */}
                        {(t.replies || []).length > 0 && (
                          <div className="space-y-2.5 pl-3 border-l-4 border-[#3898EC]">
                            {(t.replies || []).map((rp: any) => (
                              <div
                                key={rp.reply_id}
                                className="p-3.5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] space-y-1.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#0369A1] flex items-center gap-1.5">
                                    <MailCheck className="w-3.5 h-3.5 text-[#059669]" />
                                    {rp.replier_name} ({rp.from_gmail}) → đã gửi phản hồi tới{" "}
                                    <span className="font-mono underline">{rp.to_email}</span>
                                  </span>
                                  <span className="text-slate-500">
                                    {new Date(rp.created_at).toLocaleString("vi-VN")}
                                  </span>
                                </div>
                                <div className="text-sm text-slate-900 whitespace-pre-line pt-0.5">
                                  {rp.reply_content}
                                </div>
                                {rp.delivery_detail && (
                                  <div
                                    className={`text-[11px] font-medium pt-0.5 ${
                                      rp.mail_delivery_status === "SENT_GMAIL_SMTP"
                                        ? "text-[#065F46]"
                                        : rp.mail_delivery_status === "SMTP_ERROR"
                                          ? "text-[#B91C1C]"
                                          : "text-[#0369A1]"
                                    }`}
                                  >
                                    • {rp.delivery_detail}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Vùng nút mở khung trả lời hoặc gửi thẳng về Mail */}
                        {!isReplying ? (
                          <div className="p-2 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] inline-flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveReplyThreadId(t.thread_id);
                                if (!replyDrafts[t.thread_id]) {
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [t.thread_id]: `Kính gửi ${t.sender_name},\nCảm ơn gia đình/em đã gửi ý kiến trao đổi. Nhà trường và giáo viên phụ trách xin phản hồi như sau: `,
                                  }));
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                            >
                              <MessageSquareReply className="w-3.5 h-3.5" />
                              {(t.replies || []).length > 0
                                ? `Gửi thêm phản hồi về Mail (${t.sender_email})`
                                : `Soạn phản hồi gửi về Mail (${t.sender_email})`}
                            </button>
                          </div>
                        ) : (
                          <div className="p-4 rounded-xl bg-[#EEF7FF] border-2 border-[#3898EC] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#0369A1]">
                                Gửi thư phản hồi từ Gmail{" "}
                                <code className="px-1.5 py-0.5 rounded bg-white border border-[#93C5FD]">
                                  {myCfg?.gmail_address || t.recipient_gmail}
                                </code>{" "}
                                thẳng tới{" "}
                                <code className="px-1.5 py-0.5 rounded bg-white border border-[#93C5FD]">
                                  {t.sender_email}
                                </code>
                              </span>
                            </div>

                            <textarea
                              rows={3}
                              value={replyDrafts[t.thread_id] || ""}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [t.thread_id]: e.target.value }))
                              }
                              placeholder="Nhập nội dung phản hồi chi tiết gửi về email của Phụ huynh / Học sinh..."
                              className="w-full p-3 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-xl bg-white"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(markResolvedByThread[t.thread_id])}
                                  onChange={(e) =>
                                    setMarkResolvedByThread((prev) => ({
                                      ...prev,
                                      [t.thread_id]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>Đánh dấu đã giải quyết hoàn tất phản ánh này</span>
                              </label>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveReplyThreadId(null)}
                                  className="px-3.5 py-2 rounded-lg border-2 border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={sendingReplyThreadId === t.thread_id}
                                  onClick={() => handleSendReplyToMail(t)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] border-2 border-[#065F46] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  {sendingReplyThreadId === t.thread_id
                                    ? "Đang gửi Mail..."
                                    : `Gửi phản hồi về Mail (${t.sender_email})`}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* ==================================================================================== */}
      {/* GIAO DIỆN HỌC SINH & PHỤ HUYNH: CHỌN TÊN KÈM GMAIL BÊN DƯỚI & NHẬN PHẢN HỒI VỀ MAIL */}
      {/* ==================================================================================== */}
      {(isStudent || isParent) && (
        <>
          <SegmentedTabs<SenderMailTab>
            active={senderTab}
            onChange={setSenderTab}
            tabs={[
              {
                id: "COMPOSE",
                label: "Gửi phản ánh tới Hiệu trưởng & Giáo viên (qua Gmail)",
              },
              {
                id: "MY_SENT",
                label: `Phản ánh đã gửi & Thư phản hồi (${allThreads.length})`,
                badge: repliedForSenderCount,
              },
            ]}
          />

          {senderTab === "COMPOSE" && (
            <SectionCard
              title="1. Chọn Hiệu trưởng hoặc Giáo viên tiếp nhận (Đã cài đặt Gmail)"
              subtitle="Chỉ những Hiệu trưởng và Giáo viên đã thiết lập hộp thư Gmail mới xuất hiện bên dưới kèm địa chỉ mail trực tiếp"
              moduleTag="M1.3 · M1.4"
            >
              <div className="space-y-4">
                {/* Bộ lọc nhanh nhóm Hiệu trưởng / Giáo viên */}
                <div className="p-2.5 rounded-xl bg-[#EEF7FF] border-2 border-[#BAE6FD] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "ALL", label: `Tất cả (${availableRecipients.length})` },
                        { id: "LEADERSHIP", label: "Hiệu trưởng & Ban Giám hiệu" },
                        { id: "TEACHERS", label: "Giáo viên chủ nhiệm & Bộ môn" },
                      ] as const
                    ).map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setRecipientGroupFilter(grp.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border-2 cursor-pointer ${
                          recipientGroupFilter === grp.id
                            ? "bg-[#2584DB] border-[#1B70C0] text-white"
                            : "bg-white border-slate-300 text-slate-800 hover:border-[#3898EC]"
                        }`}
                      >
                        {grp.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder="Tìm tên thầy cô, môn dạy, địa chỉ Gmail..."
                    className="px-3 py-1.5 text-xs border-2 border-slate-300 rounded-lg bg-white min-w-[240px]"
                  />
                </div>

                {/* Danh sách Thẻ chọn Tên Giáo viên / Hiệu trưởng + Địa chỉ Gmail ngay bên dưới */}
                {filteredRecipients.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    Không tìm thấy Giáo viên hoặc Lãnh đạo nào khớp từ khóa tìm kiếm.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredRecipients.map((rec: any) => {
                      const isSelected = rec.user_id === selectedRecipientId;
                      const isLeaderRec = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(rec.primary_role);

                      return (
                        <button
                          key={rec.user_id}
                          type="button"
                          data-card-btn="true"
                          onClick={() => setSelectedRecipientId(rec.user_id)}
                          className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                            isSelected
                              ? "border-[#2584DB] bg-[#E6F3FE] shadow-xs"
                              : "border-slate-200 bg-white hover:border-[#3898EC] hover:bg-[#F8FBFF]"
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-slate-900">{rec.full_name}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                      isLeaderRec
                                        ? "bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]"
                                        : "bg-[#E0F2FE] text-[#0369A1] border-[#3898EC]"
                                    }`}
                                  >
                                    {formatRoleName(rec.primary_role)}
                                  </span>
                                  {rec.homeroom_classes && (
                                    <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#065F46] border border-[#6EE7B7] text-[11px] font-bold">
                                      GVCN {rec.homeroom_classes}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span
                                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  isSelected
                                    ? "bg-[#2584DB] border-[#1B70C0] text-white"
                                    : "bg-white border-slate-300 text-transparent"
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 leading-snug">{rec.display_title}</p>
                          </div>

                          {/* DÒNG MAIL BÊN DƯỚI TÊN — NỔI BẬT RÕ RÀNG */}
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 font-mono text-xs font-bold ${
                                isSelected
                                  ? "bg-white border-[#2584DB] text-[#0369A1]"
                                  : "bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1]"
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5 text-[#2584DB] shrink-0" />
                              {rec.gmail_address}
                            </span>

                            {rec.smtp_live_ready && (
                              <span className="text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#A7F3D0]">
                                SMTP Trực tiếp
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Biểu mẫu nhập nội dung phản ánh & địa chỉ Mail nhận phản hồi */}
                <form
                  onSubmit={handleSubmitFeedback}
                  className="mt-4 pt-5 border-t-2 border-[#DBEAFE] space-y-4"
                >
                  <div className="text-sm font-bold text-[#0369A1] flex flex-wrap items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#2584DB]" />
                    <span>
                      2. Nội dung gửi tới:{" "}
                      {selectedRecipient
                        ? `${selectedRecipient.full_name} (${selectedRecipient.gmail_address})`
                        : "Chưa chọn người nhận"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        Email / Gmail của bạn để nhận thư phản hồi *
                      </label>
                      <input
                        type="email"
                        required
                        value={senderReplyEmail}
                        onChange={(e) => setSenderReplyEmail(e.target.value)}
                        placeholder="Nhập Gmail thật của bạn để nhận phản hồi..."
                        className="w-full px-3 py-2 text-sm font-mono border-2 border-[#3898EC] rounded-lg bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">Chủ đề phản ánh / góp ý</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white font-medium"
                      >
                        {Object.entries(FEEDBACK_CATEGORIES).map(([code, label]) => (
                          <option key={code} value={code}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isParent && linkedStudents.length > 0 && (
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">Học sinh liên quan</label>
                        <select
                          value={selectedStudentId}
                          onChange={(e) => setSelectedStudentId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border-2 border-slate-300 rounded-lg bg-white font-medium"
                        >
                          {linkedStudents.map((stu: any) => (
                            <option key={stu.student_id} value={stu.student_id}>
                              {stu.full_name} {stu.class_name ? `(Lớp ${stu.class_name})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Tiêu đề phản ánh / câu hỏi *</label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="VD: Góp ý về lịch học buổi chiều / Trao đổi tình hình học tập của con..."
                      className="w-full px-3.5 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Nội dung chi tiết *</label>
                    <textarea
                      rows={4}
                      required
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Nhập nội dung phản ánh, kiến nghị hoặc câu hỏi gửi tới Thầy/Cô / Hiệu trưởng..."
                      className="w-full p-3.5 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-xl bg-white"
                    />
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-700">
                      Thư trả lời từ Giáo viên / Hiệu trưởng sẽ được gửi thẳng về:{" "}
                      <strong className="font-mono text-[#0369A1]">{senderReplyEmail || "..."}</strong>
                    </span>

                    <button
                      type="submit"
                      disabled={submittingThread || !selectedRecipient}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {submittingThread
                        ? "Đang gửi phản ánh..."
                        : selectedRecipient
                          ? `Gửi tới ${selectedRecipient.full_name} (${selectedRecipient.gmail_address})`
                          : "Gửi phản ánh"}
                    </button>
                  </div>
                </form>
              </div>
            </SectionCard>
          )}

          {senderTab === "MY_SENT" && (
            <SectionCard
              title="Lịch sử Phản ánh đã gửi & Thư phản hồi nhận được"
              subtitle="Theo dõi trạng thái chuyển thư tới Gmail của Giáo viên / Hiệu trưởng và nội dung phản hồi gửi về Email của bạn"
              moduleTag="M1.3 · M1.4"
              headerRight={
                <button
                  type="button"
                  onClick={() => setSenderTab("COMPOSE")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  <Inbox className="w-3.5 h-3.5" />
                  Soạn phản ánh mới
                </button>
              }
            >
              {allThreads.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Bạn chưa gửi phản ánh nào. Hãy chọn tên Giáo viên hoặc Hiệu trưởng ở tab bên cạnh để gửi trao đổi đầu
                  tiên.
                </div>
              ) : (
                <div className="space-y-4">
                  {allThreads.map((t: any) => (
                    <div
                      key={t.thread_id}
                      className="p-5 rounded-xl border-2 border-[#DBEAFE] bg-white space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-[#EEF7FF] border border-[#93C5FD] text-xs font-bold text-[#0369A1]">
                              Gửi tới: {t.recipient_name} ({t.recipient_gmail})
                            </span>
                            <StatusBadge
                              code={(t.replies || []).length > 0 ? "APPROVED" : "PENDING"}
                              customLabel={
                                (t.replies || []).length > 0
                                  ? `Đã nhận ${(t.replies || []).length} phản hồi về Mail`
                                  : "Đang chờ Thầy/Cô phản hồi"
                              }
                            />
                          </div>
                          <h3 className="text-base font-bold text-slate-900 mt-2">{t.subject}</h3>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Email nhận phản hồi của bạn:{" "}
                            <strong className="font-mono text-[#0369A1]">{t.sender_email}</strong> · Gửi lúc{" "}
                            {new Date(t.created_at).toLocaleString("vi-VN")}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-line">
                        {t.content}
                      </div>

                      {(t.replies || []).length > 0 && (
                        <div className="space-y-2.5 pt-1">
                          {(t.replies || []).map((rp: any) => (
                            <div
                              key={rp.reply_id}
                              className="p-4 rounded-xl bg-[#ECFDF5] border-2 border-[#6EE7B7] space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#065F46] flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Phản hồi từ {rp.replier_name} ({rp.from_gmail}) → đã gửi về Mail{" "}
                                  <span className="font-mono underline">{rp.to_email}</span>
                                </span>
                                <span className="text-slate-600">
                                  {new Date(rp.created_at).toLocaleString("vi-VN")}
                                </span>
                              </div>
                              <div className="text-sm text-slate-900 whitespace-pre-line font-medium pt-1">
                                {rp.reply_content}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
