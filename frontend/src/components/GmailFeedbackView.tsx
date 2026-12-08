import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Inbox,
  KeyRound,
  Mail,
  MailCheck,
  MessageSquareReply,
  RefreshCw,
  RotateCw,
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

function buildGmailWebComposeUrl(params: { to: string; subject: string; body: string }): string {
  const q = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: params.to,
    su: params.subject,
    body: params.body,
  });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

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
  const [refreshingInbox, setRefreshingInbox] = useState(false);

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

  // --- State Gửi lại SMTP & Sửa Email nhận phản hồi ---
  const [resendingThreadId, setResendingThreadId] = useState<string | null>(null);
  const [editedSenderEmails, setEditedSenderEmails] = useState<Record<string, string>>({});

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

  // Chốt chặn chống nhảy chữ (cursor/input jump) khi người dùng đang xoá hoặc gõ email mới
  const hydratedSetupUserRef = useRef<string>("");
  const hydratedSetupHasServerCfgRef = useRef<boolean>(false);
  const isSetupDirtyRef = useRef<boolean>(false);
  const hydratedSenderUserRef = useRef<string>("");

  // Chỉ tự động đồng bộ hộp thư nền khi đang ở tab xem danh sách (KHÔNG chạy nền khi đang gõ Cài đặt Gmail / Soạn thư)
  const isActivelyEditingForm =
    (isStaffOrLeader && (staffTab === "GMAIL_SETUP" || activeReplyThreadId !== null)) ||
    (!isStaffOrLeader && senderTab === "COMPOSE");

  useEffect(() => {
    if (isActivelyEditingForm) return;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void onRefresh();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [onRefresh, isActivelyEditingForm]);

  const handleManualRefresh = async () => {
    setRefreshingInbox(true);
    try {
      await onRefresh();
      notify("Đã đồng bộ dữ liệu hộp thư phản ánh & phản hồi mới nhất.");
    } finally {
      setRefreshingInbox(false);
    }
  };

  // Chỉ nạp dữ liệu cấu hình Gmail lúc mới đăng nhập / đổi tài khoản (KHÔNG ghi đè khi người dùng đang xoá hay gõ mail khác!)
  useEffect(() => {
    if (!currentUserId) return;
    const userChanged = hydratedSetupUserRef.current !== currentUserId;
    if (userChanged) {
      hydratedSetupUserRef.current = currentUserId;
      hydratedSetupHasServerCfgRef.current = false;
      isSetupDirtyRef.current = false;
      setAppPassword("");
    }

    if (isSetupDirtyRef.current) return;

    const cfg = mailFeedbackData?.myMailConfig;
    if (cfg && cfg.user_id === currentUserId) {
      if (userChanged || !hydratedSetupHasServerCfgRef.current) {
        hydratedSetupHasServerCfgRef.current = true;
        setGmailAddress(cfg.gmail_address || "");
        setDisplayTitle(cfg.display_title || "");
        setIsActive(Boolean(cfg.is_active));
        setAutoSendAck(Boolean(cfg.auto_send_ack));
      }
    } else if (userChanged && isStaffOrLeader && profile) {
      const suggestedUser = (profile.email || "giaovien").split("@")[0].replace(/[^a-z0-9._-]/gi, "");
      setGmailAddress(`${suggestedUser}.cva@gmail.com`);
      setDisplayTitle(
        `${formatRoleName(profile.primary_role)} — Tiếp nhận phản ánh & trao đổi trực tiếp với Phụ huynh, Học sinh`
      );
      setIsActive(true);
      setAutoSendAck(true);
    }
  }, [currentUserId, mailFeedbackData?.myMailConfig, isStaffOrLeader, profile]);

  // Chỉ khởi tạo Email nhận phản hồi mặc định 1 lần khi đổi tài khoản (xoá trắng ô để gõ mail mới KHÔNG bị nhảy lại mail cũ)
  useEffect(() => {
    if (!currentUserId) return;
    if (hydratedSenderUserRef.current !== currentUserId) {
      hydratedSenderUserRef.current = currentUserId;
      setSenderReplyEmail(profile?.email || "");
    }
  }, [currentUserId, profile?.email]);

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
      const saved = await api.request("/portals/mail-feedback/config", {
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
      isSetupDirtyRef.current = false;
      hydratedSetupHasServerCfgRef.current = true;
      void onRefresh();

      if (!isActive) {
        notify("Đã tạm tắt hiển thị hộp thư Gmail trên danh sách nhận phản ánh.");
      } else if (saved?.smtp_verified_now) {
        notify(
          `ĐÃ KẾT NỐI GMAIL THẬT THÀNH CÔNG (${gmailAddress.trim().toLowerCase()})! Mọi phản ánh và thư trả lời từ bây giờ sẽ tự động gửi thẳng về hộp thư Gmail.`
        );
      } else if (saved?.smtp_live_ready) {
        notify(
          `Đã lưu cài đặt Gmail (${gmailAddress.trim().toLowerCase()}) — Đã sẵn sàng gửi & nhận thư trực tiếp qua SMTP Gmail!`
        );
      } else {
        notify(
          `Đã lưu địa chỉ ${gmailAddress.trim().toLowerCase()}, NHƯNG CHƯA BẬT GỬI MAIL THẬT vì ô "Mật khẩu ứng dụng Gmail 16 ký tự" đang để trống! Hãy tạo mã 16 chữ cái tại myaccount.google.com/apppasswords rồi dán vào để gửi/nhận trên Gmail thật.`,
          true
        );
      }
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
      outbound_mail_note: `Đang kết nối gửi tới hộp thư ${selectedRecipient.gmail_address}...`,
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
      if (created.outbound_mail_status === "SENT_GMAIL_SMTP") {
        notify(
          `ĐÃ GỬI EMAIL THẬT THÀNH CÔNG tới Gmail ${selectedRecipient.gmail_address} của ${selectedRecipient.full_name}! Thư xác nhận và phản hồi sẽ gửi thẳng về ${senderReplyEmail.trim().toLowerCase()}.`
        );
      } else {
        notify(
          created.outbound_mail_note ||
            `Đã lưu phản ánh trên Web, NHƯNG CHƯA gửi được ra Gmail thật (${selectedRecipient.gmail_address}) vì Thầy/Cô chưa gắn Mật khẩu ứng dụng Google 16 ký tự trong Cài đặt Gmail.`,
          true
        );
      }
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

  const handleResendThreadSmtp = async (thread: any) => {
    setResendingThreadId(thread.thread_id);
    try {
      const customEmail = (editedSenderEmails[thread.thread_id] ?? thread.sender_email ?? "").trim().toLowerCase();
      const updated = await api.request(`/portals/mail-feedback/threads/${thread.thread_id}/resend-smtp`, {
        method: "POST",
        body: JSON.stringify({
          senderEmail: customEmail || thread.sender_email,
        }),
      });
      void onRefresh();
      notify(
        updated.outbound_mail_note ||
          `Đã gửi lại phản ánh thành công ra hộp thư Gmail thật (${updated.recipient_gmail})!`
      );
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setResendingThreadId(null);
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
      if (deliveryStatus === "SENT_GMAIL_SMTP") {
        notify(`ĐÃ GỬI EMAIL PHẢN HỒI THẬT từ Gmail tới hộp thư ${thread.sender_email} của ${thread.sender_name}!`);
      } else {
        notify(
          res.reply?.delivery_detail ||
            `Đã lưu phản hồi trên Web, nhưng chưa gửi ra hộp thư Gmail thật (${thread.sender_email}) do chưa nhập Mật khẩu ứng dụng Google 16 ký tự.`,
          true
        );
      }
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
  const anySchoolSmtpReady = Boolean(mailFeedbackData?.anySchoolSmtpReady);
  const schoolRelayAddress = mailFeedbackData?.schoolRelayAddress;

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
              ? "Thiết lập địa chỉ Gmail kèm Mật khẩu ứng dụng 16 ký tự để tự động nhận phản ánh và trả lời thẳng về hộp thư Gmail thật của Phụ huynh & Học sinh."
              : "Chọn trực tiếp tên Hiệu trưởng hoặc Giáo viên đã cài đặt Gmail (hiển thị địa chỉ mail bên dưới) và nhận thư trả lời thẳng về Email của bạn."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshingInbox}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#EEF7FF] text-[#0369A1] text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingInbox ? "animate-spin" : ""}`} />
                {refreshingInbox ? "Đang đồng bộ..." : "Làm mới hộp thư"}
              </button>

              {isStaffOrLeader ? (
                <StatusBadge
                  code={myCfg?.is_active && myCfg?.smtp_live_ready ? "APPROVED" : "PENDING"}
                  customLabel={
                    !myCfg?.is_active
                      ? "Chưa bật Gmail tiếp nhận"
                      : myCfg?.smtp_live_ready
                        ? `SMTP Gmail thật đã bật: ${myCfg.gmail_address}`
                        : `Chờ nhập App Password 16 ký tự (${myCfg.gmail_address})`
                  }
                />
              ) : (
                <StatusBadge
                  code={anySchoolSmtpReady ? "APPROVED" : "PENDING"}
                  customLabel={
                    anySchoolSmtpReady
                      ? `${availableRecipients.length} Thầy Cô & BGH · Đã kết nối SMTP Gmail thật`
                      : `${availableRecipients.length} Thầy Cô & BGH (Chờ gắn App Password Gmail)`
                  }
                />
              )}
            </div>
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
                  ? myCfg?.smtp_live_ready
                    ? `Cài đặt Gmail (${myCfg.gmail_address} · Đã bật SMTP thật)`
                    : `Cài đặt Gmail (${myCfg.gmail_address} · Cần nhập App Password)`
                  : "Cài đặt Gmail tiếp nhận (Chưa bật)",
              },
            ]}
          />

          {/* CẢNH BÁO RÕ RÀNG NẾU CHƯA GẮN MẬT KHẨU ỨNG DỤNG GOOGLE 16 KÝ TỰ */}
          {(!myCfg?.is_active || !myCfg?.smtp_live_ready) && staffTab === "INBOX" && (
            <div className="p-4 rounded-xl bg-[#FEF3C7] border-2 border-[#F59E0B] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#92400E] space-y-1 max-w-3xl">
                <strong className="text-sm flex items-center gap-1.5 text-[#78350F]">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                  {!myCfg?.is_active
                    ? "Tài khoản của bạn chưa bật hộp thư Gmail tiếp nhận phản ánh"
                    : `Hộp thư ${myCfg.gmail_address} CHƯA nhập "Mật khẩu ứng dụng Google 16 ký tự" nên thư chưa bắn ra Gmail thật!`}
                </strong>
                <div>
                  Google yêu cầu <strong>Mật khẩu ứng dụng 16 chữ cái</strong> (tạo tại{" "}
                  <code>myaccount.google.com/apppasswords</code>) để website gửi/nhận thư thật qua{" "}
                  <code>smtp.gmail.com</code>. Chỉ cần Hiệu trưởng hoặc 1 Giáo viên nhập 1 lần là toàn bộ trường gửi và
                  nhận Gmail thật tự động!
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStaffTab("GMAIL_SETUP")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Nhập Mật khẩu ứng dụng 16 ký tự ngay
              </button>
            </div>
          )}

          {/* TAB 2 (STAFF): CÀI ĐẶT GMAIL TIẾP NHẬN & GỬI SMTP */}
          {staffTab === "GMAIL_SETUP" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <SectionCard
                  title="Thiết lập Hộp thư Gmail & Kích hoạt Gửi/Nhận Mail Thật"
                  subtitle="Nhập địa chỉ Gmail và Mật khẩu ứng dụng Google 16 ký tự để nhận phản ánh & trả lời thẳng vào hộp thư Gmail thật"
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
                        onClick={() => {
                          isSetupDirtyRef.current = true;
                          setIsActive((v) => !v);
                        }}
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
                          onChange={(e) => {
                            isSetupDirtyRef.current = true;
                            setGmailAddress(e.target.value);
                          }}
                          placeholder="VD: hoa2282005hhh@gmail.com"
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
                          onChange={(e) => {
                            isSetupDirtyRef.current = true;
                            setDisplayTitle(e.target.value);
                          }}
                          placeholder="VD: Hiệu trưởng — Tiếp nhận góp ý chất lượng giảng dạy & cơ sở vật chất"
                          className="w-full px-3.5 py-2 text-sm border-2 border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    {/* KHUNG BẮT BUỘC CHÚ Ý: GOOGLE APP PASSWORD 16 KÝ TỰ ĐỂ BẮN SMTP THẬT */}
                    <div
                      className={`p-4 rounded-xl border-2 space-y-3 ${
                        myCfg?.smtp_live_ready
                          ? "bg-[#ECFDF5]/60 border-[#34D399]"
                          : "bg-[#FFFBEB] border-[#F59E0B]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-[#2584DB]" />
                          Mật khẩu ứng dụng Gmail 16 ký tự (Bắt buộc để gửi &amp; nhận trên Gmail thật)
                        </label>
                        {myCfg?.has_app_password ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Đã xác thực &amp; mã hóa AES-256
                          </span>
                        ) : myCfg?.smtp_live_ready ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Đang dùng tiếp vận SMTP của trường ({schoolRelayAddress})
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-[11px] font-bold">
                            Chưa nhập — Thư chưa gửi ra Gmail thật
                          </span>
                        )}
                      </div>

                      <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                        <div className="font-bold text-[#0369A1]">
                          3 bước lấy mã 16 chữ cái của Google (chỉ làm 1 lần trong 30 giây):
                        </div>
                        <div>
                          <strong>Bước 1:</strong> Đăng nhập đúng Gmail <code>{gmailAddress || "của bạn"}</code> và mở{" "}
                          <a
                            href="https://myaccount.google.com/apppasswords"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#0284C7] underline"
                          >
                            Trang Mật khẩu ứng dụng Google (App Passwords)
                            <ExternalLink className="w-3 h-3" />
                          </a>{" "}
                          <em>(nếu Google báo chưa bật Xác minh 2 bước, hãy bật Xác minh 2 bước trước)</em>.
                        </div>
                        <div>
                          <strong>Bước 2:</strong> Đặt tên ứng dụng là <code>TruongHocSo</code> → bấm{" "}
                          <strong>Tạo (Create)</strong> → copy dãy <strong>16 chữ cái</strong> hiện trên khung vàng.
                        </div>
                        <div>
                          <strong>Bước 3:</strong> Dán 16 chữ cái đó vào ô dưới đây (không dùng mật khẩu đăng nhập Gmail
                          thông thường) rồi bấm <strong>Lưu &amp; Kích hoạt Gmail</strong>.
                        </div>
                      </div>

                      <input
                        type="password"
                        value={appPassword}
                        onChange={(e) => {
                          isSetupDirtyRef.current = true;
                          setAppPassword(e.target.value);
                        }}
                        placeholder={
                          myCfg?.has_app_password
                            ? "•••••••••••••••• (Đã lưu — Để trống nếu giữ nguyên hoặc nhập mã 16 ký tự mới để thay)"
                            : "Dán mã 16 chữ cái từ Google App Passwords vào đây (VD: abcd efgh ijkl mnop)"
                        }
                        className="w-full px-3.5 py-2.5 text-xs font-mono border-2 border-[#3898EC] rounded-lg bg-white"
                      />

                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-0.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoSendAck}
                          onChange={(e) => {
                            isSetupDirtyRef.current = true;
                            setAutoSendAck(e.target.checked);
                          }}
                          className="rounded border-slate-300"
                        />
                        <span>
                          Tự động gửi email xác nhận ngay về Gmail của Phụ huynh / Học sinh khi hệ thống nhận phản ánh
                        </span>
                      </label>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingConfig}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <MailCheck className="w-4 h-4" />
                          {savingConfig ? "Đang xác thực & lưu..." : "Lưu & Kích hoạt Gmail"}
                        </button>

                        <button
                          type="button"
                          disabled={testingSmtp || !myCfg?.gmail_address}
                          onClick={handleTestSmtp}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border-2 border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {testingSmtp ? "Đang gửi thử..." : "Gửi Email kiểm thử về Gmail của tôi"}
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
                  subtitle="Giao diện thẻ lựa chọn người nhận mà Học sinh và Phụ huynh nhìn thấy"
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
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border-2 border-[#3898EC] font-mono text-xs font-bold text-[#0369A1]">
                        <Mail className="w-3.5 h-3.5 text-[#2584DB]" />
                        {gmailAddress || "chua-nhap-gmail@gmail.com"}
                      </span>
                      {myCfg?.smtp_live_ready ? (
                        <span className="text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#6EE7B7]">
                          Gmail thật đã bật
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded border border-[#F59E0B]">
                          Chờ nhập App Password
                        </span>
                      )}
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title={`Giáo viên & Lãnh đạo đã mở Gmail (${availableRecipients.length})`}
                  subtitle="Chỉ cần 1 tài khoản nhập App Password là cả danh sách dưới đây gửi/nhận Gmail thật tự động"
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
                        <span
                          className={`px-2 py-0.5 rounded border font-bold shrink-0 ${
                            r.smtp_live_ready
                              ? "bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]"
                              : "bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]"
                          }`}
                        >
                          {r.smtp_live_ready ? "SMTP Thật" : "Chỉ lưu Web"}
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
                <div className="flex flex-wrap items-center gap-1.5">
                  {isLeadership && (
                    <>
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
                    </>
                  )}
                </div>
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
                    const draftForGmailWeb =
                      replyDrafts[t.thread_id] ||
                      `Kính gửi ${t.sender_name},\n\nCảm ơn gia đình/em đã gửi ý kiến "${t.subject}". Nhà trường và giáo viên xin phản hồi như sau:\n\n`;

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
                                      ? "Đã hoàn tất"
                                      : "Đã phản hồi"
                                }
                              />
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                  t.outbound_mail_status === "SENT_GMAIL_SMTP"
                                    ? "bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]"
                                    : "bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]"
                                }`}
                              >
                                {t.outbound_mail_status === "SENT_GMAIL_SMTP"
                                  ? "Đã chuyển tới Gmail thật"
                                  : "Mới lưu hộp thư Web"}
                              </span>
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

                          <div className="p-2.5 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] text-xs space-y-1">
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

                        {/* Danh sách các thư phản hồi đã gửi */}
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
                                    {rp.replier_name} ({rp.from_gmail}) → phản hồi tới{" "}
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
                                    className={`text-[11px] font-bold pt-0.5 ${
                                      rp.mail_delivery_status === "SENT_GMAIL_SMTP"
                                        ? "text-[#065F46]"
                                        : "text-[#B45309]"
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

                            {t.outbound_mail_status !== "SENT_GMAIL_SMTP" && anySchoolSmtpReady && (
                              <button
                                type="button"
                                disabled={resendingThreadId === t.thread_id}
                                onClick={() => handleResendThreadSmtp(t)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border-2 border-[#059669] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-xs font-bold cursor-pointer"
                              >
                                <RotateCw
                                  className={`w-3.5 h-3.5 ${resendingThreadId === t.thread_id ? "animate-spin" : ""}`}
                                />
                                Đẩy bản sao về Gmail của tôi
                              </button>
                            )}

                            <a
                              href={buildGmailWebComposeUrl({
                                to: t.sender_email,
                                subject: `[Phản hồi Trường học số] Re: ${t.subject}`,
                                body: draftForGmailWeb,
                              })}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Mở Gmail Web trả lời trực tiếp
                            </a>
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
                              {!anySchoolSmtpReady && (
                                <button
                                  type="button"
                                  onClick={() => setStaffTab("GMAIL_SETUP")}
                                  className="px-2.5 py-1 rounded bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] font-bold cursor-pointer"
                                >
                                  Chưa nhập App Password 16 ký tự → Bấm để cài
                                </button>
                              )}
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

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveReplyThreadId(null)}
                                  className="px-3.5 py-2 rounded-lg border-2 border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Hủy
                                </button>

                                <a
                                  href={buildGmailWebComposeUrl({
                                    to: t.sender_email,
                                    subject: `[Phản hồi Trường học số] Re: ${t.subject}`,
                                    body: replyDrafts[t.thread_id] || draftForGmailWeb,
                                  })}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Gửi qua cửa sổ Gmail Web
                                </a>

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

          {!anySchoolSmtpReady && (
            <div className="p-3.5 rounded-xl bg-[#FEF3C7] border-2 border-[#F59E0B] text-xs text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Lưu ý kết nối Gmail thật:</strong> Hiệu trưởng / Giáo viên hiện đã điền địa chỉ Gmail nhưng{" "}
                <strong>chưa nhập Mật khẩu ứng dụng Google 16 ký tự (App Password)</strong> trong mục{" "}
                <em>Cài đặt Gmail</em>. Khi gửi lúc này, phản ánh sẽ lưu trên hộp thư Web của Thầy/Cô (hoặc bạn có thể
                bấm nút <strong>Gửi trực tiếp qua cửa sổ Gmail Web</strong> bên dưới). Ngay khi Hiệu trưởng / Giáo viên
                nhập mã 16 ký tự, hệ thống sẽ tự động bắn email thật 2 chiều!
              </div>
            </div>
          )}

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

                            {rec.smtp_live_ready ? (
                              <span className="text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#6EE7B7]">
                                Gmail thật trực tuyến
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded border border-[#F59E0B]">
                                Chỉ hộp thư Web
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
                        placeholder="Nhập chính xác Gmail của bạn..."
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

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedRecipient && (
                        <a
                          href={buildGmailWebComposeUrl({
                            to: selectedRecipient.gmail_address,
                            subject: subject.trim() || `[Phản ánh từ ${profile?.full_name || "Học sinh/Phụ huynh"}]`,
                            body: `${content.trim()}\n\n---\nNgười gửi: ${profile?.full_name || ""}\nEmail nhận phản hồi: ${senderReplyEmail}`,
                          })}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Soạn thẳng bằng Gmail Web
                        </a>
                      )}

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
                  </div>
                </form>
              </div>
            </SectionCard>
          )}

          {senderTab === "MY_SENT" && (
            <SectionCard
              title="Lịch sử Phản ánh đã gửi & Thư phản hồi nhận được"
              subtitle="Theo dõi trạng thái chuyển thư tới Gmail thật của Giáo viên / Hiệu trưởng và nội dung phản hồi gửi về Email của bạn"
              moduleTag="M1.3 · M1.4"
              headerRight={
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={refreshingInbox}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#EEF7FF] text-[#0369A1] text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingInbox ? "animate-spin" : ""}`} />
                    Kiểm tra phản hồi mới
                  </button>

                  <button
                    type="button"
                    onClick={() => setSenderTab("COMPOSE")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                  >
                    <Inbox className="w-3.5 h-3.5" />
                    Soạn phản ánh mới
                  </button>
                </div>
              }
            >
              {allThreads.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Bạn chưa gửi phản ánh nào. Hãy chọn tên Giáo viên hoặc Hiệu trưởng ở tab bên cạnh để gửi trao đổi đầu
                  tiên.
                </div>
              ) : (
                <div className="space-y-4">
                  {allThreads.map((t: any) => {
                    const isRealSmtpSent = t.outbound_mail_status === "SENT_GMAIL_SMTP";
                    const editableEmail = editedSenderEmails[t.thread_id] ?? t.sender_email ?? "";

                    return (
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
                                    ? `Đã nhận ${(t.replies || []).length} phản hồi`
                                    : "Đang chờ Thầy/Cô phản hồi"
                                }
                              />
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                  isRealSmtpSent
                                    ? "bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]"
                                    : "bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]"
                                }`}
                              >
                                {isRealSmtpSent ? "Đã gửi tới Gmail thật" : "Chưa gửi ra Gmail thật (Chỉ lưu trên Web)"}
                              </span>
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

                        {/* HIỂN THỊ RÕ RÀNG TRẠNG THÁI CHUYỂN THƯ SMTP GMAIL + NÚT SỬA EMAIL & GỬI LẠI RA GMAIL THẬT */}
                        {isRealSmtpSent ? (
                          <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] text-xs text-[#065F46] font-semibold flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{t.outbound_mail_note}</span>
                          </div>
                        ) : (
                          <div className="p-3.5 rounded-xl bg-[#FFFBEB] border-2 border-[#F59E0B] space-y-2.5 text-xs">
                            <div className="font-bold text-[#92400E] flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                              <span>
                                {t.outbound_mail_note ||
                                  `Phản ánh này mới lưu trong hộp thư trên Web của ${t.recipient_name}, chưa bắn ra Gmail thật (${t.recipient_gmail}) vì Thầy/Cô chưa nhập Mật khẩu ứng dụng Google 16 ký tự.`}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                Kiểm tra / sửa Email nhận phản hồi:
                              </label>
                              <input
                                type="email"
                                value={editableEmail}
                                onChange={(e) =>
                                  setEditedSenderEmails((prev) => ({
                                    ...prev,
                                    [t.thread_id]: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1.5 text-xs font-mono border-2 border-[#3898EC] rounded-lg bg-white min-w-[230px]"
                              />

                              <button
                                type="button"
                                disabled={resendingThreadId === t.thread_id}
                                onClick={() => handleResendThreadSmtp(t)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                              >
                                <RotateCw
                                  className={`w-3.5 h-3.5 ${resendingThreadId === t.thread_id ? "animate-spin" : ""}`}
                                />
                                {resendingThreadId === t.thread_id
                                  ? "Đang gửi ra Gmail..."
                                  : "Gửi lại ra Gmail thật (SMTP)"}
                              </button>

                              <a
                                href={buildGmailWebComposeUrl({
                                  to: t.recipient_gmail,
                                  subject: `[Phản ánh] ${t.subject}`,
                                  body: `${t.content}\n\n---\nNgười gửi: ${t.sender_name}\nEmail nhận phản hồi: ${editableEmail}`,
                                })}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Gửi thẳng qua cửa sổ Gmail Web
                              </a>
                            </div>
                          </div>
                        )}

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
                                    Phản hồi từ {rp.replier_name} ({rp.from_gmail}) → gửi tới{" "}
                                    <span className="font-mono underline">{rp.to_email}</span>
                                  </span>
                                  <span className="text-slate-600">
                                    {new Date(rp.created_at).toLocaleString("vi-VN")}
                                  </span>
                                </div>
                                <div className="text-sm text-slate-900 whitespace-pre-line font-medium pt-1">
                                  {rp.reply_content}
                                </div>
                                {rp.delivery_detail && (
                                  <div
                                    className={`text-[11px] font-bold pt-0.5 ${
                                      rp.mail_delivery_status === "SENT_GMAIL_SMTP"
                                        ? "text-[#065F46]"
                                        : "text-[#B45309]"
                                    }`}
                                  >
                                    • {rp.delivery_detail}
                                  </div>
                                )}
                              </div>
                            ))}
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
    </div>
  );
}
