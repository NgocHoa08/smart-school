import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  applyQuickAnswerKeyString,
  dataUrlToBlob,
  downloadDataUrlFile,
  downloadSampleExamTemplate,
  downloadSampleHomeworkTemplate,
  extractTextFromDocx,
  formatFileSize,
  generateAnswerSheetForVisualExam,
  parseExamUploadFile,
  parseHomeworkUploadFile,
  type UploadedFileAttachment,
} from "../utils/examHomeworkFileParser";
import {
  FilterBar,
  matchesVietnameseSearch,
  PageHeader,
  SectionCard,
  SegmentedTabs,
  StatusBadge,
} from "./ui/SharedUi";
import { ClassTimetableView } from "./ClassTimetableView";
import { SmartLessonStudioPanel } from "./SmartLessonStudioPanel";
import { SmartLessonStudentLiveView } from "./SmartLessonStudentLiveView";

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
};

const FORMAT_LABELS: Record<string, string> = {
  SCORM_HTML5: "Bài giảng tương tác SCORM/HTML5",
  STUDIO_VIDEO_HLS: "Video bài giảng Studio (HLS)",
  STEM_VR_3D: "Mô phỏng thí nghiệm 3D/VR",
  SLIDE_PDF: "Tài liệu Slide / PDF chuẩn",
};

type TeachingSubTab = "TIMETABLE" | "SMART_LESSON" | "HOMEWORK" | "MATERIALS" | "EXAM" | "ATTENDANCE" | "MY_GRADES";

function defaultDueLocalString() {
  const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

function getFileTypeBadge(name?: string | null, mime?: string | null): string {
  const lower = (name || "").toLowerCase();
  const m = (mime || "").toLowerCase();
  if (lower.endsWith(".docx") || lower.endsWith(".doc") || m.includes("word")) return "WORD";
  if (lower.endsWith(".pdf") || m.includes("pdf")) return "PDF";
  if (lower.endsWith(".csv") || lower.endsWith(".tsv") || m.includes("csv")) return "CSV/EXCEL";
  if (lower.endsWith(".json") || m.includes("json")) return "JSON";
  if (m.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lower)) return "HÌNH ẢNH";
  return "VĂN BẢN";
}

function AttachmentPreviewCard({
  label,
  name,
  mime,
  sizeBytes,
  dataUrl,
  loading,
  defaultOpenPreview = false,
  oversizedNote = false,
  onRemove,
}: {
  label: string;
  name?: string | null;
  mime?: string | null;
  sizeBytes?: number | null;
  dataUrl?: string | null;
  loading?: boolean;
  defaultOpenPreview?: boolean;
  oversizedNote?: boolean;
  onRemove?: () => void;
}) {
  const lower = (name || "").toLowerCase();
  const m = (mime || "").toLowerCase();
  const isImage = Boolean(dataUrl && (m.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lower)));
  const isPdf = Boolean(dataUrl && (m.includes("pdf") || lower.endsWith(".pdf")));
  const canInlinePreview = isImage || isPdf;

  const [showPreview, setShowPreview] = useState(defaultOpenPreview);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (defaultOpenPreview && canInlinePreview) {
      setShowPreview(true);
    }
  }, [defaultOpenPreview, canInlinePreview]);

  useEffect(() => {
    if (!isPdf || !dataUrl || !showPreview) {
      setPdfBlobUrl(null);
      return;
    }
    const blob = dataUrlToBlob(dataUrl);
    const url = URL.createObjectURL(blob);
    setPdfBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isPdf, dataUrl, showPreview]);

  if (!name) return null;
  const sizeLabel = formatFileSize(sizeBytes);
  const badge = getFileTypeBadge(name, mime);

  return (
    <div className="p-3.5 rounded-xl bg-[#F8FBFF] border border-[#93C5FD] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#E0F2FE] border border-[#7DD3FC] flex items-center justify-center text-[#0369A1] shrink-0">
            <Paperclip className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#0284C7]">{label}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#E0F2FE] border border-[#7DD3FC] text-[10px] font-bold text-[#0369A1]">
                {badge}
              </span>
              {sizeLabel && <span className="text-[11px] font-mono text-slate-500">{sizeLabel}</span>}
            </div>
            <div className="text-xs font-bold text-slate-900 truncate" title={name}>
              {name}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {loading && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2584DB]" />
              Đang tải tệp...
            </span>
          )}

          {canInlinePreview && !loading && (
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {showPreview ? "Ẩn xem trước" : "Xem trực tiếp đề"}
            </button>
          )}

          {dataUrl && !loading && (
            <button
              type="button"
              onClick={() => downloadDataUrlFile(dataUrl, name)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Tải tệp xuống
            </button>
          )}

          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white border border-[#F87171] text-[#B91C1C] text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Gỡ tệp
            </button>
          )}
        </div>
      </div>

      {oversizedNote && (
        <div className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 rounded-lg">
          Tệp có dung lượng lớn (&gt; 2.8 MB): hệ thống đã tự động bóc tách toàn bộ nội dung văn bản / câu hỏi để giao bài mà không làm nghẽn băng thông tải trang.
        </div>
      )}

      {showPreview && isImage && dataUrl && (
        <div className="p-2 rounded-xl bg-white border border-slate-200">
          <img
            src={dataUrl}
            alt={name}
            className="max-h-[520px] w-auto mx-auto rounded-lg object-contain"
          />
        </div>
      )}

      {showPreview && isPdf && pdfBlobUrl && (
        <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
          <iframe
            src={pdfBlobUrl}
            title={name}
            className="w-full h-[540px]"
          />
        </div>
      )}
    </div>
  );
}

export function EducationSmartClassroomPanel({
  sisData,
  lmsData,
  examSmartData,
  gradebookData,
  onRefresh,
  notify,
}: {
  sisData: any;
  lmsData: any;
  examSmartData: any;
  gradebookData?: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const role = profile?.primary_role || "STUDENT";
  const userId = profile?.sub || "";
  const isStudent = role === "STUDENT";
  const isExecutive = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);

  const canAuthorMaterial = [
    "SUBJECT_TEACHER",
    "HOMEROOM_TEACHER",
    "HEAD_OF_DEPT",
    "PRINCIPAL",
    "VICE_PRINCIPAL",
  ].includes(role);
  const canDeptReview = ["HEAD_OF_DEPT", "PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canBghApprove = ["PRINCIPAL", "VICE_PRINCIPAL"].includes(role);
  const canTakeAttendance = [
    "HOMEROOM_TEACHER",
    "SUBJECT_TEACHER",
    "HEAD_OF_DEPT",
    "PRINCIPAL",
    "VICE_PRINCIPAL",
    "REGISTRAR",
  ].includes(role);

  const myAssignedClassSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const a of sisData?.teachingAssignments || []) {
      if (a.teacher_id === userId) {
        set.add(`${a.class_id}:${a.subject_code}`);
      }
    }
    return set;
  }, [sisData?.teachingAssignments, userId]);

  const canManageClassSubject = (classId?: string, subjectCode?: string, sectionTeacherId?: string) => {
    if (isExecutive) return true;
    if (sectionTeacherId && sectionTeacherId === userId) return true;
    if (classId && subjectCode && myAssignedClassSubjects.has(`${classId}:${subjectCode}`)) return true;
    if (role === "HOMEROOM_TEACHER" && classId) {
      const cls = (sisData?.classes || []).find((c: any) => c.class_id === classId);
      const anyAssignForClassSub = (sisData?.teachingAssignments || []).some(
        (a: any) => a.class_id === classId && a.subject_code === subjectCode
      );
      if (cls?.homeroom_teacher_id === userId && !anyAssignForClassSub) return true;
    }
    return false;
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const [subTab, setSubTab] = useState<TeachingSubTab>(() =>
    searchParams.get("tab") === "SMART_LESSON" ? "SMART_LESSON" : "TIMETABLE"
  );
  const [liveSmartCount, setLiveSmartCount] = useState(0);

  const smartLessonPrefill = useMemo(() => {
    const slotId = searchParams.get("slotId") || undefined;
    const classId = searchParams.get("classId") || undefined;
    const subjectCode = searchParams.get("subject") || undefined;
    const autoPresentDeckId = searchParams.get("deckId") || undefined;
    if (!slotId && !classId && !subjectCode && !autoPresentDeckId) return null;
    return { slotId, classId, subjectCode, autoPresentDeckId };
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get("tab") === "SMART_LESSON") {
      setSubTab("SMART_LESSON");
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    api
      .request("/lms/smart-lessons")
      .then((res) => {
        if (!cancelled) setLiveSmartCount((res?.activeSessions || []).length);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [subTab]);

  // --- State cho Giao bài tập & Nộp bài tập & Chấm điểm (M4.1) ---
  const [selectedHwId, setSelectedHwId] = useState<string | null>(null);
  const [showCreateHwForm, setShowCreateHwForm] = useState(false);
  const [hwClassId, setHwClassId] = useState("");
  const [hwSubject, setHwSubject] = useState("TOAN");
  const [hwStep, setHwStep] = useState<"KHOI_DONG" | "KIEN_THUC_MOI" | "LUYEN_TAP" | "VAN_DUNG">("VAN_DUNG");
  const [hwMaterialId, setHwMaterialId] = useState("");
  const [hwTitle, setHwTitle] = useState("");
  const [hwProblemStatement, setHwProblemStatement] = useState("");
  const [hwUploadAttachment, setHwUploadAttachment] = useState<UploadedFileAttachment | null>(null);
  const [hwUploadingFile, setHwUploadingFile] = useState(false);
  const [hwDragOver, setHwDragOver] = useState(false);
  const [hwAttachmentCache, setHwAttachmentCache] = useState<
    Record<string, { dataUrl: string | null; loading: boolean }>
  >({});
  const hwCreateFileInputRef = useRef<HTMLInputElement | null>(null);
  const hwEditFileInputRef = useRef<HTMLInputElement | null>(null);
  const [hwRubric, setHwRubric] = useState(
    "Trình bày đúng phương pháp giải (4đ) · Tính toán chính xác từng bước (4đ) · Kết luận đầy đủ đơn vị thực tế (2đ)"
  );
  const [hwDueAt, setHwDueAt] = useState(defaultDueLocalString);
  const [creatingHw, setCreatingHw] = useState(false);

  const [studentDrafts, setStudentDrafts] = useState<Record<string, string>>({});
  const [studentAttachNames, setStudentAttachNames] = useState<Record<string, string>>({});
  const [submittingHwId, setSubmittingHwId] = useState<string | null>(null);

  const [gradingSubmissionId, setGradingSubmissionId] = useState<string | null>(null);
  const [gradeScore, setGradeScore] = useState("9.0");
  const [gradeFeedback, setGradeFeedback] = useState(
    "Em lập luận chặt chẽ, nắm vững kiến thức trọng tâm và trình bày sạch đẹp."
  );
  const [gradePushCol, setGradePushCol] = useState<"" | "tx1" | "tx2" | "tx3" | "tx4">("tx4");

  // --- State cho Học liệu LCMS (M4.2) ---
  const [matTitle, setMatTitle] = useState("");
  const [matSubject, setMatSubject] = useState<"TOAN" | "NGU_VAN" | "TIN_AI" | "TIENG_ANH" | "VAT_LY">("TOAN");
  const [matFormat, setMatFormat] = useState<"SCORM_HTML5" | "STUDIO_VIDEO_HLS" | "STEM_VR_3D" | "SLIDE_PDF">(
    "SCORM_HTML5"
  );
  const [previewMaterialId, setPreviewMaterialId] = useState<string | null>(null);

  // --- State cho Khảo thí trực tuyến & Giao bài kiểm tra (M4.3) ---
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [answersByExam, setAnswersByExam] = useState<Record<string, Record<string, number>>>({});
  const [tabBlurCount, setTabBlurCount] = useState(0);
  const [showCreateExamForm, setShowCreateExamForm] = useState(false);
  const [newExamClassId, setNewExamClassId] = useState("");
  const [newExamSubject, setNewExamSubject] = useState("TOAN");
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamCol, setNewExamCol] = useState<"tx1" | "tx2" | "tx3" | "tx4" | "midterm_score" | "final_score">("tx4");
  const [newExamDuration, setNewExamDuration] = useState("25");
  const [newExamDueAt, setNewExamDueAt] = useState(defaultDueLocalString);
  const [creatingExam, setCreatingExam] = useState(false);
  const [newExamAttachment, setNewExamAttachment] = useState<UploadedFileAttachment | null>(null);
  const [examUploadingFile, setExamUploadingFile] = useState(false);
  const [examDragOver, setExamDragOver] = useState(false);
  const [newExamIsVisualSheet, setNewExamIsVisualSheet] = useState(false);
  const [visualSheetQCount, setVisualSheetQCount] = useState("5");
  const [quickAnswerKeyInput, setQuickAnswerKeyInput] = useState("");
  const [editQuickAnswerKeyInput, setEditQuickAnswerKeyInput] = useState("");
  const [examAttachmentCache, setExamAttachmentCache] = useState<
    Record<string, { dataUrl: string | null; loading: boolean }>
  >({});
  const examCreateFileInputRef = useRef<HTMLInputElement | null>(null);
  const examEditFileInputRef = useRef<HTMLInputElement | null>(null);
  const [newExamQuestions, setNewExamQuestions] = useState<
    Array<{
      id: string;
      level: string;
      question: string;
      options: string[];
      correctIndex: number;
      points: number;
    }>
  >([
    {
      id: "q1",
      level: "NHAN_BIET",
      question: "Câu 1: Chọn phát biểu chính xác nhất theo kiến thức trọng tâm SGK GDPT 2018?",
      options: [
        "Phát biểu đầy đủ định nghĩa và thỏa mãn điều kiện xác định",
        "Phát biểu lược bỏ điều kiện xác định",
        "Phát biểu đổi ngược dấu hệ số chính",
        "Phát biểu chỉ đúng với một giá trị riêng lẻ",
      ],
      correctIndex: 0,
      points: 4,
    },
    {
      id: "q2",
      level: "THONG_HIEU",
      question: "Câu 2: Bước kiểm tra bắt buộc trước khi kết luận nghiệm hoặc đáp án của bài toán là gì?",
      options: [
        "Đối chiếu lại điều kiện xác định / ngữ cảnh của đề bài",
        "Bỏ qua điều kiện đầu bài",
        "Làm tròn tùy ý kết quả trung gian",
        "Không cần đối chiếu đơn vị đo",
      ],
      correctIndex: 0,
      points: 3,
    },
    {
      id: "q3",
      level: "VAN_DUNG",
      question: "Câu 3: Trong bài toán vận dụng thực tiễn, phương án tối ưu cần thỏa mãn yêu cầu nào?",
      options: [
        "Thỏa mãn đồng thời mô hình toán học và điều kiện thực tế của đại lượng",
        "Nhận giá trị âm bất kỳ không phụ thuộc thực tế",
        "Không cần đơn vị đo lường",
        "Lược bỏ toàn bộ ràng buộc biên",
      ],
      correctIndex: 0,
      points: 3,
    },
  ]);
  const [examTimerByExamId, setExamTimerByExamId] = useState<Record<string, number>>({});
  const [submittingExamId, setSubmittingExamId] = useState<string | null>(null);
  const [optimisticStudentAttempts, setOptimisticStudentAttempts] = useState<Record<string, any>>({});

  // --- Bộ lọc cho từng tab trong Dạy & Học số ---
  const [hwSearch, setHwSearch] = useState("");
  const [hwFilterSubject, setHwFilterSubject] = useState("ALL");
  const [hwFilterStep, setHwFilterStep] = useState("ALL");
  const [hwFilterStatus, setHwFilterStatus] = useState("ALL");

  const [matSearch, setMatSearch] = useState("");
  const [matFilterSubject, setMatFilterSubject] = useState("ALL");
  const [matFilterFormat, setMatFilterFormat] = useState("ALL");
  const [matFilterStatus, setMatFilterStatus] = useState("ALL");

  const [examSearch, setExamSearch] = useState("");
  const [examFilterClassId, setExamFilterClassId] = useState("ALL");
  const [examFilterStatus, setExamFilterStatus] = useState("ALL");
  const [examFilterSubject, setExamFilterSubject] = useState("ALL");
  const [examFilterCol, setExamFilterCol] = useState("ALL");
  const [attemptSearch, setAttemptSearch] = useState("");
  const [attemptFilterBlur, setAttemptFilterBlur] = useState("ALL");

  const [attSearch, setAttSearch] = useState("");
  const [attFilterClassId, setAttFilterClassId] = useState("ALL");
  const [attFilterStatus, setAttFilterStatus] = useState("ALL");
  const [editingAttStudentId, setEditingAttStudentId] = useState<string | null>(null);
  const [optimisticAtt, setOptimisticAtt] = useState<
    Record<string, { status: string | null; synced_from_edge: boolean; recorded_at: string }>
  >({});
  const [bulkMarkingPresent, setBulkMarkingPresent] = useState(false);

  const [optimisticHwActive, setOptimisticHwActive] = useState<Record<string, boolean>>({});
  const [optimisticGrades, setOptimisticGrades] = useState<
    Record<string, { rubric_score: number; teacher_feedback: string }>
  >({});
  const [optimisticStudentSubs, setOptimisticStudentSubs] = useState<
    Record<string, { content_answer: string; submitted_at: string }>
  >({});
  const [optimisticMatStatus, setOptimisticMatStatus] = useState<Record<string, string>>({});
  const [myGradeSearch, setMyGradeSearch] = useState("");
  const [myGradeFilterSubject, setMyGradeFilterSubject] = useState("ALL");

  // --- State Sửa / Xoá tức thì (0ms Optimistic CRUD) cho Bài tập, Học liệu & Đề thi ---
  const [editingHwId, setEditingHwId] = useState<string | null>(null);
  const [confirmDeleteHwId, setConfirmDeleteHwId] = useState<string | null>(null);
  const [optimisticHwEdits, setOptimisticHwEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedHwIds, setOptimisticDeletedHwIds] = useState<Record<string, boolean>>({});
  const [editHwDraft, setEditHwDraft] = useState<{
    title: string;
    pedagogicalStep: string;
    rubricCriteria: string;
    problemStatement: string;
    dueAt: string;
    newAttachment: UploadedFileAttachment | null;
    clearAttachment: boolean;
  }>({
    title: "",
    pedagogicalStep: "VAN_DUNG",
    rubricCriteria: "",
    problemStatement: "",
    dueAt: "",
    newAttachment: null,
    clearAttachment: false,
  });

  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [confirmDeleteMatId, setConfirmDeleteMatId] = useState<string | null>(null);
  const [optimisticMatEdits, setOptimisticMatEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedMatIds, setOptimisticDeletedMatIds] = useState<Record<string, boolean>>({});
  const [editMatDraft, setEditMatDraft] = useState({
    title: "",
    topicGdpt2018: "",
    summaryForRag: "",
  });

  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);
  const [optimisticExamEdits, setOptimisticExamEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedExamIds, setOptimisticDeletedExamIds] = useState<Record<string, boolean>>({});
  const [editExamDraft, setEditExamDraft] = useState<{
    title: string;
    targetGradebookCol: string;
    durationMinutes: string;
    matrixSummary: string;
    newAttachment: UploadedFileAttachment | null;
    clearAttachment: boolean;
  }>({
    title: "",
    targetGradebookCol: "tx4",
    durationMinutes: "30",
    matrixSummary: "",
    newAttachment: null,
    clearAttachment: false,
  });
  const [editExamQuestions, setEditExamQuestions] = useState<
    Array<{
      id: string;
      level: string;
      question: string;
      options: string[];
      correctIndex: number;
      points: number;
    }>
  >([]);

  // Khi đổi tài khoản (Đổi nhanh vai trò), quay về màn hình danh sách gọn gàng
  useEffect(() => {
    setSelectedHwId(null);
    setSelectedExamId("");
    setShowCreateHwForm(false);
    setShowCreateExamForm(false);
    setEditingHwId(null);
    setEditingExamId(null);
  }, [userId]);

  useEffect(() => {
    const classes = sisData?.classes || [];
    const ownAssigns = (sisData?.teachingAssignments || []).filter((a: any) => a.teacher_id === userId);

    if (ownAssigns.length > 0) {
      if (!hwClassId || !classes.some((c: any) => c.class_id === hwClassId)) {
        setHwClassId(ownAssigns[0].class_id);
      }
      if (!newExamClassId || !classes.some((c: any) => c.class_id === newExamClassId)) {
        setNewExamClassId(ownAssigns[0].class_id);
      }
      setHwSubject(ownAssigns[0].subject_code);
      setNewExamSubject(ownAssigns[0].subject_code);
      if (["TOAN", "NGU_VAN", "TIN_AI"].includes(ownAssigns[0].subject_code)) {
        setMatSubject(ownAssigns[0].subject_code);
      }
    } else if (classes[0]?.class_id) {
      if (!hwClassId) setHwClassId(classes[0].class_id);
      if (!newExamClassId) setNewExamClassId(classes[0].class_id);
    }
  }, [sisData?.classes, sisData?.teachingAssignments, userId, hwClassId, newExamClassId]);

  const selectableExamSubjectsForClass = useMemo(() => {
    const allSubs = ["TOAN", "NGU_VAN", "TIN_AI", "TIENG_ANH", "VAT_LY"];
    if (isExecutive) return allSubs;
    const mySubsInClass = (sisData?.teachingAssignments || [])
      .filter((a: any) => a.teacher_id === userId && (!newExamClassId || a.class_id === newExamClassId))
      .map((a: any) => a.subject_code);
    if (mySubsInClass.length > 0) {
      return Array.from(new Set<string>(mySubsInClass));
    }
    return allSubs;
  }, [isExecutive, sisData?.teachingAssignments, userId, newExamClassId]);

  useEffect(() => {
    if (selectableExamSubjectsForClass.length > 0 && !selectableExamSubjectsForClass.includes(newExamSubject)) {
      setNewExamSubject(selectableExamSubjectsForClass[0]);
    }
  }, [selectableExamSubjectsForClass, newExamSubject]);

  const selectableSubjectsForClass = useMemo(() => {
    const allSubs = ["TOAN", "NGU_VAN", "TIN_AI", "TIENG_ANH", "VAT_LY"];
    if (isExecutive) return allSubs;
    const mySubsInClass = (sisData?.teachingAssignments || [])
      .filter((a: any) => a.teacher_id === userId && (!hwClassId || a.class_id === hwClassId))
      .map((a: any) => a.subject_code);
    if (mySubsInClass.length > 0) {
      return Array.from(new Set<string>(mySubsInClass));
    }
    return allSubs;
  }, [isExecutive, sisData?.teachingAssignments, userId, hwClassId]);

  useEffect(() => {
    if (selectableSubjectsForClass.length > 0 && !selectableSubjectsForClass.includes(hwSubject)) {
      setHwSubject(selectableSubjectsForClass[0]);
    }
  }, [selectableSubjectsForClass, hwSubject]);

  useEffect(() => {
    if (!isStudent || subTab !== "EXAM") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        setTabBlurCount((c) => c + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isStudent, subTab]);

  const submissionsByAssignment = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const rawSub of lmsData?.submissions || []) {
      const ov = optimisticGrades[rawSub.submission_id];
      const sub = ov ? { ...rawSub, rubric_score: ov.rubric_score, teacher_feedback: ov.teacher_feedback } : rawSub;
      const list = map.get(sub.assignment_id) || [];
      list.push(sub);
      map.set(sub.assignment_id, list);
    }
    if (isStudent) {
      for (const [aId, optSub] of Object.entries(optimisticStudentSubs)) {
        const list = map.get(aId) || [];
        if (list.length > 0) {
          map.set(aId, [{ ...list[0], ...optSub }, ...list.slice(1)]);
        } else {
          map.set(aId, [{ submission_id: `opt-${aId}`, assignment_id: aId, ...optSub }]);
        }
      }
    }
    return map;
  }, [lmsData?.submissions, optimisticGrades, optimisticStudentSubs, isStudent]);

  const homeworkBadgeCount = useMemo(() => {
    const assignments = lmsData?.assignments || [];
    if (isStudent) {
      return assignments.filter(
        (a: any) => a.is_homework_active && !(submissionsByAssignment.get(a.assignment_id) || []).length
      ).length;
    }
    return (lmsData?.submissions || []).filter(
      (s: any) =>
        (s.rubric_score === null || s.rubric_score === undefined) &&
        canManageClassSubject(s.class_id, s.subject_code, s.teacher_id)
    ).length;
  }, [isStudent, lmsData?.assignments, lmsData?.submissions, submissionsByAssignment, myAssignedClassSubjects, isExecutive]);

  const actionableMaterialsCount = (lmsData?.materials || []).filter(
    (m: any) =>
      (canDeptReview && m.review_status === "DEPT_REVIEW_PENDING") ||
      (canBghApprove && m.review_status === "BGH_APPROVAL_PENDING")
  ).length;

  const examBadgeCount = useMemo(() => {
    const exams = (examSmartData?.exams || [])
      .filter((ex: any) => !optimisticDeletedExamIds[ex.exam_id])
      .map((ex: any) => (optimisticExamEdits[ex.exam_id] ? { ...ex, ...optimisticExamEdits[ex.exam_id] } : ex));

    if (isStudent) {
      const submittedExamIds = new Set<string>([
        ...(examSmartData?.attempts || []).map((a: any) => a.exam_id),
        ...Object.keys(optimisticStudentAttempts),
      ]);
      return exams.filter((ex: any) => ex.status === "OPEN" && !submittedExamIds.has(ex.exam_id)).length;
    }

    if (canAuthorMaterial) {
      return exams.filter(
        (ex: any) => ex.status === "SEALED" && canManageClassSubject(ex.class_id, ex.subject_code)
      ).length;
    }
    return 0;
  }, [
    examSmartData?.exams,
    examSmartData?.attempts,
    optimisticDeletedExamIds,
    optimisticExamEdits,
    optimisticStudentAttempts,
    isStudent,
    canAuthorMaterial,
    myAssignedClassSubjects,
    isExecutive,
  ]);

  const tabs = useMemo(() => {
    const base: Array<{ id: TeachingSubTab; label: string; badge?: number }> = [
      {
        id: "TIMETABLE",
        label: isStudent ? "Lịch học của em" : "Lịch học & Thời khóa biểu",
      },
      {
        id: "SMART_LESSON",
        label: isStudent ? "Bài giảng LIVE & Mini-game" : "Bài giảng tương tác & Mini-game",
        badge: liveSmartCount > 0 ? liveSmartCount : undefined,
      },
      {
        id: "HOMEWORK",
        label: isStudent ? "Bài tập về nhà" : "Bài tập & Giao bài",
        badge: homeworkBadgeCount,
      },
      {
        id: "MATERIALS",
        label: isStudent ? "Bài giảng & Học liệu" : "Kho học liệu số",
        badge: actionableMaterialsCount,
      },
      {
        id: "EXAM",
        label: isStudent ? "Làm bài kiểm tra" : "Giao bài kiểm tra & Đề thi",
        badge: examBadgeCount,
      },
      { id: "ATTENDANCE", label: isStudent ? "Chuyên cần của em" : "Điểm danh lớp thông minh" },
    ];
    if (isStudent) {
      base.push({ id: "MY_GRADES", label: "Kết quả học tập của em" });
    }
    return base;
  }, [isStudent, liveSmartCount, homeworkBadgeCount, actionableMaterialsCount, examBadgeCount]);

  // --- Handlers M4.1 Bài tập & Tải tệp đề bài tập ---
  const processHomeworkFileSelected = async (file: File, mode: "CREATE" | "EDIT") => {
    setHwUploadingFile(true);
    try {
      const parsed = await parseHomeworkUploadFile(file);
      if (mode === "CREATE") {
        setHwUploadAttachment(parsed.attachment);
        if (!hwTitle.trim() && parsed.suggestedTitle) {
          setHwTitle(parsed.suggestedTitle);
        }
        if (parsed.problemStatement) {
          setHwProblemStatement(parsed.problemStatement);
        }
        if (parsed.suggestedRubric) {
          setHwRubric(parsed.suggestedRubric);
        }
      } else {
        setEditHwDraft((prev) => ({
          ...prev,
          title: prev.title.trim() ? prev.title : parsed.suggestedTitle || prev.title,
          problemStatement: parsed.problemStatement || prev.problemStatement,
          rubricCriteria: parsed.suggestedRubric || prev.rubricCriteria,
          newAttachment: parsed.attachment,
          clearAttachment: false,
        }));
      }

      if (parsed.isTextExtracted) {
        notify(
          `Đã đọc tệp "${file.name}": tự động điền nội dung đề bài (${parsed.problemStatement.length} ký tự)${
            parsed.suggestedRubric ? ", tiêu chí Rubric" : ""
          } và đính kèm tệp gốc cho học sinh!`
        );
      } else {
        notify(
          `Đã đính kèm tệp đề bài "${file.name}" (${formatFileSize(file.size)}) và tự động điền tiêu đề bài tập!`
        );
      }
    } catch (err: any) {
      notify(err.message || "Không đọc được tệp bài tập tải lên.", true);
    } finally {
      setHwUploadingFile(false);
    }
  };

  const handleStudentPickHomeworkFile = async (assignmentId: string, file: File) => {
    setStudentAttachNames((prev) => ({ ...prev, [assignmentId]: file.name }));
    const lower = file.name.toLowerCase();
    try {
      let extracted = "";
      if (lower.endsWith(".docx")) {
        extracted = await extractTextFromDocx(file);
      } else if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
        extracted = (await file.text()).trim();
      }
      if (extracted.trim()) {
        setStudentDrafts((prev) => {
          const cur = (prev[assignmentId] || "").trim();
          return {
            ...prev,
            [assignmentId]: cur ? `${cur}\n\n${extracted.trim()}` : extracted.trim(),
          };
        });
        notify(`Đã trích xuất nội dung bài làm từ tệp "${file.name}" vào khung trả lời và đính kèm tên tệp!`);
      } else {
        setStudentDrafts((prev) => {
          const cur = (prev[assignmentId] || "").trim();
          return {
            ...prev,
            [assignmentId]: cur || `Em nộp bài làm chi tiết trong tệp đính kèm: ${file.name}`,
          };
        });
        notify(`Đã chọn tệp bài làm "${file.name}" để nộp cho giáo viên!`);
      }
    } catch {
      notify(`Đã đính kèm tệp "${file.name}".`);
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwClassId) {
      notify("Vui lòng chọn lớp học nhận bài tập.", true);
      return;
    }
    if (!hwTitle.trim()) {
      notify("Vui lòng nhập tiêu đề bài tập.", true);
      return;
    }
    if (!hwRubric.trim()) {
      notify("Vui lòng nhập tiêu chí chấm điểm Rubric.", true);
      return;
    }

    setCreatingHw(true);
    try {
      const created = await api.request("/lms/assignments", {
        method: "POST",
        body: JSON.stringify({
          classId: hwClassId,
          subjectCode: hwSubject,
          pedagogicalStep: hwStep,
          materialId: hwMaterialId || null,
          title: hwTitle.trim(),
          rubricCriteria: hwRubric.trim(),
          problemStatement: hwProblemStatement.trim() || null,
          teacherAttachmentName: hwUploadAttachment?.name || null,
          teacherAttachmentMime: hwUploadAttachment?.mime || null,
          teacherAttachmentSize: hwUploadAttachment?.sizeBytes || null,
          teacherAttachmentDataUrl: hwUploadAttachment?.dataUrl || null,
          headerHexSample: hwUploadAttachment?.headerHexSample || undefined,
          dueAt: hwDueAt ? new Date(hwDueAt).toISOString() : undefined,
        }),
      });
      if (created?.assignment_id && hwUploadAttachment?.dataUrl) {
        const cachedUrl = hwUploadAttachment.dataUrl;
        setHwAttachmentCache((prev) => ({
          ...prev,
          [created.assignment_id]: { dataUrl: cachedUrl, loading: false },
        }));
      }
      notify("Đã giao bài tập mới thành công! Học sinh trong lớp đã nhận được đề bài & tệp đính kèm trên Cổng Học tập.");
      setHwTitle("");
      setHwProblemStatement("");
      setHwUploadAttachment(null);
      setShowCreateHwForm(false);
      if (created?.assignment_id) {
        setSelectedHwId(created.assignment_id);
      }
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setCreatingHw(false);
    }
  };

  const handleToggleHomeworkActive = async (assignmentId: string, nextActive: boolean) => {
    setOptimisticHwActive((prev) => ({ ...prev, [assignmentId]: nextActive }));
    notify(nextActive ? "Đã mở lại thời hạn nhận bài tập." : "Đã khóa nhận bài nộp cho nhiệm vụ này.");
    try {
      await api.request(`/lms/assignments/${assignmentId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isHomeworkActive: nextActive }),
      });
      void onRefresh().finally(() => {
        setOptimisticHwActive((prev) => {
          const next = { ...prev };
          delete next[assignmentId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticHwActive((prev) => {
        const next = { ...prev };
        delete next[assignmentId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleSubmitStudentHomework = async (assignmentId: string, existingAnswer?: string) => {
    const text = (studentDrafts[assignmentId] ?? existingAnswer ?? "").trim();
    if (!text) {
      notify("Em vui lòng nhập lời giải hoặc nội dung bài làm trước khi bấm Nộp bài.", true);
      return;
    }
    setOptimisticStudentSubs((prev) => ({
      ...prev,
      [assignmentId]: { content_answer: text, submitted_at: new Date().toISOString() },
    }));
    notify("Em đã nộp bài tập thành công! Giáo viên bộ môn sẽ chấm theo tiêu chí Rubric và phản hồi sớm.");
    setSubmittingHwId(assignmentId);
    try {
      await api.request(`/lms/assignments/${assignmentId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          contentAnswer: text,
          attachmentFilename: studentAttachNames[assignmentId]?.trim() || undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticStudentSubs((prev) => {
          const next = { ...prev };
          delete next[assignmentId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticStudentSubs((prev) => {
        const next = { ...prev };
        delete next[assignmentId];
        return next;
      });
      notify(err.message, true);
    } finally {
      setSubmittingHwId(null);
    }
  };

  const handleGradeSubmission = async (submissionId: string) => {
    const scoreNum = Number(gradeScore);
    if (Number.isNaN(scoreNum) || scoreNum < 0 || scoreNum > 10) {
      notify("Điểm chấm Rubric phải là số từ 0.0 đến 10.0.", true);
      return;
    }
    const fb = gradeFeedback.trim();
    const pushCol = gradePushCol;
    setOptimisticGrades((prev) => ({
      ...prev,
      [submissionId]: { rubric_score: scoreNum, teacher_feedback: fb },
    }));
    setGradingSubmissionId(null);
    notify(
      pushCol
        ? `Đã chấm ${scoreNum} điểm và đẩy Điểm đề xuất vào cột ${pushCol.toUpperCase()} trên Sổ điểm M3.2!`
        : `Đã lưu kết quả chấm ${scoreNum} điểm và phản hồi cá nhân hóa cho học sinh.`
    );
    try {
      await api.request(`/lms/submissions/${submissionId}/grade`, {
        method: "POST",
        body: JSON.stringify({
          rubricScore: scoreNum,
          teacherFeedback: fb,
          targetGradebookCol: pushCol || undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticGrades((prev) => {
          const next = { ...prev };
          delete next[submissionId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticGrades((prev) => {
        const next = { ...prev };
        delete next[submissionId];
        return next;
      });
      notify(err.message, true);
    }
  };

  // --- Handlers M4.2 Học liệu ---
  const uploadCleanMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim()) {
      notify("Vui lòng nhập tên bài giảng trước khi tải lên kho học liệu.", true);
      return;
    }
    const extMap: Record<string, string> = {
      SCORM_HTML5: "zip",
      STUDIO_VIDEO_HLS: "m3u8",
      STEM_VR_3D: "glb",
      SLIDE_PDF: "pdf",
    };
    const submittedTitle = matTitle.trim();
    setMatTitle("");
    try {
      await api.request("/lcms/materials", {
        method: "POST",
        body: JSON.stringify({
          title: submittedTitle,
          formatType: matFormat,
          subjectCode: matSubject,
          gradeLevel: sisData?.classes?.[0]?.grade_level || 10,
          topicGdpt2018: `Chuyên đề ${SUBJECT_NAMES[matSubject] || matSubject} (Chương trình GDPT 2018)`,
          filename: `hoc-lieu-${matSubject.toLowerCase()}.${extMap[matFormat] || "zip"}`,
          summaryForRag: `Tài liệu chuẩn hóa môn ${SUBJECT_NAMES[matSubject] || matSubject}: "${submittedTitle}" phục vụ giảng dạy kết hợp và tra cứu AI Socratic.`,
        }),
      });
      notify("Học liệu đã vượt qua kiểm dịch an toàn tệp (M7.4) và chuyển sang chờ Tổ chuyên môn thẩm định.");
      void onRefresh();
    } catch (err: any) {
      setMatTitle(submittedTitle);
      notify(err.message, true);
    }
  };

  const handleReviewStep = async (materialId: string, stage: "DEPT_REVIEW" | "BGH_APPROVE" | "REJECT") => {
    const nextStatus =
      stage === "DEPT_REVIEW"
        ? "BGH_APPROVAL_PENDING"
        : stage === "BGH_APPROVE"
          ? "PUBLISHED_APPROVED"
          : "REJECTED";
    setOptimisticMatStatus((prev) => ({ ...prev, [materialId]: nextStatus }));
    notify(
      stage === "DEPT_REVIEW"
        ? "Đã thẩm định cấp Tổ chuyên môn — chuyển trình Ban Giám hiệu phê duyệt."
        : stage === "BGH_APPROVE"
          ? "Đã phê duyệt phát hành vào kho học liệu chuẩn toàn trường."
          : "Đã trả lại học liệu kèm góp ý chỉnh sửa chuyên môn."
    );
    try {
      await api.request(`/lcms/materials/${materialId}/review`, {
        method: "POST",
        body: JSON.stringify({
          stage,
          note:
            stage === "DEPT_REVIEW"
              ? "Tổ chuyên môn đã rà soát nội dung khoa học, ma trận GDPT 2018 & bản quyền hợp lệ."
              : stage === "BGH_APPROVE"
                ? "Ban Giám hiệu phê duyệt phát hành vào Kho chuẩn trường & Pre-cache xuống Edge LAN."
                : "Đề nghị tác giả rà soát bổ sung câu hỏi vận dụng trước khi trình duyệt lại.",
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticMatStatus((prev) => {
          const next = { ...prev };
          delete next[materialId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticMatStatus((prev) => {
        const next = { ...prev };
        delete next[materialId];
        return next;
      });
      notify(err.message, true);
    }
  };

  // --- Handlers M4.3 Khảo thí & Giao bài kiểm tra ---
  const allMergedExams = useMemo(() => {
    return (examSmartData?.exams || [])
      .filter((ex: any) => !optimisticDeletedExamIds[ex.exam_id])
      .map((ex: any) => (optimisticExamEdits[ex.exam_id] ? { ...ex, ...optimisticExamEdits[ex.exam_id] } : ex));
  }, [examSmartData?.exams, optimisticDeletedExamIds, optimisticExamEdits]);

  const filteredExams = useMemo(() => {
    return allMergedExams.filter((ex: any) => {
      if (!isStudent && examFilterClassId !== "ALL" && ex.class_id !== examFilterClassId) return false;
      if (!isStudent && examFilterStatus !== "ALL" && ex.status !== examFilterStatus) return false;
      if (examFilterSubject !== "ALL" && ex.subject_code !== examFilterSubject) return false;
      if (examFilterCol !== "ALL" && ex.target_gradebook_col !== examFilterCol) return false;
      return matchesVietnameseSearch(
        [
          ex.title,
          ex.matrix_summary,
          ex.class_name,
          ex.assigned_teacher_name,
          SUBJECT_NAMES[ex.subject_code],
          ex.subject_code,
        ],
        examSearch
      );
    });
  }, [
    allMergedExams,
    isStudent,
    examFilterClassId,
    examFilterStatus,
    examFilterSubject,
    examFilterCol,
    examSearch,
  ]);

  // Chỉ mở chi tiết đề kiểm tra KHI người dùng bấm chọn đề đó (mặc định "" = chỉ hiện danh sách gọn gàng!)
  const selectedExam = useMemo(() => {
    if (!selectedExamId) return null;
    return allMergedExams.find((e: any) => e.exam_id === selectedExamId) || null;
  }, [allMergedExams, selectedExamId]);

  const currentExamAnswers = selectedExam ? answersByExam[selectedExam.exam_id] || {} : {};

  // Đồng hồ đếm ngược thời gian làm bài cho Học sinh khi đang mở bài kiểm tra
  useEffect(() => {
    if (!isStudent || subTab !== "EXAM" || !selectedExam || selectedExam.status !== "OPEN") return;
    const eid = selectedExam.exam_id;
    setExamTimerByExamId((prev) => {
      if (prev[eid] !== undefined) return prev;
      return { ...prev, [eid]: Math.max(60, Number(selectedExam.duration_minutes || 25) * 60) };
    });

    const interval = window.setInterval(() => {
      setExamTimerByExamId((prev) => {
        const cur = prev[eid];
        if (cur === undefined || cur <= 0) return prev;
        return { ...prev, [eid]: cur - 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isStudent, subTab, selectedExam]);

  const setExamOption = (examId: string, questionId: string, optIdx: number) => {
    setAnswersByExam((prev) => ({
      ...prev,
      [examId]: {
        ...(prev[examId] || {}),
        [questionId]: optIdx,
      },
    }));
  };

  const handleAssignExamStatus = async (
    examObj: any,
    nextStatus: "OPEN" | "SEALED" | "CLOSED_PUSHED"
  ) => {
    const eid = examObj.exam_id;
    const optimisticPatch = {
      status: nextStatus,
      assigned_teacher_name: profile?.full_name || examObj.assigned_teacher_name,
      assigned_at: nextStatus === "OPEN" ? new Date().toISOString() : examObj.assigned_at,
    };
    setOptimisticExamEdits((prev) => ({
      ...prev,
      [eid]: { ...(prev[eid] || {}), ...optimisticPatch },
    }));

    if (nextStatus === "OPEN") {
      notify(
        `Đã GIAO BÀI KIỂM TRA "${examObj.title}" cho Lớp ${examObj.class_name || ""}! Học sinh trong lớp đã nhìn thấy đề do thầy/cô giao để vào làm bài.`
      );
    } else if (nextStatus === "SEALED") {
      notify(
        `Đã thu hồi đề "${examObj.title}" về trạng thái Chưa giao — Học sinh sẽ không thấy bài kiểm tra này trên màn hình làm bài nữa.`
      );
    } else {
      notify(`Đã khóa nhận bài nộp cho bài kiểm tra "${examObj.title}".`);
    }

    try {
      await api.request(`/exams/${eid}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      void onRefresh().finally(() => {
        setOptimisticExamEdits((prev) => {
          const next = { ...prev };
          delete next[eid];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticExamEdits((prev) => {
        const next = { ...prev };
        delete next[eid];
        return next;
      });
      notify(err.message, true);
    }
  };

  const processExamFileSelected = async (file: File, mode: "CREATE" | "EDIT") => {
    setExamUploadingFile(true);
    try {
      const parsed = await parseExamUploadFile(file);
      if (mode === "CREATE") {
        setNewExamAttachment(parsed.attachment);
        if (!newExamTitle.trim() && parsed.suggestedTitle) {
          setNewExamTitle(parsed.suggestedTitle);
        }
        if (parsed.suggestedDurationMinutes) {
          setNewExamDuration(String(parsed.suggestedDurationMinutes));
        }
        if (parsed.questions.length > 0) {
          setNewExamQuestions(parsed.questions);
          setNewExamIsVisualSheet(false);
          notify(
            `Đã tách tự động ${parsed.questions.length} câu hỏi trắc nghiệm (chuẩn thang 10 điểm) và đính kèm tệp "${file.name}"!`
          );
        } else {
          setNewExamIsVisualSheet(true);
          notify(
            `Đã đính kèm đề "${file.name}" (${formatFileSize(file.size)})! Thầy/Cô có thể tạo nhanh phiếu đáp án A/B/C/D ngay bên dưới mà không cần gõ lại từng câu.`
          );
        }
      } else {
        setEditExamDraft((prev) => ({
          ...prev,
          title: prev.title.trim() ? prev.title : parsed.suggestedTitle || prev.title,
          durationMinutes: parsed.suggestedDurationMinutes
            ? String(parsed.suggestedDurationMinutes)
            : prev.durationMinutes,
          newAttachment: parsed.attachment,
          clearAttachment: false,
        }));
        if (parsed.questions.length > 0) {
          setEditExamQuestions(parsed.questions);
          notify(`Đã cập nhật ${parsed.questions.length} câu hỏi trắc nghiệm từ tệp "${file.name}"!`);
        } else {
          notify(`Đã đính kèm tệp đề "${file.name}" cho bài kiểm tra này!`);
        }
      }
    } catch (err: any) {
      notify(err.message || "Không đọc được tệp đề kiểm tra tải lên.", true);
    } finally {
      setExamUploadingFile(false);
    }
  };

  const submitCreateExam = async (assignImmediately: boolean) => {
    const targetClassId = newExamClassId || hwClassId || sisData?.classes?.[0]?.class_id;
    if (!targetClassId) {
      notify("Chưa tìm thấy lớp học để tạo đề kiểm tra.", true);
      return;
    }
    if (!newExamTitle.trim()) {
      notify("Vui lòng nhập tên bài kiểm tra trực tuyến.", true);
      return;
    }
    if (newExamQuestions.length === 0) {
      notify("Đề kiểm tra cần có ít nhất 1 câu hỏi trắc nghiệm.", true);
      return;
    }

    setCreatingExam(true);
    try {
      const created = await api.request("/exams", {
        method: "POST",
        body: JSON.stringify({
          classId: targetClassId,
          subjectCode: newExamSubject,
          title: newExamTitle.trim(),
          targetGradebookCol: newExamCol,
          durationMinutes: Number(newExamDuration || 25),
          assignImmediately,
          dueAt: newExamDueAt ? new Date(newExamDueAt).toISOString() : undefined,
          attachmentName: newExamAttachment?.name || null,
          attachmentMime: newExamAttachment?.mime || null,
          attachmentSize: newExamAttachment?.sizeBytes || null,
          attachmentDataUrl: newExamAttachment?.dataUrl || null,
          headerHexSample: newExamAttachment?.headerHexSample || undefined,
          questions: newExamQuestions,
        }),
      });
      if (created?.exam_id && newExamAttachment?.dataUrl) {
        const cachedUrl = newExamAttachment.dataUrl;
        setExamAttachmentCache((prev) => ({
          ...prev,
          [created.exam_id]: { dataUrl: cachedUrl, loading: false },
        }));
      }
      const clsObj = (sisData?.classes || []).find((c: any) => c.class_id === targetClassId);
      notify(
        assignImmediately
          ? `Đã tạo và GIAO NGAY bài kiểm tra "${created.title}" cho Lớp ${clsObj?.class_name || created.class_name || ""}! Học sinh đã thấy bài kiểm tra để vào làm.`
          : `Đã lưu đề chuẩn bị "${created.title}" (Trạng thái: Chưa giao — Học sinh chưa thấy cho tới khi thầy/cô bấm nút "Giao bài kiểm tra").`
      );
      setNewExamTitle("");
      setNewExamAttachment(null);
      setNewExamIsVisualSheet(false);
      setQuickAnswerKeyInput("");
      setShowCreateExamForm(false);
      setSelectedExamId(created.exam_id);
      void onRefresh();
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setCreatingExam(false);
    }
  };

  const submitStudentExam = async (examObj: any) => {
    const qList: any[] = examObj?.questions_json || [];
    const selected = answersByExam[examObj.exam_id] || {};
    const unanswered = qList.filter((q) => selected[q.id] === undefined);
    if (unanswered.length > 0) {
      notify(
        `Em còn ${unanswered.length} câu hỏi chưa chọn đáp án. Vui lòng hoàn thành tất cả các câu trước khi nộp bài.`,
        true
      );
      return;
    }

    // Tính điểm tức thời (0ms) ngay trên trình duyệt để học sinh nhận phản hồi không phải chờ mạng
    let totalPts = 0;
    let maxPts = 0;
    for (const q of qList) {
      const pts = Number(q.points) || 0;
      maxPts += pts;
      if (Number(selected[q.id]) === Number(q.correctIndex)) {
        totalPts += pts;
      }
    }
    const normScore = maxPts > 0 && Math.abs(maxPts - 10) > 0.01 ? (totalPts / maxPts) * 10 : totalPts;
    const previewScore = Math.round(normScore * 100) / 100;
    const hadPrevOpt = optimisticStudentAttempts[examObj.exam_id];

    setOptimisticStudentAttempts((prev) => ({
      ...prev,
      [examObj.exam_id]: {
        exam_id: examObj.exam_id,
        answers_json: selected,
        auto_score: previewScore,
        status: "SUBMITTED",
        last_autosaved_at: new Date().toISOString(),
      },
    }));
    notify(
      `Em đã nộp bài kiểm tra thành công! Điểm đạt được: ${previewScore} / 10 điểm (đang đồng bộ kết quả về giáo viên giao bài...).`
    );

    const capturedBlur = tabBlurCount;
    setTabBlurCount(0);
    setSubmittingExamId(examObj.exam_id);
    try {
      const res = await api.request(`/exams/${examObj.exam_id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          selectedIndices: selected,
          tabBlurCount: capturedBlur,
        }),
      });
      setOptimisticStudentAttempts((prev) => ({
        ...prev,
        [examObj.exam_id]: res.attempt,
      }));
      notify(
        `Em đã nộp bài kiểm tra thành công! Điểm đạt được: ${res.attempt?.auto_score} / 10 điểm (đã gửi kết quả về giáo viên giao bài chờ duyệt vào sổ điểm).`
      );
      void onRefresh();
    } catch (err: any) {
      setOptimisticStudentAttempts((prev) => {
        const next = { ...prev };
        if (hadPrevOpt) next[examObj.exam_id] = hadPrevOpt;
        else delete next[examObj.exam_id];
        return next;
      });
      notify(err.message, true);
    } finally {
      setSubmittingExamId(null);
    }
  };

  // --- Handlers M4.4 Điểm danh ---
  const recordAttendance = async (
    studentId: string,
    studentClassId: string | undefined,
    status: "PRESENT" | "LATE" | "EXCUSED_ABSENT" | "UNEXCUSED_ABSENT"
  ) => {
    const classId = studentClassId || sisData?.classes?.[0]?.class_id;
    if (!classId) {
      notify("Không tìm thấy lớp học của học sinh để ghi nhận điểm danh.", true);
      return;
    }
    const isOfflineNow = examSmartData?.wanStatus === "OFFLINE_LAN";
    // Cập nhật tức thời (0ms) trên giao diện: chuyển ngay học sinh sang cột Đã điểm danh bên phải (hoặc đổi trạng thái ngay)
    setOptimisticAtt((prev) => ({
      ...prev,
      [studentId]: {
        status,
        synced_from_edge: !isOfflineNow,
        recorded_at: new Date().toISOString(),
      },
    }));
    setEditingAttStudentId(null);
    notify(
      !isOfflineNow
        ? "Đã cập nhật trạng thái điểm danh của học sinh."
        : "Đang mất Internet — Điểm danh đã lưu an toàn tại bộ đệm mạng LAN của trường và sẽ tự đồng bộ khi có mạng."
    );

    try {
      await api.request("/smart-classroom/attendance", {
        method: "POST",
        body: JSON.stringify({ classId, studentId, status }),
      });
      void onRefresh().finally(() => {
        setOptimisticAtt((prev) => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAtt((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const clearStudentAttendanceToday = async (studentId: string) => {
    setOptimisticAtt((prev) => ({
      ...prev,
      [studentId]: {
        status: null,
        synced_from_edge: true,
        recorded_at: new Date().toISOString(),
      },
    }));
    setEditingAttStudentId(null);
    notify("Đã hoàn tác điểm danh — học sinh đã được chuyển lại về cột Chờ điểm danh bên trái.");

    try {
      await api.request(`/smart-classroom/attendance/${studentId}`, {
        method: "DELETE",
      });
      void onRefresh().finally(() => {
        setOptimisticAtt((prev) => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAtt((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const markAllRemainingPresent = async (studentsToMark: any[]) => {
    if (studentsToMark.length === 0) return;
    setBulkMarkingPresent(true);
    const isOfflineNow = examSmartData?.wanStatus === "OFFLINE_LAN";
    const nowIso = new Date().toISOString();
    setOptimisticAtt((prev) => {
      const next = { ...prev };
      for (const st of studentsToMark) {
        next[st.student_id] = { status: "PRESENT", synced_from_edge: !isOfflineNow, recorded_at: nowIso };
      }
      return next;
    });

    try {
      await Promise.all(
        studentsToMark.map((st) => {
          const classId = st.current_class_id || sisData?.classes?.[0]?.class_id;
          if (!classId) return Promise.resolve();
          return api.request("/smart-classroom/attendance", {
            method: "POST",
            body: JSON.stringify({ classId, studentId: st.student_id, status: "PRESENT" }),
          });
        })
      );
      notify(`Đã điểm danh "Có mặt" cho ${studentsToMark.length} học sinh còn lại.`);
      setBulkMarkingPresent(false);
      void onRefresh().finally(() => {
        setOptimisticAtt({});
      });
    } catch (err: any) {
      setOptimisticAtt({});
      setBulkMarkingPresent(false);
      notify(err.message, true);
    }
  };

  const isOfflineLan = examSmartData?.wanStatus === "OFFLINE_LAN";
  const cleanMaterialsForSubject = (lmsData?.materials || []).filter(
    (m: any) => m.virus_scan_status === "CLEAN" && (!hwSubject || m.subject_code === hwSubject)
  );
  const previewedMaterial = (lmsData?.materials || []).find((m: any) => m.material_id === previewMaterialId);

  const allMergedAssignments = useMemo(() => {
    return (lmsData?.assignments || [])
      .filter((a: any) => !optimisticDeletedHwIds[a.assignment_id])
      .map((a: any) => (optimisticHwEdits[a.assignment_id] ? { ...a, ...optimisticHwEdits[a.assignment_id] } : a));
  }, [lmsData?.assignments, optimisticDeletedHwIds, optimisticHwEdits]);

  const selectedHomework = useMemo(() => {
    if (!selectedHwId) return null;
    return allMergedAssignments.find((a: any) => a.assignment_id === selectedHwId) || null;
  }, [allMergedAssignments, selectedHwId]);

  // Tải lười (lazy-fetch) dữ liệu tệp đính kèm của Bài tập chỉ khi người dùng mở bài tập đó
  useEffect(() => {
    const aid = selectedHomework?.assignment_id;
    if (!aid || (!selectedHomework?.has_teacher_attachment && !selectedHomework?.teacher_attachment_name)) return;
    if (hwAttachmentCache[aid]) return;

    setHwAttachmentCache((prev) => ({ ...prev, [aid]: { dataUrl: null, loading: true } }));
    api
      .request(`/lms/assignments/${aid}/attachment`)
      .then((res: any) => {
        setHwAttachmentCache((prev) => ({
          ...prev,
          [aid]: { dataUrl: res?.attachmentDataUrl || null, loading: false },
        }));
      })
      .catch(() => {
        setHwAttachmentCache((prev) => ({ ...prev, [aid]: { dataUrl: null, loading: false } }));
      });
  }, [
    selectedHomework?.assignment_id,
    selectedHomework?.has_teacher_attachment,
    selectedHomework?.teacher_attachment_name,
    hwAttachmentCache,
  ]);

  // Tải lười (lazy-fetch) dữ liệu tệp đề đính kèm của Bài kiểm tra chỉ khi mở đề đó
  useEffect(() => {
    const eid = selectedExam?.exam_id;
    if (!eid || (!selectedExam?.has_attachment && !selectedExam?.attachment_name)) return;
    if (examAttachmentCache[eid]) return;

    setExamAttachmentCache((prev) => ({ ...prev, [eid]: { dataUrl: null, loading: true } }));
    api
      .request(`/exams/${eid}/attachment`)
      .then((res: any) => {
        setExamAttachmentCache((prev) => ({
          ...prev,
          [eid]: { dataUrl: res?.attachmentDataUrl || null, loading: false },
        }));
      })
      .catch(() => {
        setExamAttachmentCache((prev) => ({ ...prev, [eid]: { dataUrl: null, loading: false } }));
      });
  }, [selectedExam?.exam_id, selectedExam?.has_attachment, selectedExam?.attachment_name, examAttachmentCache]);

  const filteredAssignments = useMemo(() => {
    return allMergedAssignments.filter((a: any) => {
      if (hwFilterSubject !== "ALL" && a.subject_code !== hwFilterSubject) return false;
      if (hwFilterStep !== "ALL" && a.pedagogical_step !== hwFilterStep) return false;
      const subs = submissionsByAssignment.get(a.assignment_id) || [];
      if (hwFilterStatus === "ACTIVE" && !a.is_homework_active) return false;
      if (hwFilterStatus === "CLOSED" && a.is_homework_active) return false;
      if (
        hwFilterStatus === "UNGRADED" &&
        !subs.some((s: any) => s.rubric_score === null || s.rubric_score === undefined)
      ) {
        return false;
      }
      if (hwFilterStatus === "UNSUBMITTED" && subs.length > 0) return false;
      if (
        hwFilterStatus === "GRADED" &&
        !subs.some((s: any) => s.rubric_score !== null && s.rubric_score !== undefined)
      ) {
        return false;
      }
      return matchesVietnameseSearch(
        [
          a.title,
          a.rubric_criteria,
          a.teacher_name,
          a.class_name,
          SUBJECT_NAMES[a.subject_code],
          a.material_title,
          ...subs.map((s: any) => s.student_name),
        ],
        hwSearch
      );
    });
  }, [
    allMergedAssignments,
    hwFilterSubject,
    hwFilterStep,
    hwFilterStatus,
    hwSearch,
    submissionsByAssignment,
  ]);

  const filteredMaterials = useMemo(() => {
    const list = (lmsData?.materials || [])
      .filter((m: any) => !optimisticDeletedMatIds[m.material_id])
      .map((m: any) => {
        const withStatus = optimisticMatStatus[m.material_id]
          ? { ...m, review_status: optimisticMatStatus[m.material_id] }
          : m;
        return optimisticMatEdits[m.material_id] ? { ...withStatus, ...optimisticMatEdits[m.material_id] } : withStatus;
      });
    return list.filter((m: any) => {
      if (matFilterSubject !== "ALL" && m.subject_code !== matFilterSubject) return false;
      if (matFilterFormat !== "ALL" && m.format_type !== matFilterFormat) return false;
      if (matFilterStatus !== "ALL" && m.review_status !== matFilterStatus) return false;
      return matchesVietnameseSearch(
        [m.title, m.topic_gdpt2018, m.author_name, SUBJECT_NAMES[m.subject_code], FORMAT_LABELS[m.format_type]],
        matSearch
      );
    });
  }, [
    lmsData?.materials,
    optimisticDeletedMatIds,
    optimisticMatEdits,
    optimisticMatStatus,
    matFilterSubject,
    matFilterFormat,
    matFilterStatus,
    matSearch,
  ]);

  const todayDateKey = useMemo(
    () =>
      examSmartData?.todayDateKey ||
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()),
    [examSmartData?.todayDateKey]
  );

  // Bản ghi điểm danh HÔM NAY của từng học sinh (mỗi học sinh tối đa 1 trạng thái hiện hành trong ngày)
  const todayAttendanceMap = useMemo(() => {
    const map = new Map<
      string,
      { attendance_status: string; synced_from_edge: boolean; recorded_at: string; session_date_key: string }
    >();
    for (const ar of examSmartData?.attendanceRecords || []) {
      const dKey = ar.session_date_key || String(ar.session_date || "").slice(0, 10);
      if (dKey === todayDateKey && ar.student_id && !map.has(ar.student_id)) {
        map.set(ar.student_id, {
          attendance_status: ar.attendance_status,
          synced_from_edge: Boolean(ar.synced_from_edge),
          recorded_at: ar.recorded_at || todayDateKey,
          session_date_key: dKey,
        });
      }
    }
    for (const [stuId, opt] of Object.entries(optimisticAtt)) {
      if (opt.status === null) {
        map.delete(stuId);
      } else {
        map.set(stuId, {
          attendance_status: opt.status,
          synced_from_edge: opt.synced_from_edge,
          recorded_at: opt.recorded_at,
          session_date_key: todayDateKey,
        });
      }
    }
    return map;
  }, [examSmartData?.attendanceRecords, todayDateKey, optimisticAtt]);

  const studentsInAttendanceScope = useMemo(() => {
    const list = sisData?.students || [];
    return list.filter((st: any) => {
      if (attFilterClassId !== "ALL" && st.current_class_id !== attFilterClassId) return false;
      return matchesVietnameseSearch([st.full_name, st.moet_student_code, st.class_name], attSearch);
    });
  }, [sisData?.students, attFilterClassId, attSearch]);

  // Cột trái: CHỈ hiển thị học sinh CHƯA điểm danh hôm nay (khi bấm điểm danh sẽ chuyển sang phải ngay)
  const unmarkedTodayStudents = useMemo(() => {
    if (attFilterStatus !== "ALL" && attFilterStatus !== "UNMARKED") return [];
    return studentsInAttendanceScope.filter((st: any) => !todayAttendanceMap.has(st.student_id));
  }, [studentsInAttendanceScope, todayAttendanceMap, attFilterStatus]);

  // Cột phải: Danh sách học sinh ĐÃ điểm danh hôm nay (cho phép sửa trạng thái trực tiếp hoặc hoàn tác)
  const markedTodayStudents = useMemo(() => {
    if (attFilterStatus === "UNMARKED") return [];
    return studentsInAttendanceScope
      .filter((st: any) => {
        const rec = todayAttendanceMap.get(st.student_id);
        if (!rec) return false;
        if (attFilterStatus !== "ALL" && rec.attendance_status !== attFilterStatus) return false;
        return true;
      })
      .map((st: any) => ({
        student: st,
        record: todayAttendanceMap.get(st.student_id)!,
      }))
      .sort((a: any, b: any) => String(b.record.recorded_at).localeCompare(String(a.record.recorded_at)));
  }, [studentsInAttendanceScope, todayAttendanceMap, attFilterStatus]);

  const todaySummaryCounts = useMemo(() => {
    const counts = { PRESENT: 0, LATE: 0, EXCUSED_ABSENT: 0, UNEXCUSED_ABSENT: 0 };
    for (const st of sisData?.students || []) {
      if (attFilterClassId !== "ALL" && st.current_class_id !== attFilterClassId) continue;
      const rec = todayAttendanceMap.get(st.student_id);
      if (rec && rec.attendance_status in counts) {
        counts[rec.attendance_status as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [sisData?.students, attFilterClassId, todayAttendanceMap]);

  const filteredAttendanceRecords = useMemo(() => {
    const list = examSmartData?.attendanceRecords || [];
    return list.filter((ar: any) => {
      if (attFilterStatus !== "ALL" && attFilterStatus !== "UNMARKED" && ar.attendance_status !== attFilterStatus) {
        return false;
      }
      return matchesVietnameseSearch(
        [ar.student_name, ar.class_name, ar.session_date_key || String(ar.session_date).slice(0, 10)],
        attSearch
      );
    });
  }, [examSmartData?.attendanceRecords, attFilterStatus, attSearch]);

  const filteredMyGrades = useMemo(() => {
    const list = gradebookData?.entries || [];
    return list.filter((g: any) => {
      if (myGradeFilterSubject !== "ALL" && g.subject_code !== myGradeFilterSubject) return false;
      return matchesVietnameseSearch(
        [SUBJECT_NAMES[g.subject_code], g.subject_code, g.teacher_comment],
        myGradeSearch
      );
    });
  }, [gradebookData?.entries, myGradeFilterSubject, myGradeSearch]);

  return (
    <div>
      <PageHeader
        title={isStudent ? "Không gian Học tập, Lịch học & Kiểm tra" : "Dạy học, Lịch học, Học liệu & Khảo thí"}
        description={
          isStudent
            ? "Xem thời khóa biểu và dặn dò từng tiết của lớp, làm bài tập về nhà, học bài giảng điện tử, kiểm tra trực tuyến và theo dõi kết quả cá nhân."
            : "Quản lý & chỉnh sửa thời khóa biểu lớp học, giao và chấm bài tập LMS, học liệu thẩm định 2 cấp, khảo thí trực tuyến và điểm danh."
        }
      />

      <SegmentedTabs<TeachingSubTab>
        active={subTab}
        onChange={(nextTab) => {
          setSubTab(nextTab);
          setSelectedHwId(null);
          setSelectedExamId("");
          setShowCreateHwForm(false);
          setShowCreateExamForm(false);
          setEditingHwId(null);
          setEditingExamId(null);
        }}
        tabs={tabs}
      />

      {/* ================= TAB 0: LỊCH HỌC & THỜI KHÓA BIỂU TUẦN (HS XEM / GV CHỈNH SỬA) ================= */}
      {subTab === "TIMETABLE" && (
        <ClassTimetableView
          sisData={sisData}
          canEdit={canAuthorMaterial || role === "REGISTRAR"}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}

      {/* ================= TAB 0B: BÀI GIẢNG THÔNG MINH AI, TRÌNH CHIẾU TV & MINI-GAME QUIZIZZ ================= */}
      {subTab === "SMART_LESSON" &&
        (isStudent ? (
          <SmartLessonStudentLiveView notify={notify} />
        ) : (
          <SmartLessonStudioPanel
            sisData={sisData}
            initialPrefill={smartLessonPrefill}
            notify={notify}
          />
        ))}

      {/* ================= TAB 1: BÀI TẬP & GIAO BÀI (DANH SÁCH GỌN → BẤM BÀI NÀO VÀO RIÊNG BÀI ĐÓ) ================= */}
      {subTab === "HOMEWORK" && (
        <div
          key={`hw-view-${showCreateHwForm ? "create" : selectedHomework?.assignment_id || "list"}`}
          className="space-y-4 ths-view-enter"
        >
          {/* CHẾ ĐỘ 1: MÀN HÌNH SOẠN & GIAO BÀI TẬP MỚI (DÀNH CHO GIÁO VIÊN) */}
          {canAuthorMaterial && showCreateHwForm ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                <button
                  type="button"
                  onClick={() => setShowCreateHwForm(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Quay lại danh sách bài tập
                </button>
                <span className="text-xs font-bold text-[#0369A1]">Giao bài tập mới cho lớp học</span>
              </div>

              <SectionCard
                title="Giao nhiệm vụ & Bài tập học tập mới (LMS)"
                subtitle="Tự động đồng bộ danh sách lớp từ SIS, gắn học liệu chuẩn và định nghĩa rõ thang chấm Rubric"
                moduleTag="M4.1"
              >
                <form onSubmit={handleCreateHomework} className="space-y-4">
                  {/* VÙNG KÉO-THẢ / TẢI TỆP ĐỀ BÀI TẬP ĐỂ TỰ ĐỘNG ĐIỀN ĐỠ NHẬP TAY */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setHwDragOver(true);
                    }}
                    onDragLeave={() => setHwDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setHwDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void processHomeworkFileSelected(f, "CREATE");
                    }}
                    className={`p-4 rounded-xl border border-dashed transition-colors ${
                      hwDragOver
                        ? "border-[#2584DB] bg-[#E0F2FE]"
                        : "border-[#3898EC] bg-[#F0F9FF] hover:bg-[#E0F2FE]/55"
                    }`}
                  >
                    <input
                      ref={hwCreateFileInputRef}
                      type="file"
                      accept=".docx,.txt,.md,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void processHomeworkFileSelected(f, "CREATE");
                        e.target.value = "";
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white border border-[#93C5FD] flex items-center justify-center text-[#2584DB] shrink-0">
                          {hwUploadingFile ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Upload className="w-5 h-5" />
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-[#0369A1]">
                            Tải file đề bài tập lên để tự động điền (không cần nhập tay)
                          </div>
                          <div className="text-xs text-slate-600">
                            Kéo-thả hoặc chọn tệp <strong>Word (.docx), .txt, .csv</strong> để tự động tách tiêu đề, nội dung đề bài &amp; Rubric — hoặc tải <strong>.pdf / ảnh chụp phiếu bài tập</strong> để đính kèm trực tiếp cho học sinh.
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadSampleHomeworkTemplate(SUBJECT_NAMES[hwSubject] || hwSubject)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#EEF7FF] border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                          Tải file mẫu (.txt)
                        </button>
                        <button
                          type="button"
                          disabled={hwUploadingFile}
                          onClick={() => hwCreateFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {hwUploadingFile ? "Đang đọc tệp..." : "Chọn tệp đề từ máy tính"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {hwUploadAttachment && (
                    <AttachmentPreviewCard
                      label="Tệp đề bài tập sẽ đính kèm cho học sinh"
                      name={hwUploadAttachment.name}
                      mime={hwUploadAttachment.mime}
                      sizeBytes={hwUploadAttachment.sizeBytes}
                      dataUrl={hwUploadAttachment.dataUrl}
                      oversizedNote={hwUploadAttachment.oversizedForInlineStorage}
                      onRemove={() => setHwUploadAttachment(null)}
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Lớp nhận bài tập</label>
                      <select
                        value={hwClassId}
                        onChange={(e) => setHwClassId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        {(sisData?.classes || []).map((c: any) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name} (Khối {c.grade_level})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Môn học phụ trách</label>
                      <select
                        value={hwSubject}
                        onChange={(e) => setHwSubject(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        {selectableSubjectsForClass.map((code) => (
                          <option key={code} value={code}>
                            {SUBJECT_NAMES[code] || code}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Chuỗi hoạt động (CV 5512)</label>
                      <select
                        value={hwStep}
                        onChange={(e) => setHwStep(e.target.value as any)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="KHOI_DONG">1. Khởi động mở đầu</option>
                        <option value="KIEN_THUC_MOI">2. Hình thành kiến thức</option>
                        <option value="LUYEN_TAP">3. Luyện tập củng cố</option>
                        <option value="VAN_DUNG">4. Vận dụng thực tiễn</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Hạn nộp bài</label>
                      <input
                        type="datetime-local"
                        value={hwDueAt}
                        onChange={(e) => setHwDueAt(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                    <div className="lg:col-span-7">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">Tiêu đề &amp; Yêu cầu bài tập *</label>
                        <button
                          type="button"
                          onClick={() =>
                            setHwTitle(
                              `Bài tập ${SUBJECT_NAMES[hwSubject] || hwSubject}: Phân tích và giải bài toán thực tế theo chủ đề tuần`
                            )
                          }
                          className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1] hover:bg-[#2584DB] hover:text-white cursor-pointer"
                        >
                          Điền mẫu nhanh
                        </button>
                      </div>
                      <input
                        required
                        value={hwTitle}
                        onChange={(e) => setHwTitle(e.target.value)}
                        placeholder="Ví dụ: Khảo sát sự biến thiên và vẽ đồ thị hàm số bậc hai..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <div className="lg:col-span-5">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Đính kèm học liệu tham khảo (Kho LCMS)
                      </label>
                      <select
                        value={hwMaterialId}
                        onChange={(e) => setHwMaterialId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Không đính kèm học liệu --</option>
                        {cleanMaterialsForSubject.map((m: any) => (
                          <option key={m.material_id} value={m.material_id}>
                            {m.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nội dung đề bài &amp; Hướng dẫn chi tiết (tự động điền khi tải file Word / TXT lên)
                    </label>
                    <textarea
                      rows={4}
                      value={hwProblemStatement}
                      onChange={(e) => setHwProblemStatement(e.target.value)}
                      placeholder="Nội dung chi tiết các câu hỏi / bài toán tự luận sẽ tự động điền tại đây khi thầy/cô tải tệp .docx / .txt lên, hoặc nhập bổ sung nếu cần..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Tiêu chí đánh giá &amp; Thang điểm Rubric công khai cho học sinh *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={hwRubric}
                      onChange={(e) => setHwRubric(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <div className="inline-flex items-center gap-2.5 p-1.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                      <button
                        type="button"
                        onClick={() => setShowCreateHwForm(false)}
                        className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={creatingHw}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {creatingHw ? "Đang giao bài..." : "Xác nhận giao bài tập cho lớp"}
                      </button>
                    </div>
                  </div>
                </form>
              </SectionCard>
            </div>
          ) : selectedHomework ? (
            /* CHẾ ĐỘ 2: ĐÃ BẤM VÀO 1 BÀI TẬP → MỞ RIÊNG KHÔNG GIAN LÀM BÀI (HS) HOẶC SỬA ĐỀ & CHẤM BÀI (GV) */
            (() => {
              const a = selectedHomework;
              const isHwActive = optimisticHwActive[a.assignment_id] ?? Boolean(a.is_homework_active);
              const subs = submissionsByAssignment.get(a.assignment_id) || [];
              const mySub = isStudent ? subs[0] : null;
              const isGraded = mySub && mySub.rubric_score !== null && mySub.rubric_score !== undefined;
              const canManageThisHw = canManageClassSubject(a.class_id, a.subject_code, a.teacher_id);
              const pad = (n: number) => String(n).padStart(2, "0");

              return (
                <div className="space-y-4">
                  {/* Thanh điều hướng quay lại danh sách bài tập */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHwId(null);
                        setEditingHwId(null);
                        setConfirmDeleteHwId(null);
                        setGradingSubmissionId(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Quay lại danh sách bài tập ({filteredAssignments.length})
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {isStudent ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate("/ai-ews", {
                              state: {
                                prefillTutorPrompt: `Thầy/cô Gia sư AI ơi, hướng dẫn gợi mở từng bước giúp em cách làm bài tập "${a.title}" (Tiêu chí Rubric: ${a.rubric_criteria}) nhé!`,
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#3898EC] bg-white hover:bg-[#2584DB] hover:text-white text-xs font-bold text-[#0369A1] cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          Hỏi Gia sư AI gợi mở bài này
                        </button>
                      ) : (
                        canManageThisHw && (
                          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white border border-[#93C5FD]">
                            <button
                              type="button"
                              onClick={() => handleToggleHomeworkActive(a.assignment_id, !isHwActive)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                isHwActive
                                  ? "border-[#F59E0B] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E]"
                                  : "border-[#10B981] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46]"
                              }`}
                            >
                              {isHwActive ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  Khóa nhận bài
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  Mở lại nhận bài
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteHwId(null);
                                setEditingHwId((cur) => (cur === a.assignment_id ? null : a.assignment_id));
                                const d = a.due_at ? new Date(a.due_at) : new Date();
                                setEditHwDraft({
                                  title: a.title || "",
                                  pedagogicalStep: a.pedagogical_step || "VAN_DUNG",
                                  rubricCriteria: a.rubric_criteria || "",
                                  problemStatement: a.problem_statement || "",
                                  dueAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
                                  newAttachment: null,
                                  clearAttachment: false,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-xs font-bold text-[#0369A1] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              {editingHwId === a.assignment_id ? "Đóng sửa đề" : "Sửa nội dung bài tập"}
                            </button>

                            {confirmDeleteHwId === a.assignment_id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const aid = a.assignment_id;
                                    setConfirmDeleteHwId(null);
                                    setSelectedHwId(null);
                                    setOptimisticDeletedHwIds((prev) => ({ ...prev, [aid]: true }));
                                    notify(`Đã xóa bài tập "${a.title}".`);
                                    try {
                                      await api.request(`/lms/assignments/${aid}`, { method: "DELETE" });
                                      void onRefresh().finally(() => {
                                        setOptimisticDeletedHwIds((prev) => {
                                          const next = { ...prev };
                                          delete next[aid];
                                          return next;
                                        });
                                      });
                                    } catch (err: any) {
                                      setOptimisticDeletedHwIds((prev) => {
                                        const next = { ...prev };
                                        delete next[aid];
                                        return next;
                                      });
                                      notify(err.message, true);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                                >
                                  Xác nhận xóa
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHwId(null)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteHwId(a.assignment_id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Xóa bài
                              </button>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* Nội dung chi tiết của DUY NHẤT bài tập đang chọn */}
                  <SectionCard
                    title={a.title}
                    subtitle={`${SUBJECT_NAMES[a.subject_code] || a.subject_code} · Lớp ${a.class_name || "10A1"} · Giáo viên giao: ${a.teacher_name || "GV bộ môn"} · Hạn nộp: ${new Date(a.due_at).toLocaleString("vi-VN")}`}
                    moduleTag="M4.1"
                    headerRight={
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge code={a.pedagogical_step} />
                        <StatusBadge code={isHwActive ? "HOMEWORK_ACTIVE" : "HOMEWORK_CLOSED"} />
                      </div>
                    }
                  >
                    <div className="space-y-4">
                      {!isStudent && canManageThisHw && editingHwId === a.assignment_id && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const aid = a.assignment_id;
                            const nextAttachName = editHwDraft.newAttachment
                              ? editHwDraft.newAttachment.name
                              : editHwDraft.clearAttachment
                                ? null
                                : a.teacher_attachment_name;
                            const patch = {
                              title: editHwDraft.title.trim(),
                              pedagogical_step: editHwDraft.pedagogicalStep,
                              rubric_criteria: editHwDraft.rubricCriteria.trim(),
                              problem_statement: editHwDraft.problemStatement.trim() || null,
                              teacher_attachment_name: nextAttachName,
                              teacher_attachment_mime: editHwDraft.newAttachment
                                ? editHwDraft.newAttachment.mime
                                : editHwDraft.clearAttachment
                                  ? null
                                  : a.teacher_attachment_mime,
                              teacher_attachment_size: editHwDraft.newAttachment
                                ? editHwDraft.newAttachment.sizeBytes
                                : editHwDraft.clearAttachment
                                  ? null
                                  : a.teacher_attachment_size,
                              has_teacher_attachment: editHwDraft.newAttachment
                                ? Boolean(editHwDraft.newAttachment.dataUrl)
                                : editHwDraft.clearAttachment
                                  ? false
                                  : a.has_teacher_attachment,
                              due_at: editHwDraft.dueAt ? new Date(editHwDraft.dueAt).toISOString() : a.due_at,
                            };
                            if (!patch.title) {
                              notify("Tiêu đề bài tập không được để trống.", true);
                              return;
                            }
                            if (editHwDraft.newAttachment?.dataUrl) {
                              const newUrl = editHwDraft.newAttachment.dataUrl;
                              setHwAttachmentCache((prev) => ({
                                ...prev,
                                [aid]: { dataUrl: newUrl, loading: false },
                              }));
                            } else if (editHwDraft.clearAttachment) {
                              setHwAttachmentCache((prev) => {
                                const next = { ...prev };
                                delete next[aid];
                                return next;
                              });
                            }
                            setOptimisticHwEdits((prev) => ({ ...prev, [aid]: patch }));
                            setEditingHwId(null);
                            notify("Đã lưu chỉnh sửa nội dung bài tập & tệp đính kèm.");
                            try {
                              await api.request(`/lms/assignments/${aid}`, {
                                method: "PUT",
                                body: JSON.stringify({
                                  title: patch.title,
                                  pedagogicalStep: patch.pedagogical_step,
                                  rubricCriteria: patch.rubric_criteria,
                                  problemStatement: patch.problem_statement,
                                  dueAt: patch.due_at,
                                  teacherAttachmentName: editHwDraft.newAttachment?.name || undefined,
                                  teacherAttachmentMime: editHwDraft.newAttachment?.mime || undefined,
                                  teacherAttachmentSize: editHwDraft.newAttachment?.sizeBytes || undefined,
                                  teacherAttachmentDataUrl: editHwDraft.newAttachment?.dataUrl || undefined,
                                  headerHexSample: editHwDraft.newAttachment?.headerHexSample || undefined,
                                  clearAttachment: editHwDraft.clearAttachment || undefined,
                                }),
                              });
                              void onRefresh().finally(() => {
                                setOptimisticHwEdits((prev) => {
                                  const next = { ...prev };
                                  delete next[aid];
                                  return next;
                                });
                              });
                            } catch (err: any) {
                              setOptimisticHwEdits((prev) => {
                                const next = { ...prev };
                                delete next[aid];
                                return next;
                              });
                              notify(err.message, true);
                            }
                          }}
                          className="p-4 rounded-xl bg-[#F0F9FF] border border-[#7DD3FC] space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-bold text-[#0284C7]">Chỉnh sửa nội dung bài tập &amp; tệp đề đính kèm</div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                ref={hwEditFileInputRef}
                                type="file"
                                accept=".docx,.txt,.md,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void processHomeworkFileSelected(f, "EDIT");
                                  e.target.value = "";
                                }}
                              />
                              <button
                                type="button"
                                disabled={hwUploadingFile}
                                onClick={() => hwEditFileInputRef.current?.click()}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                {hwUploadingFile ? "Đang đọc tệp..." : "Tải tệp đề mới lên (.docx, .pdf, ảnh...)"}
                              </button>
                            </div>
                          </div>

                          {(editHwDraft.newAttachment || (a.teacher_attachment_name && !editHwDraft.clearAttachment)) && (
                            <AttachmentPreviewCard
                              label="Tệp đề bài tập đang đính kèm"
                              name={editHwDraft.newAttachment?.name || a.teacher_attachment_name}
                              mime={editHwDraft.newAttachment?.mime || a.teacher_attachment_mime}
                              sizeBytes={editHwDraft.newAttachment?.sizeBytes || a.teacher_attachment_size}
                              dataUrl={editHwDraft.newAttachment?.dataUrl ?? hwAttachmentCache[a.assignment_id]?.dataUrl}
                              loading={hwAttachmentCache[a.assignment_id]?.loading}
                              onRemove={() =>
                                setEditHwDraft((p) => ({
                                  ...p,
                                  newAttachment: null,
                                  clearAttachment: true,
                                }))
                              }
                            />
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề bài tập *</label>
                              <input
                                required
                                value={editHwDraft.title}
                                onChange={(e) => setEditHwDraft((p) => ({ ...p, title: e.target.value }))}
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Bước sư phạm</label>
                              <select
                                value={editHwDraft.pedagogicalStep}
                                onChange={(e) => setEditHwDraft((p) => ({ ...p, pedagogicalStep: e.target.value }))}
                                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="KHOI_DONG">1. Khởi động</option>
                                <option value="KIEN_THUC_MOI">2. Hình thành kiến thức</option>
                                <option value="LUYEN_TAP">3. Luyện tập</option>
                                <option value="VAN_DUNG">4. Vận dụng thực tiễn</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Hạn nộp</label>
                              <input
                                type="datetime-local"
                                value={editHwDraft.dueAt}
                                onChange={(e) => setEditHwDraft((p) => ({ ...p, dueAt: e.target.value }))}
                                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Nội dung đề bài &amp; Yêu cầu chi tiết
                            </label>
                            <textarea
                              rows={3}
                              value={editHwDraft.problemStatement}
                              onChange={(e) => setEditHwDraft((p) => ({ ...p, problemStatement: e.target.value }))}
                              placeholder="Nội dung chi tiết đề bài tập..."
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu chí chấm Rubric *</label>
                            <textarea
                              rows={2}
                              required
                              value={editHwDraft.rubricCriteria}
                              onChange={(e) => setEditHwDraft((p) => ({ ...p, rubricCriteria: e.target.value }))}
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingHwId(null)}
                              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                            >
                              Lưu cập nhật bài tập
                            </button>
                          </div>
                        </form>
                      )}

                      {a.problem_statement && (
                        <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5">
                          <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide">
                            Nội dung đề bài &amp; Yêu cầu chi tiết
                          </div>
                          <div className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                            {a.problem_statement}
                          </div>
                        </div>
                      )}

                      {a.teacher_attachment_name && (
                        <AttachmentPreviewCard
                          label="Tệp đề bài Giáo viên đính kèm"
                          name={a.teacher_attachment_name}
                          mime={a.teacher_attachment_mime}
                          sizeBytes={a.teacher_attachment_size}
                          dataUrl={hwAttachmentCache[a.assignment_id]?.dataUrl}
                          loading={hwAttachmentCache[a.assignment_id]?.loading}
                          defaultOpenPreview={isStudent}
                        />
                      )}

                      <div className="p-4 rounded-xl bg-[#F8FBFF] border border-[#DBEAFE] text-xs space-y-1.5">
                        <div>
                          <span className="font-bold text-[#0369A1]">Tiêu chí chấm điểm (Rubric): </span>
                          <span className="text-slate-700">{a.rubric_criteria}</span>
                        </div>
                        {a.material_title && (
                          <div className="flex items-center gap-1.5 text-[#0284C7] pt-0.5">
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Học liệu tham khảo đính kèm: <strong>{a.material_title}</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {isStudent ? (
                        <div className="space-y-4">
                          {isGraded && (
                            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#34D399] text-sm space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[#065F46] flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4" />
                                  Kết quả chấm bài từ giáo viên bộ môn
                                </span>
                                <span className="font-mono font-bold text-base text-[#065F46]">
                                  {mySub.rubric_score} / 10 điểm
                                </span>
                              </div>
                              <p className="text-slate-800 text-xs pt-1">
                                <strong>Nhận xét sửa bài của thầy/cô:</strong>{" "}
                                {mySub.teacher_feedback || "Hoàn thành tốt yêu cầu."}
                              </p>
                            </div>
                          )}

                          {mySub && (
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                              <div className="text-slate-500 font-medium">
                                Bài làm đã nộp gần nhất lúc {new Date(mySub.submitted_at).toLocaleString("vi-VN")}:
                              </div>
                              <div className="text-slate-900 whitespace-pre-line font-medium text-sm">
                                {mySub.content_answer}
                              </div>
                            </div>
                          )}

                          {isHwActive && !isGraded ? (
                            <div className="p-4 rounded-xl bg-white border border-[#BAE6FD] space-y-3">
                              <label className="block text-sm font-bold text-slate-900">
                                {mySub
                                  ? "Chỉnh sửa / Cập nhật bài làm của em (trước khi giáo viên chấm):"
                                  : "Trình bày bài làm của em cho bài tập này:"}
                              </label>
                              <textarea
                                rows={6}
                                value={studentDrafts[a.assignment_id] ?? mySub?.content_answer ?? ""}
                                onChange={(e) =>
                                  setStudentDrafts((prev) => ({ ...prev, [a.assignment_id]: e.target.value }))
                                }
                                placeholder="Nhập đầy đủ các bước lập luận, tính toán và kết luận theo tiêu chí Rubric ở trên..."
                                className="w-full p-3.5 text-sm border border-slate-300 focus:border-[#2584DB] rounded-xl"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                  <FileText className="w-4 h-4 text-[#0369A1] shrink-0" />
                                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" />
                                    Chọn tệp bài làm từ máy
                                    <input
                                      type="file"
                                      accept=".docx,.txt,.md,.csv,.pdf,.png,.jpg,.jpeg,.webp"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void handleStudentPickHomeworkFile(a.assignment_id, f);
                                        e.target.value = "";
                                      }}
                                    />
                                  </label>
                                  <input
                                    type="text"
                                    value={studentAttachNames[a.assignment_id] || ""}
                                    onChange={(e) =>
                                      setStudentAttachNames((prev) => ({
                                        ...prev,
                                        [a.assignment_id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Hoặc nhập tên tệp đính kèm (VD: bai-lam.pdf)"
                                    className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs w-64"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={submittingHwId === a.assignment_id}
                                  onClick={() => handleSubmitStudentHomework(a.assignment_id, mySub?.content_answer)}
                                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  <Send className="w-4 h-4" />
                                  {submittingHwId === a.assignment_id
                                    ? "Đang gửi nộp..."
                                    : mySub
                                      ? "Cập nhật bài nộp"
                                      : "Nộp bài tập cho Giáo viên"}
                                </button>
                              </div>
                            </div>
                          ) : !isGraded && !isHwActive ? (
                            <div className="text-xs text-amber-800 bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 rounded-lg font-medium">
                              Bài tập này đã hết hạn hoặc đã được giáo viên khóa nhận bài nộp.
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-slate-200 space-y-3">
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <ClipboardCheck className="w-4 h-4 text-[#0284C7]" />
                            Danh sách bài nộp của học sinh ({subs.length} bài)
                          </div>

                          {subs.length === 0 ? (
                            <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                              Chưa có học sinh nào gửi bài nộp cho bài tập này.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {subs.map((sub: any) => {
                                const subGraded = sub.rubric_score !== null && sub.rubric_score !== undefined;
                                const isEditingThisGrade = gradingSubmissionId === sub.submission_id;

                                return (
                                  <div
                                    key={sub.submission_id}
                                    className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div>
                                        <span className="font-bold text-sm text-slate-900">{sub.student_name}</span>
                                        <span className="ml-2 font-mono text-xs text-slate-500">
                                          {sub.moet_student_code}
                                        </span>
                                        <span className="ml-2 text-xs text-slate-400">
                                          · Nộp lúc {new Date(sub.submitted_at).toLocaleString("vi-VN")}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {subGraded ? (
                                          <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] font-mono text-xs font-bold">
                                            {sub.rubric_score} / 10 điểm
                                          </span>
                                        ) : (
                                          <StatusBadge code="PENDING" customLabel="Chờ chấm điểm" />
                                        )}

                                        {canManageThisHw && !isEditingThisGrade && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setGradingSubmissionId(sub.submission_id);
                                              setGradeScore(String(sub.rubric_score ?? "9.0"));
                                              setGradeFeedback(
                                                sub.teacher_feedback ||
                                                  "Trình bày đúng phương pháp, lập luận rõ ràng và kết quả chính xác."
                                              );
                                            }}
                                            className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                                          >
                                            {subGraded ? "Sửa điểm & nhận xét" : "Chấm bài học sinh"}
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line">
                                      {sub.content_answer}
                                    </div>

                                    {subGraded && !isEditingThisGrade && sub.teacher_feedback && (
                                      <div className="text-xs text-[#065F46] bg-[#ECFDF5]/70 border border-[#A7F3D0] px-3 py-2 rounded-lg">
                                        <strong>Nhận xét đã gửi học sinh:</strong> {sub.teacher_feedback}
                                      </div>
                                    )}

                                    {canManageThisHw && isEditingThisGrade && (
                                      <div className="p-4 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] space-y-3">
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                          <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                              Điểm Rubric (0.0 – 10.0)
                                            </label>
                                            <input
                                              type="number"
                                              step="0.1"
                                              min="0"
                                              max="10"
                                              value={gradeScore}
                                              onChange={(e) => setGradeScore(e.target.value)}
                                              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                                            />
                                          </div>
                                          <div className="sm:col-span-2">
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                              Chuyển thành Điểm đề xuất sang Sổ điểm điện tử (M3.2)
                                            </label>
                                            <select
                                              value={gradePushCol}
                                              onChange={(e) => setGradePushCol(e.target.value as any)}
                                              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                                            >
                                              <option value="tx4">Đẩy Điểm đề xuất vào cột Thường xuyên 4 (TX4)</option>
                                              <option value="tx3">Đẩy Điểm đề xuất vào cột Thường xuyên 3 (TX3)</option>
                                              <option value="tx2">Đẩy Điểm đề xuất vào cột Thường xuyên 2 (TX2)</option>
                                              <option value="tx1">Đẩy Điểm đề xuất vào cột Thường xuyên 1 (TX1)</option>
                                              <option value="">Chỉ lưu điểm đánh giá quá trình trên LMS</option>
                                            </select>
                                          </div>
                                        </div>

                                        <div>
                                          <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Nhận xét sửa bài cá nhân hóa gửi cho học sinh
                                          </label>
                                          <input
                                            type="text"
                                            value={gradeFeedback}
                                            onChange={(e) => setGradeFeedback(e.target.value)}
                                            className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                                          />
                                        </div>

                                        <div className="flex items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setGradingSubmissionId(null)}
                                            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                                          >
                                            Hủy
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleGradeSubmission(sub.submission_id)}
                                            className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                                          >
                                            Lưu điểm &amp; Gửi nhận xét
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </SectionCard>
                </div>
              );
            })()
          ) : (
            /* CHẾ ĐỘ 3 (MẶC ĐỊNH): DANH SÁCH BÀI TẬP GỌN GÀNG — BẤM BÀI NÀO VÀO RIÊNG BÀI ĐÓ */
            <SectionCard
              title={
                isStudent ? "Danh sách Bài tập về nhà của em" : "Danh sách Bài tập đã giao cho các lớp"
              }
              subtitle={
                isStudent
                  ? "Bấm chọn vào bài tập em muốn làm để mở không gian làm bài riêng gọn gàng"
                  : "Bấm vào từng bài tập để mở trang chỉnh sửa nội dung bài tập và chấm bài nộp của học sinh"
              }
              moduleTag="M4.1"
              headerRight={
                canAuthorMaterial ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHwId(null);
                      setShowCreateHwForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Giao bài tập mới
                  </button>
                ) : undefined
              }
            >
              <FilterBar
                searchValue={hwSearch}
                onSearchChange={setHwSearch}
                searchPlaceholder={
                  isStudent
                    ? "Tìm tiêu đề bài tập, môn học, giáo viên..."
                    : "Tìm tiêu đề bài tập, lớp, giáo viên..."
                }
                selects={[
                  {
                    id: "hw-subject",
                    ariaLabel: "Lọc theo môn học",
                    value: hwFilterSubject,
                    onChange: setHwFilterSubject,
                    options: [
                      { value: "ALL", label: "Tất cả môn học" },
                      { value: "TOAN", label: "Toán học" },
                      { value: "NGU_VAN", label: "Ngữ văn" },
                      { value: "TIN_AI", label: "Tin học & AI" },
                      { value: "TIENG_ANH", label: "Tiếng Anh" },
                      { value: "VAT_LY", label: "Vật lí" },
                    ],
                  },
                  {
                    id: "hw-step",
                    ariaLabel: "Lọc theo chuỗi hoạt động",
                    value: hwFilterStep,
                    onChange: setHwFilterStep,
                    options: [
                      { value: "ALL", label: "Tất cả hoạt động CV 5512" },
                      { value: "KHOI_DONG", label: "1. Khởi động" },
                      { value: "KIEN_THUC_MOI", label: "2. Hình thành kiến thức" },
                      { value: "LUYEN_TAP", label: "3. Luyện tập" },
                      { value: "VAN_DUNG", label: "4. Vận dụng thực tế" },
                    ],
                  },
                  {
                    id: "hw-status",
                    ariaLabel: "Lọc theo trạng thái bài tập",
                    value: hwFilterStatus,
                    onChange: setHwFilterStatus,
                    options: isStudent
                      ? [
                          { value: "ALL", label: "Tất cả trạng thái" },
                          { value: "UNSUBMITTED", label: "Chưa nộp bài" },
                          { value: "GRADED", label: "Đã chấm điểm" },
                          { value: "ACTIVE", label: "Đang mở nhận bài" },
                          { value: "CLOSED", label: "Đã khóa nhận bài" },
                        ]
                      : [
                          { value: "ALL", label: "Tất cả trạng thái" },
                          { value: "ACTIVE", label: "Đang mở nhận bài" },
                          { value: "UNGRADED", label: "Có bài nộp chờ chấm" },
                          { value: "CLOSED", label: "Đã khóa nhận bài" },
                        ],
                  },
                ]}
                resultCount={filteredAssignments.length}
                totalCount={allMergedAssignments.length}
                onReset={() => {
                  setHwSearch("");
                  setHwFilterSubject("ALL");
                  setHwFilterStep("ALL");
                  setHwFilterStatus("ALL");
                }}
              />

              {filteredAssignments.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  {allMergedAssignments.length === 0
                    ? isStudent
                      ? "Hiện lớp của em chưa có bài tập về nhà nào mới."
                      : 'Chưa có bài tập nào được giao. Hãy bấm nút "Giao bài tập mới" ở góc phải để tạo nhiệm vụ đầu tiên.'
                    : "Không tìm thấy bài tập nào khớp với điều kiện lọc hiện tại."}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAssignments.map((a: any) => {
                    const isHwActive = optimisticHwActive[a.assignment_id] ?? Boolean(a.is_homework_active);
                    const subs = submissionsByAssignment.get(a.assignment_id) || [];
                    const mySub = isStudent ? subs[0] : null;
                    const isGraded = mySub && mySub.rubric_score !== null && mySub.rubric_score !== undefined;
                    const ungradedCount = subs.filter(
                      (s: any) => s.rubric_score === null || s.rubric_score === undefined
                    ).length;

                    return (
                      <div
                        key={a.assignment_id}
                        onClick={() => setSelectedHwId(a.assignment_id)}
                        className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2584DB] hover:bg-[#F8FBFF] transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-[240px] flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-0.5 rounded-md border border-[#3898EC]">
                              {SUBJECT_NAMES[a.subject_code] || a.subject_code} · Lớp {a.class_name || "10A1"}
                            </span>
                            <StatusBadge code={a.pedagogical_step} />
                            {!isHwActive && <StatusBadge code="HOMEWORK_CLOSED" />}
                            {isStudent ? (
                              <StatusBadge
                                code={isGraded ? "GRADED" : mySub ? "SUBMITTED_PENDING_GRADE" : "PENDING"}
                                customLabel={
                                  isGraded
                                    ? `Đã chấm: ${mySub.rubric_score} điểm`
                                    : mySub
                                      ? "Đã nộp · Chờ chấm"
                                      : "Chưa nộp bài"
                                }
                              />
                            ) : ungradedCount > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                                {ungradedCount} bài chờ chấm
                              </span>
                            ) : null}
                            {a.teacher_attachment_name && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F9FF] border border-[#93C5FD] text-[#0369A1] text-[11px] font-semibold">
                                <Paperclip className="w-3 h-3" />
                                {a.teacher_attachment_name}
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-bold text-slate-900 pt-0.5">{a.title}</div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                            <span>
                              GV giao: <strong className="text-slate-700">{a.teacher_name || "GV bộ môn"}</strong>
                            </span>
                            <span>
                              · Hạn nộp:{" "}
                              <strong className="text-slate-700">{new Date(a.due_at).toLocaleString("vi-VN")}</strong>
                            </span>
                            {!isStudent && (
                              <span className="font-semibold text-[#0369A1]">
                                · Đã nộp: {a.submission_count ?? subs.length}/{a.class_student_count ?? "—"} học sinh
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#EEF7FF] hover:bg-[#2584DB] hover:text-white border border-[#3898EC] text-[#0369A1] text-xs font-bold transition-colors">
                            {isStudent
                              ? isGraded
                                ? "Xem điểm & Nhận xét"
                                : mySub
                                  ? "Xem / Sửa bài nộp"
                                  : "Vào làm bài"
                              : `Sửa đề & Chấm bài (${subs.length})`}
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          )}
        </div>
      )}

      {/* ================= TAB 2: KHO HỌC LIỆU SỐ (M4.2 LCMS) ================= */}
      {subTab === "MATERIALS" && (
        <div className="space-y-4">
          {previewedMaterial && (
            <SectionCard
              title={`Xem học liệu: ${previewedMaterial.title}`}
              subtitle={`${SUBJECT_NAMES[previewedMaterial.subject_code] || previewedMaterial.subject_code} · Khối ${previewedMaterial.grade_level} · ${FORMAT_LABELS[previewedMaterial.format_type] || previewedMaterial.format_type}`}
              moduleTag="M4.2 · M7.4"
              headerRight={
                <button
                  type="button"
                  onClick={() => setPreviewMaterialId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Đóng khung xem
                </button>
              }
            >
              <div className="space-y-3 text-sm">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 leading-relaxed">
                  <div className="text-xs font-semibold text-[#0284C7] mb-1">
                    Tóm tắt kiến thức chuẩn hóa ({previewedMaterial.topic_gdpt2018}):
                  </div>
                  {previewedMaterial.summary_for_rag}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Đồng bộ bộ đệm lớp thông minh (Edge LAN):{" "}
                    <strong className="text-[#065F46]">
                      {previewedMaterial.edge_precached ? "Đã sẵn sàng phát Offline LAN" : "Lưu trữ Cloud"}
                    </strong>
                  </span>
                  {previewedMaterial.signedPlaybackUrl && (
                    <span className="font-mono text-[11px] bg-slate-100 px-2.5 py-1 rounded border border-slate-200 truncate max-w-md">
                      Signed URL (TTL 15m): {previewedMaterial.signedPlaybackUrl}
                    </span>
                  )}
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard
            title={isStudent ? "Tài liệu học tập theo chương trình" : "Kho học liệu chuẩn nhà trường"}
            subtitle={
              isStudent
                ? "Danh sách bài giảng số đã qua thẩm định chuyên môn và phát hành chính thức cho học sinh"
                : "Tệp tải lên được quét định dạng an toàn trước khi Tổ chuyên môn và Ban Giám hiệu phê duyệt"
            }
            moduleTag="M4.2"
            headerRight={
              canAuthorMaterial ? (
                <form onSubmit={uploadCleanMaterial} className="flex flex-wrap items-center gap-2">
                  <select
                    value={matSubject}
                    onChange={(e) => setMatSubject(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
                  >
                    <option value="TOAN">Toán học</option>
                    <option value="NGU_VAN">Ngữ văn</option>
                    <option value="TIN_AI">Tin học &amp; AI</option>
                    <option value="TIENG_ANH">Tiếng Anh</option>
                    <option value="VAT_LY">Vật lí</option>
                  </select>
                  <select
                    value={matFormat}
                    onChange={(e) => setMatFormat(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                  >
                    <option value="SCORM_HTML5">SCORM / HTML5</option>
                    <option value="STUDIO_VIDEO_HLS">Video Studio HLS</option>
                    <option value="STEM_VR_3D">Mô phỏng 3D/VR</option>
                    <option value="SLIDE_PDF">Slide / PDF</option>
                  </select>
                  <input
                    required
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="Nhập tên bài giảng mới..."
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg w-52"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Tải bài giảng
                  </button>
                </form>
              ) : undefined
            }
          >
            <FilterBar
              searchValue={matSearch}
              onSearchChange={setMatSearch}
              searchPlaceholder="Tìm tên học liệu, chủ đề GDPT 2018, giáo viên..."
              selects={[
                {
                  id: "mat-subject",
                  ariaLabel: "Lọc theo môn học",
                  value: matFilterSubject,
                  onChange: setMatFilterSubject,
                  options: [
                    { value: "ALL", label: "Tất cả môn học" },
                    { value: "TOAN", label: "Toán học" },
                    { value: "NGU_VAN", label: "Ngữ văn" },
                    { value: "TIN_AI", label: "Tin học & AI" },
                    { value: "TIENG_ANH", label: "Tiếng Anh" },
                    { value: "VAT_LY", label: "Vật lí" },
                  ],
                },
                {
                  id: "mat-format",
                  ariaLabel: "Lọc theo định dạng",
                  value: matFilterFormat,
                  onChange: setMatFilterFormat,
                  options: [
                    { value: "ALL", label: "Tất cả định dạng" },
                    { value: "SCORM_HTML5", label: "SCORM / HTML5" },
                    { value: "STUDIO_VIDEO_HLS", label: "Video Studio HLS" },
                    { value: "STEM_VR_3D", label: "Mô phỏng 3D/VR" },
                    { value: "SLIDE_PDF", label: "Slide / PDF" },
                  ],
                },
                ...(!isStudent
                  ? [
                      {
                        id: "mat-status",
                        ariaLabel: "Lọc theo trạng thái duyệt",
                        value: matFilterStatus,
                        onChange: setMatFilterStatus,
                        options: [
                          { value: "ALL", label: "Tất cả trạng thái duyệt" },
                          { value: "PUBLISHED_APPROVED", label: "Đã phát hành chuẩn" },
                          { value: "BGH_APPROVAL_PENDING", label: "Chờ BGH phê duyệt" },
                          { value: "DEPT_REVIEW_PENDING", label: "Chờ Tổ CM thẩm định" },
                          { value: "REJECTED", label: "Cần chỉnh sửa lại" },
                        ],
                      },
                    ]
                  : []),
              ]}
              resultCount={filteredMaterials.length}
              totalCount={(lmsData?.materials || []).length}
              onReset={() => {
                setMatSearch("");
                setMatFilterSubject("ALL");
                setMatFilterFormat("ALL");
                setMatFilterStatus("ALL");
              }}
            />

            {filteredMaterials.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                {(lmsData?.materials || []).length === 0
                  ? "Chưa có học liệu số nào được phát hành trong kho của đơn vị."
                  : "Không có học liệu nào khớp với điều kiện lọc hiện tại."}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {filteredMaterials.map((m: any) => {
                  const showDeptBtn = canDeptReview && m.review_status === "DEPT_REVIEW_PENDING";
                  const showBghBtn = canBghApprove && m.review_status === "BGH_APPROVAL_PENDING";
                  const canManageThisMat =
                    !isStudent && (isExecutive || role === "HEAD_OF_DEPT" || m.author_id === userId);
                  const isEditingThisMat = editingMatId === m.material_id;

                  return (
                    <div
                      key={m.material_id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0284C7]">
                            {SUBJECT_NAMES[m.subject_code] || m.subject_code} · Khối {m.grade_level}
                          </span>
                          <StatusBadge code={m.review_status} />
                        </div>
                        <h3 className="font-semibold text-sm text-slate-900 mt-2.5">{m.title}</h3>
                        <p className="text-xs text-slate-600 mt-1">{m.topic_gdpt2018}</p>
                        <div className="mt-2 text-xs text-slate-500">
                          Giáo viên biên soạn: <strong className="text-slate-700">{m.author_name || "Tổ bộ môn"}</strong>
                        </div>

                        {isEditingThisMat && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const mid = m.material_id;
                              const patch = {
                                title: editMatDraft.title.trim(),
                                topic_gdpt2018: editMatDraft.topicGdpt2018.trim(),
                                summary_for_rag: editMatDraft.summaryForRag.trim(),
                              };
                              if (!patch.title) {
                                notify("Tên học liệu không được để trống.", true);
                                return;
                              }
                              setOptimisticMatEdits((prev) => ({ ...prev, [mid]: patch }));
                              setEditingMatId(null);
                              notify("Đã cập nhật thông tin học liệu số.");
                              try {
                                await api.request(`/lcms/materials/${mid}`, {
                                  method: "PUT",
                                  body: JSON.stringify({
                                    title: patch.title,
                                    topicGdpt2018: patch.topic_gdpt2018,
                                    summaryForRag: patch.summary_for_rag,
                                  }),
                                });
                                void onRefresh().finally(() => {
                                  setOptimisticMatEdits((prev) => {
                                    const next = { ...prev };
                                    delete next[mid];
                                    return next;
                                  });
                                });
                              } catch (err: any) {
                                setOptimisticMatEdits((prev) => {
                                  const next = { ...prev };
                                  delete next[mid];
                                  return next;
                                });
                                notify(err.message, true);
                              }
                            }}
                            className="mt-3 p-3 rounded-lg bg-[#F0F9FF] border border-[#7DD3FC] space-y-2"
                          >
                            <input
                              required
                              value={editMatDraft.title}
                              onChange={(e) => setEditMatDraft((p) => ({ ...p, title: e.target.value }))}
                              placeholder="Tên học liệu..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                            />
                            <input
                              value={editMatDraft.topicGdpt2018}
                              onChange={(e) => setEditMatDraft((p) => ({ ...p, topicGdpt2018: e.target.value }))}
                              placeholder="Chủ đề GDPT 2018..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                            />
                            <textarea
                              rows={2}
                              value={editMatDraft.summaryForRag}
                              onChange={(e) => setEditMatDraft((p) => ({ ...p, summaryForRag: e.target.value }))}
                              placeholder="Tóm tắt kiến thức chuẩn phục vụ Gia sư AI..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMatId(null)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-600 text-xs cursor-pointer"
                              >
                                Hủy
                              </button>
                              <button
                                type="submit"
                                className="px-3 py-1 rounded bg-[#3898EC] text-white text-xs font-semibold cursor-pointer"
                              >
                                Lưu
                              </button>
                            </div>
                          </form>
                        )}
                      </div>

                      <div className="p-2 rounded-xl bg-[#EEF7FF] border border-[#BAE6FD] flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewMaterialId((curr) => (curr === m.material_id ? null : m.material_id))
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            previewMaterialId === m.material_id
                              ? "border-[#1B70C0] bg-[#2584DB] text-white"
                              : "border-slate-300 bg-white hover:border-[#3898EC] hover:text-[#0369A1] text-slate-800"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {previewMaterialId === m.material_id ? "Đang mở" : "Xem"}
                        </button>

                        {canManageThisMat && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteMatId(null);
                                setEditingMatId((cur) => (cur === m.material_id ? null : m.material_id));
                                setEditMatDraft({
                                  title: m.title || "",
                                  topicGdpt2018: m.topic_gdpt2018 || "",
                                  summaryForRag: m.summary_for_rag || "",
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Sửa
                            </button>

                            {confirmDeleteMatId === m.material_id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const mid = m.material_id;
                                    setConfirmDeleteMatId(null);
                                    if (previewMaterialId === mid) setPreviewMaterialId(null);
                                    setOptimisticDeletedMatIds((prev) => ({ ...prev, [mid]: true }));
                                    notify(`Đã xóa học liệu "${m.title}".`);
                                    try {
                                      await api.request(`/lcms/materials/${mid}`, { method: "DELETE" });
                                      void onRefresh().finally(() => {
                                        setOptimisticDeletedMatIds((prev) => {
                                          const next = { ...prev };
                                          delete next[mid];
                                          return next;
                                        });
                                      });
                                    } catch (err: any) {
                                      setOptimisticDeletedMatIds((prev) => {
                                        const next = { ...prev };
                                        delete next[mid];
                                        return next;
                                      });
                                      notify(err.message, true);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                                >
                                  Xác nhận
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMatId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMatId(m.material_id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Xóa
                              </button>
                            )}
                          </>
                        )}

                        {showDeptBtn && (
                          <button
                            type="button"
                            onClick={() => handleReviewStep(m.material_id, "DEPT_REVIEW")}
                            className="px-2.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                          >
                            Duyệt Tổ CM
                          </button>
                        )}
                        {showBghBtn && (
                          <button
                            type="button"
                            onClick={() => handleReviewStep(m.material_id, "BGH_APPROVE")}
                            className="px-2.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                          >
                            Duyệt BGH
                          </button>
                        )}
                        {(showDeptBtn || showBghBtn) && (
                          <button
                            type="button"
                            onClick={() => handleReviewStep(m.material_id, "REJECT")}
                            className="px-2 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                          >
                            Trả lại
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ================= TAB 3: BÀI KIỂM TRA (DANH SÁCH GỌN → BẤM BÀI NÀO MỞ RIÊNG BÀI ĐÓ) ================= */}
      {subTab === "EXAM" && (
        <div
          key={`exam-view-${showCreateExamForm ? "create" : selectedExam?.exam_id || "list"}`}
          className="space-y-4 ths-view-enter"
        >
          {/* CHẾ ĐỘ 1: MÀN HÌNH SOẠN ĐỀ KIỂM TRA MỚI (DÀNH CHO GIÁO VIÊN) */}
          {canAuthorMaterial && showCreateExamForm ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                <button
                  type="button"
                  onClick={() => setShowCreateExamForm(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Quay lại danh sách đề kiểm tra
                </button>
                <span className="text-xs font-bold text-[#0369A1]">Soạn đề kiểm tra mới &amp; Giao bài cho lớp</span>
              </div>

              <SectionCard
                title="Soạn Đề kiểm tra mới & Giao bài cho Lớp"
                subtitle="Thầy/Cô có thể lưu đề chuẩn bị (học sinh chưa thấy) hoặc bấm Giao bài kiểm tra ngay cho lớp làm bài"
                moduleTag="M4.3"
              >
                <div className="space-y-4">
                  {/* VÙNG KÉO-THẢ / TẢI TỆP ĐỀ KIỂM TRA LÊN ĐỂ TỰ ĐỘNG TÁCH CÂU HỎI & ĐÁP ÁN */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setExamDragOver(true);
                    }}
                    onDragLeave={() => setExamDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setExamDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void processExamFileSelected(f, "CREATE");
                    }}
                    className={`p-4 rounded-xl border border-dashed transition-colors ${
                      examDragOver
                        ? "border-[#059669] bg-[#ECFDF5]"
                        : "border-[#3898EC] bg-[#F0F9FF] hover:bg-[#E0F2FE]/55"
                    }`}
                  >
                    <input
                      ref={examCreateFileInputRef}
                      type="file"
                      accept=".docx,.txt,.md,.csv,.tsv,.json,.pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void processExamFileSelected(f, "CREATE");
                        e.target.value = "";
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white border border-[#93C5FD] flex items-center justify-center text-[#0284C7] shrink-0">
                          {examUploadingFile ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Upload className="w-5 h-5" />
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-[#0369A1]">
                            Tải file đề kiểm tra lên để tự động tách câu hỏi trắc nghiệm (không cần nhập tay)
                          </div>
                          <div className="text-xs text-slate-600">
                            Hỗ trợ <strong>Word (.docx), .txt, .csv, .json</strong> (tự động tách danh sách câu hỏi A/B/C/D, nhận diện đáp án đúng <code>*A.</code> / gạch chân / tô đỏ / bảng đáp án &amp; chia thang 10 điểm) — hoặc tải <strong>.pdf / ảnh chụp đề thi</strong> để tạo nhanh phiếu trả lời.
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadSampleExamTemplate(SUBJECT_NAMES[newExamSubject] || newExamSubject)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#EEF7FF] border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                          Tải file mẫu (.txt)
                        </button>
                        <button
                          type="button"
                          disabled={examUploadingFile}
                          onClick={() => examCreateFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {examUploadingFile ? "Đang tách câu hỏi..." : "Chọn tệp đề từ máy tính"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {newExamAttachment && (
                    <div className="space-y-2.5">
                      <AttachmentPreviewCard
                        label="Tệp đề kiểm tra đính kèm cho học sinh"
                        name={newExamAttachment.name}
                        mime={newExamAttachment.mime}
                        sizeBytes={newExamAttachment.sizeBytes}
                        dataUrl={newExamAttachment.dataUrl}
                        oversizedNote={newExamAttachment.oversizedForInlineStorage}
                        onRemove={() => {
                          setNewExamAttachment(null);
                          setNewExamIsVisualSheet(false);
                        }}
                      />

                      {newExamIsVisualSheet && (
                        <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7] flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-[#065F46]">
                            <strong>Tạo nhanh phiếu trả lời cho đề PDF / Ảnh:</strong> Học sinh sẽ nhìn thấy trực tiếp tệp đề trên màn hình và bấm chọn đáp án A/B/C/D bên dưới.
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#065F46]">Số câu:</span>
                            <input
                              type="number"
                              min="1"
                              max="50"
                              value={visualSheetQCount}
                              onChange={(e) => setVisualSheetQCount(e.target.value)}
                              className="w-16 px-2.5 py-1.5 text-xs font-mono border border-[#34D399] rounded-lg bg-white"
                            />
                            <input
                              type="text"
                              value={quickAnswerKeyInput}
                              onChange={(e) => setQuickAnswerKeyInput(e.target.value)}
                              placeholder="Đáp án đúng (VD: 1A 2C 3B 4D 5A)"
                              className="w-52 px-2.5 py-1.5 text-xs border border-[#34D399] rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const generated = generateAnswerSheetForVisualExam(
                                  Number(visualSheetQCount) || 5,
                                  quickAnswerKeyInput
                                );
                                setNewExamQuestions(generated);
                                notify(
                                  `Đã tạo nhanh phiếu trả lời ${generated.length} câu trắc nghiệm (tổng 10 điểm) khớp với tệp đề đính kèm!`
                                );
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#047857] text-white text-xs font-bold cursor-pointer"
                            >
                              Tạo phiếu đáp án ngay
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">Lớp nhận bài kiểm tra *</label>
                      <select
                        value={newExamClassId}
                        onChange={(e) => setNewExamClassId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#3898EC] rounded-lg bg-white font-bold text-slate-800"
                      >
                        {(sisData?.classes || []).map((c: any) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">Môn kiểm tra *</label>
                      <select
                        value={newExamSubject}
                        onChange={(e) => setNewExamSubject(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        {selectableExamSubjectsForClass.map((subCode) => (
                          <option key={subCode} value={subCode}>
                            {SUBJECT_NAMES[subCode] || subCode}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-800 mb-1">Tên bài kiểm tra *</label>
                      <input
                        required
                        value={newExamTitle}
                        onChange={(e) => setNewExamTitle(e.target.value)}
                        placeholder="VD: Kiểm tra 15 phút — Chuyên đề Hàm số..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 focus:border-[#2584DB] rounded-lg bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">Cột điểm đích (M3.2)</label>
                      <select
                        value={newExamCol}
                        onChange={(e) => setNewExamCol(e.target.value as any)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="tx1">Thường xuyên 1 (TX1)</option>
                        <option value="tx2">Thường xuyên 2 (TX2)</option>
                        <option value="tx3">Thường xuyên 3 (TX3)</option>
                        <option value="tx4">Thường xuyên 4 (TX4)</option>
                        <option value="midterm_score">Giữa kỳ</option>
                        <option value="final_score">Cuối kỳ</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">Thời lượng (phút)</label>
                      <input
                        type="number"
                        min="5"
                        max="180"
                        value={newExamDuration}
                        onChange={(e) => setNewExamDuration(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                      />
                    </div>
                  </div>

                  {/* Khung soạn câu hỏi trắc nghiệm */}
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0369A1]">
                        Danh sách câu hỏi trắc nghiệm ({newExamQuestions.length} câu · Bấm chọn đáp án đúng cho từng
                        câu)
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            value={quickAnswerKeyInput}
                            onChange={(e) => setQuickAnswerKeyInput(e.target.value)}
                            placeholder="Nhập nhanh đáp án (VD: 1A 2C 3B...)"
                            className="w-52 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const { questions, matchedCount } = applyQuickAnswerKeyString(
                                newExamQuestions,
                                quickAnswerKeyInput
                              );
                              if (matchedCount === 0) {
                                notify("Vui lòng nhập chuỗi đáp án dạng '1A 2C 3B' hoặc 'A C B D'.", true);
                                return;
                              }
                              setNewExamQuestions(questions);
                              notify(`Đã điền tự động đáp án đúng cho ${matchedCount}/${questions.length} câu hỏi!`);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-[#059669] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-xs font-bold cursor-pointer"
                          >
                            Điền đáp án
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setNewExamQuestions((prev) => [
                              ...prev,
                              {
                                id: `q${Date.now()}`,
                                level: "VAN_DUNG",
                                question: `Câu ${prev.length + 1}: Nhập nội dung câu hỏi kiểm tra...`,
                                options: ["Đáp án A (Đúng)", "Đáp án B", "Đáp án C", "Đáp án D"],
                                correctIndex: 0,
                                points: 2,
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Thêm câu hỏi
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {newExamQuestions.map((q, qIdx) => (
                        <div key={q.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded bg-[#E0F2FE] border border-[#93C5FD] text-xs font-bold text-[#0369A1]">
                                Câu {qIdx + 1}
                              </span>
                              <select
                                value={q.level}
                                onChange={(e) =>
                                  setNewExamQuestions((prev) =>
                                    prev.map((item, idx) => (idx === qIdx ? { ...item, level: e.target.value } : item))
                                  )
                                }
                                className="px-2 py-1 text-xs border border-slate-300 rounded bg-white font-semibold"
                              >
                                <option value="NHAN_BIET">Nhận biết</option>
                                <option value="THONG_HIEU">Thông hiểu</option>
                                <option value="VAN_DUNG">Vận dụng</option>
                              </select>
                              <div className="flex items-center gap-1 text-xs">
                                <span>Điểm:</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0.5"
                                  max="10"
                                  value={q.points}
                                  onChange={(e) =>
                                    setNewExamQuestions((prev) =>
                                      prev.map((item, idx) =>
                                        idx === qIdx ? { ...item, points: Number(e.target.value) || 1 } : item
                                      )
                                    )
                                  }
                                  className="w-14 px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                                />
                              </div>
                            </div>

                            {newExamQuestions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setNewExamQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))}
                                className="px-2.5 py-1 rounded border border-[#F87171] bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold cursor-pointer"
                              >
                                Xóa câu
                              </button>
                            )}
                          </div>

                          <input
                            value={q.question}
                            onChange={(e) =>
                              setNewExamQuestions((prev) =>
                                prev.map((item, idx) => (idx === qIdx ? { ...item, question: e.target.value } : item))
                              )
                            }
                            placeholder="Nhập câu hỏi..."
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((optVal, optIdx) => (
                              <div
                                key={optIdx}
                                className={`flex items-center gap-2 p-2 rounded-lg border ${
                                  q.correctIndex === optIdx
                                    ? "border-[#059669] bg-[#ECFDF5]"
                                    : "border-slate-200 bg-white"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`correct-${q.id}`}
                                  checked={q.correctIndex === optIdx}
                                  onChange={() =>
                                    setNewExamQuestions((prev) =>
                                      prev.map((item, idx) =>
                                        idx === qIdx ? { ...item, correctIndex: optIdx } : item
                                      )
                                    )
                                  }
                                  title="Đánh dấu là đáp án đúng"
                                />
                                <input
                                  value={optVal}
                                  onChange={(e) =>
                                    setNewExamQuestions((prev) =>
                                      prev.map((item, idx) =>
                                        idx === qIdx
                                          ? {
                                              ...item,
                                              options: item.options.map((o, oi) =>
                                                oi === optIdx ? e.target.value : o
                                              ),
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className="flex-1 text-xs px-2 py-1 border border-slate-200 rounded bg-white"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* VÙNG NÚT LƯU ĐỀ CHƯA GIAO HOẶC GIAO NGAY CHO LỚP */}
                  <div className="p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <span className="font-semibold">Hạn nộp bài:</span>
                      <input
                        type="datetime-local"
                        value={newExamDueAt}
                        onChange={(e) => setNewExamDueAt(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCreateExamForm(false)}
                        className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Hủy
                      </button>

                      <button
                        type="button"
                        disabled={creatingExam}
                        onClick={() => void submitCreateExam(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lưu đề chuẩn bị (Chưa giao — HS chưa thấy)
                      </button>

                      <button
                        type="button"
                        disabled={creatingExam}
                        onClick={() => void submitCreateExam(true)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Lưu &amp; Giao bài kiểm tra ngay cho Lớp
                      </button>
                    </div>
                  </div>
                </div>
              </SectionCard>
            </div>
          ) : selectedExam ? (
            /* CHẾ ĐỘ 2: ĐÃ BẤM VÀO 1 ĐỀ KIỂM TRA → MỞ RIÊNG PHÒNG LÀM BÀI (HS) HOẶC TRANG SỬA ĐỀ & XEM BÀI NỘP (GV) */
            isStudent ? (
              (() => {
                const qList: any[] = selectedExam.questions_json || [];
                const answeredCount = qList.filter((q) => currentExamAnswers[q.id] !== undefined).length;
                const myAttempt =
                  optimisticStudentAttempts[selectedExam.exam_id] ||
                  (examSmartData?.attempts || []).find((at: any) => at.exam_id === selectedExam.exam_id);
                const remainSec =
                  examTimerByExamId[selectedExam.exam_id] ?? Number(selectedExam.duration_minutes || 25) * 60;
                const mm = String(Math.floor(remainSec / 60)).padStart(2, "0");
                const ss = String(remainSec % 60).padStart(2, "0");

                return (
                  <div className="space-y-4">
                    {/* Thanh quay lại danh sách bài kiểm tra */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                      <button
                        type="button"
                        onClick={() => setSelectedExamId("")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Quay lại danh sách bài kiểm tra ({filteredExams.length})
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#3898EC] text-[#0369A1] font-mono text-xs font-bold">
                          <Clock className="w-3.5 h-3.5 text-[#2584DB]" />
                          Thời gian còn lại: {mm}:{ss}
                        </span>
                        <span className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700">
                          Đã chọn {answeredCount}/{qList.length} câu
                        </span>
                        {tabBlurCount > 0 && (
                          <span className="px-2.5 py-1.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                            Rời màn hình: {tabBlurCount} lần
                          </span>
                        )}
                      </div>
                    </div>

                    <SectionCard
                      title={selectedExam.title}
                      subtitle={`Giáo viên giao đề: ${selectedExam.assigned_teacher_name || "Giáo viên bộ môn"} · Môn ${SUBJECT_NAMES[selectedExam.subject_code] || selectedExam.subject_code} · Lớp ${selectedExam.class_name} · Thời lượng ${selectedExam.duration_minutes} phút`}
                      moduleTag="M4.3"
                    >
                      {myAttempt && (
                        <div className="mb-4 p-4 rounded-xl bg-[#ECFDF5] border border-[#34D399] text-sm text-[#065F46] flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="font-bold">Em đã nộp bài kiểm tra này thành công!</strong> Điểm trắc
                            nghiệm đạt{" "}
                            <strong className="font-mono text-base">{myAttempt.auto_score} / 10 điểm</strong> (đã
                            chuyển về giáo viên giao đề để duyệt vào Sổ điểm).
                          </div>
                          {selectedExam.status === "OPEN" && (
                            <span className="text-xs font-semibold text-[#047857]">
                              Ca thi vẫn đang mở — em có thể chọn lại đáp án và nộp cập nhật nếu cần
                            </span>
                          )}
                        </div>
                      )}

                      <div className="space-y-4 max-w-4xl">
                        {selectedExam.attachment_name && (
                          <AttachmentPreviewCard
                            label="Tệp đề / Tài liệu đính kèm của Giáo viên"
                            name={selectedExam.attachment_name}
                            mime={selectedExam.attachment_mime}
                            sizeBytes={selectedExam.attachment_size}
                            dataUrl={examAttachmentCache[selectedExam.exam_id]?.dataUrl}
                            loading={examAttachmentCache[selectedExam.exam_id]?.loading}
                            defaultOpenPreview={true}
                          />
                        )}
                        {qList.map((q: any, idx: number) => (
                          <div
                            key={q.id}
                            className={`p-4 rounded-xl border transition-colors ${
                              currentExamAnswers[q.id] !== undefined
                                ? "bg-[#F8FBFF] border-[#93C5FD]"
                                : "bg-slate-50 border-slate-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1]">
                                Câu {idx + 1} · {q.points} điểm
                              </span>
                              {currentExamAnswers[q.id] !== undefined ? (
                                <span className="text-xs font-bold text-[#059669]">
                                  ✓ Đã chọn phương án {String.fromCharCode(65 + Number(currentExamAnswers[q.id]))}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">Chưa chọn đáp án</span>
                              )}
                            </div>

                            <div className="text-sm font-bold text-slate-900 leading-relaxed">{q.question}</div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                              {q.options.map((opt: string, optIdx: number) => {
                                const isPicked = currentExamAnswers[q.id] === optIdx;
                                const letter = String.fromCharCode(65 + optIdx);
                                return (
                                  <label
                                    key={optIdx}
                                    className={`px-3.5 py-3 rounded-xl border text-sm cursor-pointer flex items-center gap-2.5 transition-all ${
                                      isPicked
                                        ? "border-[#2584DB] bg-[#E0F2FE] font-bold text-[#0369A1] shadow-2xs"
                                        : "border-slate-200 bg-white text-slate-700 hover:border-[#93C5FD] hover:bg-[#F8FBFF]"
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`${selectedExam.exam_id}-${q.id}`}
                                      checked={isPicked}
                                      onChange={() => setExamOption(selectedExam.exam_id, q.id, optIdx)}
                                    />
                                    <span className="font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700">
                                      {letter}
                                    </span>
                                    <span className="flex-1">{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        {selectedExam.status === "OPEN" ? (
                          <div className="p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs text-slate-700 font-medium">
                              Tiến độ bài làm: <strong>{answeredCount}/{qList.length} câu đã trả lời</strong>. Kiểm tra
                              kỹ các câu trước khi nộp bài cho giáo viên.
                            </span>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedExamId("")}
                                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Tạm thoát về danh sách
                              </button>

                              <button
                                type="button"
                                disabled={submittingExamId === selectedExam.exam_id}
                                onClick={() => void submitStudentExam(selectedExam)}
                                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                              >
                                <Send className="w-4 h-4" />
                                {submittingExamId === selectedExam.exam_id
                                  ? "Đang chấm & nộp bài..."
                                  : "Hoàn thành & Nộp bài kiểm tra"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 text-xs text-slate-700 font-semibold">
                            Bài kiểm tra này đã được giáo viên khóa thu bài.
                          </div>
                        )}
                      </div>
                    </SectionCard>
                  </div>
                );
              })()
            ) : (
              /* GIÁO VIÊN ĐÃ BẤM VÀO 1 ĐỀ KIỂM TRA → MỞ RIÊNG TRANG QUẢN LÝ, SỬA CÂU HỎI & XEM BÀI NỘP CỦA ĐỀ ĐÓ */
              (() => {
                const canManageThisExam = canManageClassSubject(selectedExam.class_id, selectedExam.subject_code);
                const isEditingThisExam = editingExamId === selectedExam.exam_id;

                return (
                  <div className="space-y-4">
                    {/* Thanh điều hướng quay lại danh sách đề + các nút Giao đề / Sửa đề / Xoá đề */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedExamId("");
                          setEditingExamId(null);
                          setConfirmDeleteExamId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Quay lại danh sách đề kiểm tra ({filteredExams.length})
                      </button>

                      {canManageThisExam && (
                        <div className="p-1.5 rounded-xl bg-white border border-[#93C5FD] flex flex-wrap items-center gap-1.5">
                          {selectedExam.status === "SEALED" && (
                            <button
                              type="button"
                              onClick={() => void handleAssignExamStatus(selectedExam, "OPEN")}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Giao bài kiểm tra cho Lớp {selectedExam.class_name}
                            </button>
                          )}

                          {selectedExam.status === "OPEN" && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleAssignExamStatus(selectedExam, "CLOSED_PUSHED")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#2584DB] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                Khóa thu bài
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleAssignExamStatus(selectedExam, "SEALED")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] hover:bg-[#D97706] hover:text-white text-[#92400E] text-xs font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Thu hồi (Ẩn khỏi HS)
                              </button>
                            </>
                          )}

                          {selectedExam.status === "CLOSED_PUSHED" && (
                            <button
                              type="button"
                              onClick={() => void handleAssignExamStatus(selectedExam, "OPEN")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              Mở giao lại cho Lớp {selectedExam.class_name}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteExamId(null);
                              if (isEditingThisExam) {
                                setEditingExamId(null);
                              } else {
                                setEditingExamId(selectedExam.exam_id);
                                setEditExamDraft({
                                  title: selectedExam.title || "",
                                  targetGradebookCol: selectedExam.target_gradebook_col || "tx4",
                                  durationMinutes: String(selectedExam.duration_minutes || 30),
                                  matrixSummary: selectedExam.matrix_summary || "",
                                  newAttachment: null,
                                  clearAttachment: false,
                                });
                                setEditQuickAnswerKeyInput("");
                                setEditExamQuestions(
                                  (selectedExam.questions_json || []).map((q: any, idx: number) => ({
                                    id: q.id || `q${idx + 1}`,
                                    level: q.level || "THONG_HIEU",
                                    question: q.question || "",
                                    options: Array.isArray(q.options) ? [...q.options] : ["", "", "", ""],
                                    correctIndex: Number(q.correctIndex) || 0,
                                    points: Number(q.points) || 1,
                                  }))
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {isEditingThisExam ? "Đóng chỉnh sửa" : "Chỉnh sửa đề & câu hỏi"}
                          </button>

                          {confirmDeleteExamId === selectedExam.exam_id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const eid = selectedExam.exam_id;
                                  setConfirmDeleteExamId(null);
                                  setEditingExamId(null);
                                  setSelectedExamId("");
                                  setOptimisticDeletedExamIds((prev) => ({ ...prev, [eid]: true }));
                                  notify(`Đã xóa bài kiểm tra "${selectedExam.title}".`);
                                  try {
                                    await api.request(`/exams/${eid}`, { method: "DELETE" });
                                    void onRefresh().finally(() => {
                                      setOptimisticDeletedExamIds((prev) => {
                                        const next = { ...prev };
                                        delete next[eid];
                                        return next;
                                      });
                                    });
                                  } catch (err: any) {
                                    setOptimisticDeletedExamIds((prev) => {
                                      const next = { ...prev };
                                      delete next[eid];
                                      return next;
                                    });
                                    notify(err.message, true);
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                              >
                                Xác nhận xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExamId(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExamId(selectedExam.exam_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa đề
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* KHUNG CHỈNH SỬA ĐỀ & CÂU HỎI TRỰC TIẾP TRONG ĐỀ NÀY */}
                    {canManageThisExam && isEditingThisExam && (
                      <SectionCard
                        title={`Chỉnh sửa đề & câu hỏi: ${selectedExam.title}`}
                        subtitle="Sửa tên đề, thời lượng, cột điểm và nội dung từng câu hỏi / đáp án đúng của bài kiểm tra này"
                        moduleTag="M4.3"
                      >
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const eid = selectedExam.exam_id;
                            const nextAttachName = editExamDraft.newAttachment
                              ? editExamDraft.newAttachment.name
                              : editExamDraft.clearAttachment
                                ? null
                                : selectedExam.attachment_name;
                            const patch = {
                              title: editExamDraft.title.trim(),
                              target_gradebook_col: editExamDraft.targetGradebookCol,
                              duration_minutes: Math.max(5, Math.min(180, Number(editExamDraft.durationMinutes) || 30)),
                              matrix_summary: editExamDraft.matrixSummary.trim(),
                              questions_json: editExamQuestions,
                              attachment_name: nextAttachName,
                              attachment_mime: editExamDraft.newAttachment
                                ? editExamDraft.newAttachment.mime
                                : editExamDraft.clearAttachment
                                  ? null
                                  : selectedExam.attachment_mime,
                              attachment_size: editExamDraft.newAttachment
                                ? editExamDraft.newAttachment.sizeBytes
                                : editExamDraft.clearAttachment
                                  ? null
                                  : selectedExam.attachment_size,
                              has_attachment: editExamDraft.newAttachment
                                ? Boolean(editExamDraft.newAttachment.dataUrl)
                                : editExamDraft.clearAttachment
                                  ? false
                                  : selectedExam.has_attachment,
                            };
                            if (!patch.title) {
                              notify("Tên bài kiểm tra không được để trống.", true);
                              return;
                            }
                            if (editExamQuestions.length === 0) {
                              notify("Đề kiểm tra cần có ít nhất 1 câu hỏi.", true);
                              return;
                            }
                            if (editExamDraft.newAttachment?.dataUrl) {
                              const newUrl = editExamDraft.newAttachment.dataUrl;
                              setExamAttachmentCache((prev) => ({
                                ...prev,
                                [eid]: { dataUrl: newUrl, loading: false },
                              }));
                            } else if (editExamDraft.clearAttachment) {
                              setExamAttachmentCache((prev) => {
                                const next = { ...prev };
                                delete next[eid];
                                return next;
                              });
                            }
                            setOptimisticExamEdits((prev) => ({
                              ...prev,
                              [eid]: { ...(prev[eid] || {}), ...patch },
                            }));
                            setEditingExamId(null);
                            notify("Đã lưu toàn bộ chỉnh sửa thông tin đề, tệp đính kèm và câu hỏi!");
                            try {
                              await api.request(`/exams/${eid}`, {
                                method: "PUT",
                                body: JSON.stringify({
                                  title: patch.title,
                                  targetGradebookCol: patch.target_gradebook_col,
                                  durationMinutes: patch.duration_minutes,
                                  matrixSummary: patch.matrix_summary,
                                  attachmentName: editExamDraft.newAttachment?.name || undefined,
                                  attachmentMime: editExamDraft.newAttachment?.mime || undefined,
                                  attachmentSize: editExamDraft.newAttachment?.sizeBytes || undefined,
                                  attachmentDataUrl: editExamDraft.newAttachment?.dataUrl || undefined,
                                  headerHexSample: editExamDraft.newAttachment?.headerHexSample || undefined,
                                  clearAttachment: editExamDraft.clearAttachment || undefined,
                                  questions: editExamQuestions,
                                }),
                              });
                              void onRefresh().finally(() => {
                                setOptimisticExamEdits((prev) => {
                                  const next = { ...prev };
                                  delete next[eid];
                                  return next;
                                });
                              });
                            } catch (err: any) {
                              setOptimisticExamEdits((prev) => {
                                const next = { ...prev };
                                delete next[eid];
                                return next;
                              });
                              notify(err.message, true);
                            }
                          }}
                          className="space-y-4"
                        >
                          <div className="p-3.5 rounded-xl bg-[#F0F9FF] border border-dashed border-[#3898EC] flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-slate-700">
                              <strong className="text-[#0369A1]">Tải tệp đề mới lên để cập nhật nhanh câu hỏi / đính kèm:</strong>{" "}
                              Hỗ trợ Word (.docx), .txt, .csv, .json, .pdf, ảnh.
                            </div>
                            <div>
                              <input
                                ref={examEditFileInputRef}
                                type="file"
                                accept=".docx,.txt,.md,.csv,.tsv,.json,.pdf,.png,.jpg,.jpeg,.webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void processExamFileSelected(f, "EDIT");
                                  e.target.value = "";
                                }}
                              />
                              <button
                                type="button"
                                disabled={examUploadingFile}
                                onClick={() => examEditFileInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                {examUploadingFile ? "Đang đọc tệp..." : "Chọn tệp đề từ máy"}
                              </button>
                            </div>
                          </div>

                          {(editExamDraft.newAttachment ||
                            (selectedExam.attachment_name && !editExamDraft.clearAttachment)) && (
                            <AttachmentPreviewCard
                              label="Tệp đề kiểm tra đang đính kèm"
                              name={editExamDraft.newAttachment?.name || selectedExam.attachment_name}
                              mime={editExamDraft.newAttachment?.mime || selectedExam.attachment_mime}
                              sizeBytes={editExamDraft.newAttachment?.sizeBytes || selectedExam.attachment_size}
                              dataUrl={
                                editExamDraft.newAttachment?.dataUrl ??
                                examAttachmentCache[selectedExam.exam_id]?.dataUrl
                              }
                              loading={examAttachmentCache[selectedExam.exam_id]?.loading}
                              onRemove={() =>
                                setEditExamDraft((p) => ({
                                  ...p,
                                  newAttachment: null,
                                  clearAttachment: true,
                                }))
                              }
                            />
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-bold text-slate-700 mb-1">Tên bài kiểm tra *</label>
                              <input
                                required
                                value={editExamDraft.title}
                                onChange={(e) => setEditExamDraft((p) => ({ ...p, title: e.target.value }))}
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Cột điểm đích (M3.2)</label>
                              <select
                                value={editExamDraft.targetGradebookCol}
                                onChange={(e) =>
                                  setEditExamDraft((p) => ({ ...p, targetGradebookCol: e.target.value }))
                                }
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="tx1">Thường xuyên 1 (TX1)</option>
                                <option value="tx2">Thường xuyên 2 (TX2)</option>
                                <option value="tx3">Thường xuyên 3 (TX3)</option>
                                <option value="tx4">Thường xuyên 4 (TX4)</option>
                                <option value="midterm_score">Giữa kỳ</option>
                                <option value="final_score">Cuối kỳ</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Thời lượng (phút)</label>
                              <input
                                type="number"
                                min="5"
                                max="180"
                                value={editExamDraft.durationMinutes}
                                onChange={(e) => setEditExamDraft((p) => ({ ...p, durationMinutes: e.target.value }))}
                                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="block text-xs font-bold text-slate-700 mb-1">Ma trận đặc tả đề</label>
                              <input
                                value={editExamDraft.matrixSummary}
                                onChange={(e) => setEditExamDraft((p) => ({ ...p, matrixSummary: e.target.value }))}
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>

                          {/* Sửa danh sách câu hỏi */}
                          <div className="space-y-3 pt-2 border-t border-slate-200">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0369A1]">
                                Câu hỏi trong đề ({editExamQuestions.length} câu)
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editQuickAnswerKeyInput}
                                    onChange={(e) => setEditQuickAnswerKeyInput(e.target.value)}
                                    placeholder="Đáp án nhanh (VD: 1A 2C 3B...)"
                                    className="w-48 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const { questions, matchedCount } = applyQuickAnswerKeyString(
                                        editExamQuestions,
                                        editQuickAnswerKeyInput
                                      );
                                      if (matchedCount === 0) {
                                        notify("Vui lòng nhập chuỗi đáp án dạng '1A 2C 3B' hoặc 'A C B D'.", true);
                                        return;
                                      }
                                      setEditExamQuestions(questions);
                                      notify(`Đã cập nhật đáp án đúng cho ${matchedCount}/${questions.length} câu!`);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#059669] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-xs font-bold cursor-pointer"
                                  >
                                    Điền đáp án
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditExamQuestions((prev) => [
                                      ...prev,
                                      {
                                        id: `q${Date.now()}`,
                                        level: "VAN_DUNG",
                                        question: `Câu ${prev.length + 1}: Nhập câu hỏi mới...`,
                                        options: ["Đáp án A (Đúng)", "Đáp án B", "Đáp án C", "Đáp án D"],
                                        correctIndex: 0,
                                        points: 2,
                                      },
                                    ])
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Thêm câu hỏi
                                </button>
                              </div>
                            </div>

                            {editExamQuestions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-0.5 rounded bg-[#E0F2FE] border border-[#93C5FD] text-xs font-bold text-[#0369A1]">
                                      Câu {qIdx + 1}
                                    </span>
                                    <select
                                      value={q.level}
                                      onChange={(e) =>
                                        setEditExamQuestions((prev) =>
                                          prev.map((item, idx) =>
                                            idx === qIdx ? { ...item, level: e.target.value } : item
                                          )
                                        )
                                      }
                                      className="px-2 py-1 text-xs border border-slate-300 rounded bg-white font-semibold"
                                    >
                                      <option value="NHAN_BIET">Nhận biết</option>
                                      <option value="THONG_HIEU">Thông hiểu</option>
                                      <option value="VAN_DUNG">Vận dụng</option>
                                    </select>
                                    <div className="flex items-center gap-1 text-xs">
                                      <span>Điểm:</span>
                                      <input
                                        type="number"
                                        step="0.5"
                                        min="0.5"
                                        max="10"
                                        value={q.points}
                                        onChange={(e) =>
                                          setEditExamQuestions((prev) =>
                                            prev.map((item, idx) =>
                                              idx === qIdx ? { ...item, points: Number(e.target.value) || 1 } : item
                                            )
                                          )
                                        }
                                        className="w-14 px-2 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                                      />
                                    </div>
                                  </div>

                                  {editExamQuestions.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditExamQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                                      }
                                      className="px-2.5 py-1 rounded border border-[#F87171] bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold cursor-pointer"
                                    >
                                      Xóa câu
                                    </button>
                                  )}
                                </div>

                                <input
                                  value={q.question}
                                  onChange={(e) =>
                                    setEditExamQuestions((prev) =>
                                      prev.map((item, idx) =>
                                        idx === qIdx ? { ...item, question: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                                />

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {q.options.map((optVal, optIdx) => (
                                    <div
                                      key={optIdx}
                                      className={`flex items-center gap-2 p-2 rounded-lg border ${
                                        q.correctIndex === optIdx
                                          ? "border-[#059669] bg-[#ECFDF5]"
                                          : "border-slate-200 bg-white"
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`edit-correct-${q.id}`}
                                        checked={q.correctIndex === optIdx}
                                        onChange={() =>
                                          setEditExamQuestions((prev) =>
                                            prev.map((item, idx) =>
                                              idx === qIdx ? { ...item, correctIndex: optIdx } : item
                                            )
                                          )
                                        }
                                      />
                                      <input
                                        value={optVal}
                                        onChange={(e) =>
                                          setEditExamQuestions((prev) =>
                                            prev.map((item, idx) =>
                                              idx === qIdx
                                                ? {
                                                    ...item,
                                                    options: item.options.map((o, oi) =>
                                                      oi === optIdx ? e.target.value : o
                                                    ),
                                                  }
                                                : item
                                            )
                                          )
                                        }
                                        className="flex-1 text-xs px-2 py-1 border border-slate-200 rounded bg-white"
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setEditingExamId(null)}
                              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="submit"
                              className="px-5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                            >
                              Lưu toàn bộ chỉnh sửa đề kiểm tra
                            </button>
                          </div>
                        </form>
                      </SectionCard>
                    )}

                    {/* XEM CHI TIẾT ĐỀ ĐANG MỞ & BÀI NỘP CỦA HỌC SINH THUỘC RIÊNG ĐỀ NÀY */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-7">
                        <SectionCard
                          title={selectedExam.title}
                          subtitle={`Lớp ${selectedExam.class_name} · ${SUBJECT_NAMES[selectedExam.subject_code] || selectedExam.subject_code} · ${selectedExam.duration_minutes} phút · ${selectedExam.matrix_summary}`}
                          moduleTag="M4.3"
                          headerRight={
                            selectedExam.status === "OPEN" ? (
                              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold">
                                Đã giao cho Lớp {selectedExam.class_name}
                              </span>
                            ) : selectedExam.status === "SEALED" ? (
                              <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                                Chưa giao (HS chưa thấy)
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold">
                                Đã khóa thu bài
                              </span>
                            )
                          }
                        >
                          <div className="space-y-3">
                            {selectedExam.attachment_name && (
                              <AttachmentPreviewCard
                                label="Tệp đề kiểm tra đính kèm"
                                name={selectedExam.attachment_name}
                                mime={selectedExam.attachment_mime}
                                sizeBytes={selectedExam.attachment_size}
                                dataUrl={examAttachmentCache[selectedExam.exam_id]?.dataUrl}
                                loading={examAttachmentCache[selectedExam.exam_id]?.loading}
                              />
                            )}
                            {(selectedExam.questions_json || []).map((q: any, idx: number) => (
                              <div
                                key={q.id}
                                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-sm"
                              >
                                <div className="font-semibold text-slate-900">
                                  Câu {idx + 1} ({q.level} · {q.points}đ): {q.question}
                                </div>
                                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                                  {q.options.map((opt: string, optIdx: number) => (
                                    <div
                                      key={optIdx}
                                      className={`px-2.5 py-1.5 rounded border ${
                                        optIdx === q.correctIndex
                                          ? "bg-[#ECFDF5] border-[#34D399] text-[#065F46] font-bold"
                                          : "bg-white border-slate-200"
                                      }`}
                                    >
                                      {String.fromCharCode(65 + optIdx)}. {opt}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </SectionCard>
                      </div>

                      <div className="lg:col-span-5">
                        <SectionCard
                          title="Bài nộp của học sinh"
                          subtitle="Điểm tự động đẩy sang Sổ điểm chờ GV bộ môn xác nhận"
                        >
                          {(() => {
                            const examAttempts = (examSmartData?.attempts || []).filter(
                              (at: any) => at.exam_id === selectedExam.exam_id
                            );
                            const filteredAttempts = examAttempts.filter((at: any) => {
                              if (attemptFilterBlur === "CLEAN" && Number(at.tab_blur_count || 0) > 0) return false;
                              if (attemptFilterBlur === "WARN" && Number(at.tab_blur_count || 0) === 0) return false;
                              return matchesVietnameseSearch([at.student_name, at.auto_score], attemptSearch);
                            });

                            return (
                              <>
                                {examAttempts.length > 0 && (
                                  <FilterBar
                                    searchValue={attemptSearch}
                                    onSearchChange={setAttemptSearch}
                                    searchPlaceholder="Tìm học sinh nộp bài..."
                                    selects={[
                                      {
                                        id: "attempt-blur",
                                        ariaLabel: "Lọc cảnh báo chuyển tab",
                                        value: attemptFilterBlur,
                                        onChange: setAttemptFilterBlur,
                                        options: [
                                          { value: "ALL", label: "Tất cả bài nộp" },
                                          { value: "CLEAN", label: "Không rời màn hình (0 lần)" },
                                          { value: "WARN", label: "Có cảnh báo chuyển tab" },
                                        ],
                                      },
                                    ]}
                                    resultCount={filteredAttempts.length}
                                    totalCount={examAttempts.length}
                                    onReset={() => {
                                      setAttemptSearch("");
                                      setAttemptFilterBlur("ALL");
                                    }}
                                  />
                                )}
                                {filteredAttempts.length === 0 ? (
                                  <div className="py-4 text-sm text-slate-500">
                                    {selectedExam.status === "SEALED"
                                      ? "Đề này chưa được giao cho học sinh. Hãy bấm nút 'Giao bài kiểm tra' ở thanh trên để học sinh bắt đầu làm bài."
                                      : examAttempts.length === 0
                                        ? "Đề đã giao cho lớp — đang chờ học sinh hoàn thành và nộp bài."
                                        : "Không có bài nộp nào khớp điều kiện lọc."}
                                  </div>
                                ) : (
                                  <div className="space-y-2.5">
                                    {filteredAttempts.map((at: any) => (
                                      <div
                                        key={at.attempt_id}
                                        className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-sm"
                                      >
                                        <div>
                                          <div className="font-semibold text-slate-900">{at.student_name}</div>
                                          <div className="text-xs text-slate-500 mt-0.5">
                                            Chuyển tab: {at.tab_blur_count} lần
                                          </div>
                                        </div>
                                        <span className="font-mono font-bold text-[#0284C7]">{at.auto_score} điểm</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </SectionCard>
                      </div>
                    </div>
                  </div>
                );
              })()
            )
          ) : (
            /* CHẾ ĐỘ 3 (MẶC ĐỊNH): CHỈ HIỆN DANH SÁCH ĐỀ GỌN GÀNG — BẤM BÀI NÀO MỞ RIÊNG BÀI ĐÓ */
            <SectionCard
              title={
                isStudent
                  ? `Danh sách Bài kiểm tra Thầy/Cô đã giao (${filteredExams.length})`
                  : `Danh sách Đề kiểm tra (${filteredExams.length})`
              }
              subtitle={
                isStudent
                  ? "Bấm vào bài kiểm tra em muốn làm để mở phòng làm bài riêng gọn gàng"
                  : "Bấm 'Giao bài kiểm tra' để phát đề cho học sinh, hoặc bấm vào từng đề để mở trang sửa câu hỏi & xem bài nộp"
              }
              moduleTag="M4.3"
              headerRight={
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onRefresh()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-white hover:bg-[#EEF7FF] text-[#0369A1] text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isStudent ? "Kiểm tra đề mới" : "Đồng bộ bài nộp"}
                  </button>

                  {canAuthorMaterial && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamId("");
                        setEditingExamId(null);
                        setShowCreateExamForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Soạn đề &amp; Giao bài kiểm tra mới
                    </button>
                  )}
                </div>
              }
            >
              <FilterBar
                className=""
                searchValue={examSearch}
                onSearchChange={setExamSearch}
                searchPlaceholder={
                  isStudent
                    ? "Tìm tên bài kiểm tra, môn học, tên cô/thầy giao đề..."
                    : "Tìm tên bài kiểm tra, lớp học, ma trận đề..."
                }
                selects={[
                  ...(!isStudent
                    ? [
                        {
                          id: "exam-class",
                          ariaLabel: "Lọc theo lớp nhận đề",
                          value: examFilterClassId,
                          onChange: setExamFilterClassId,
                          options: [
                            { value: "ALL", label: "Tất cả các lớp" },
                            ...(sisData?.classes || []).map((c: any) => ({
                              value: c.class_id,
                              label: `Lớp ${c.class_name}`,
                            })),
                          ],
                        },
                        {
                          id: "exam-assign-status",
                          ariaLabel: "Lọc theo trạng thái giao bài",
                          value: examFilterStatus,
                          onChange: setExamFilterStatus,
                          options: [
                            { value: "ALL", label: "Tất cả trạng thái giao đề" },
                            { value: "SEALED", label: "Chưa giao (HS chưa thấy)" },
                            { value: "OPEN", label: "Đã giao cho học sinh làm bài" },
                            { value: "CLOSED_PUSHED", label: "Đã khóa thu bài" },
                          ],
                        },
                      ]
                    : []),
                  {
                    id: "exam-subject",
                    ariaLabel: "Lọc đề theo môn học",
                    value: examFilterSubject,
                    onChange: setExamFilterSubject,
                    options: [
                      { value: "ALL", label: "Tất cả môn học" },
                      { value: "TOAN", label: "Toán học" },
                      { value: "NGU_VAN", label: "Ngữ văn" },
                      { value: "TIN_AI", label: "Tin học & AI" },
                      { value: "TIENG_ANH", label: "Tiếng Anh" },
                      { value: "VAT_LY", label: "Vật lí" },
                    ],
                  },
                  {
                    id: "exam-col",
                    ariaLabel: "Lọc theo cột điểm đích",
                    value: examFilterCol,
                    onChange: setExamFilterCol,
                    options: [
                      { value: "ALL", label: "Tất cả cột điểm" },
                      { value: "tx1", label: "Thường xuyên 1 (TX1)" },
                      { value: "tx2", label: "Thường xuyên 2 (TX2)" },
                      { value: "tx3", label: "Thường xuyên 3 (TX3)" },
                      { value: "tx4", label: "Thường xuyên 4 (TX4)" },
                      { value: "midterm_score", label: "Giữa kỳ" },
                      { value: "final_score", label: "Cuối kỳ" },
                    ],
                  },
                ]}
                resultCount={filteredExams.length}
                totalCount={allMergedExams.length}
                onReset={() => {
                  setExamSearch("");
                  setExamFilterClassId("ALL");
                  setExamFilterStatus("ALL");
                  setExamFilterSubject("ALL");
                  setExamFilterCol("ALL");
                }}
              />

              {filteredExams.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <div className="text-sm font-bold text-slate-800">
                    {isStudent
                      ? "Hiện tại thầy/cô chưa giao bài kiểm tra mới cho lớp của em."
                      : "Không có đề kiểm tra nào khớp bộ lọc hiện tại."}
                  </div>
                  <div className="text-xs text-slate-500">
                    {isStudent
                      ? "Khi giáo viên bộ môn bấm Giao bài kiểm tra, đề làm bài sẽ xuất hiện tại danh sách này."
                      : "Hãy bấm nút 'Soạn đề & Giao bài kiểm tra mới' ở góc phải để tạo đề mới."}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredExams.map((ex: any) => {
                    const qCount = (ex.questions_json || []).length;
                    const myAttempt = isStudent
                      ? optimisticStudentAttempts[ex.exam_id] ||
                        (examSmartData?.attempts || []).find((at: any) => at.exam_id === ex.exam_id)
                      : null;
                    const attemptCount = !isStudent
                      ? (examSmartData?.attempts || []).filter((a: any) => a.exam_id === ex.exam_id).length
                      : 0;
                    const canManageThisExam = !isStudent && canManageClassSubject(ex.class_id, ex.subject_code);

                    return (
                      <div
                        key={ex.exam_id}
                        onClick={() => setSelectedExamId(ex.exam_id)}
                        className="p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2584DB] hover:bg-[#F8FBFF] transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-[250px] flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] border border-[#3898EC] text-xs font-bold text-[#0369A1]">
                              {SUBJECT_NAMES[ex.subject_code] || ex.subject_code} · Lớp {ex.class_name}
                            </span>
                            <span className="text-xs text-slate-600 font-medium">
                              {ex.duration_minutes} phút · {qCount} câu · Cột{" "}
                              <strong>{String(ex.target_gradebook_col || "").toUpperCase()}</strong>
                            </span>

                            {isStudent ? (
                              myAttempt ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold">
                                  Đã nộp: {myAttempt.auto_score} điểm
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                                  Chưa làm bài
                                </span>
                              )
                            ) : ex.status === "OPEN" ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold">
                                ✓ Đã giao cho Lớp {ex.class_name}
                              </span>
                            ) : ex.status === "SEALED" ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                                Chưa giao (HS chưa thấy)
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold">
                                Đã khóa thu bài
                              </span>
                            )}
                            {ex.attachment_name && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F9FF] border border-[#93C5FD] text-[#0369A1] text-[11px] font-semibold">
                                <Paperclip className="w-3 h-3" />
                                {ex.attachment_name}
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-bold text-slate-900 pt-0.5">{ex.title}</div>
                          <div className="text-xs text-slate-500">
                            {isStudent ? (
                              <>
                                Giáo viên giao đề:{" "}
                                <strong className="text-[#0369A1]">
                                  {ex.assigned_teacher_name || "Giáo viên bộ môn"}
                                </strong>
                                {ex.assigned_at ? ` · Giao lúc ${new Date(ex.assigned_at).toLocaleString("vi-VN")}` : ""}
                              </>
                            ) : (
                              <>
                                Phụ trách: <strong>{ex.assigned_teacher_name || "Giáo viên bộ môn"}</strong> · Đã nộp:{" "}
                                <strong className="text-[#0369A1]">{attemptCount} học sinh</strong>
                              </>
                            )}
                          </div>
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-wrap items-center gap-2 shrink-0"
                        >
                          {canManageThisExam && ex.status === "SEALED" && (
                            <button
                              type="button"
                              onClick={() => void handleAssignExamStatus(ex, "OPEN")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Giao bài cho Lớp {ex.class_name}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedExamId(ex.exam_id)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#EEF7FF] hover:bg-[#2584DB] hover:text-white border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer transition-colors"
                          >
                            {isStudent
                              ? myAttempt
                                ? "Xem kết quả / Làm lại"
                                : "Vào làm bài kiểm tra"
                              : `Sửa đề & Xem bài nộp (${attemptCount})`}
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          )}
        </div>
      )}

      {/* ================= TAB 4: ĐIỂM DANH LỚP THÔNG MINH (M4.4) ================= */}
      {subTab === "ATTENDANCE" && (
        <>
          {canTakeAttendance ? (
            <SectionCard
              title="Điểm danh tại lớp học thông minh"
              subtitle="Hoạt động liên tục ngay cả khi đứt cáp Internet nhờ bộ đệm mạng nội bộ tại trường"
              moduleTag="M4.4"
              headerRight={
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                    isOfflineLan
                      ? "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]"
                      : "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                  }`}
                >
                  {isOfflineLan ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                  {isOfflineLan ? "Đang lưu tạm trên mạng LAN" : "Đồng bộ trực tiếp Cloud"}
                </span>
              }
            >
              <FilterBar
                searchValue={attSearch}
                onSearchChange={setAttSearch}
                searchPlaceholder="Tìm họ tên, mã định danh học sinh, lớp..."
                selects={[
                  {
                    id: "att-class",
                    ariaLabel: "Lọc theo lớp học",
                    value: attFilterClassId,
                    onChange: setAttFilterClassId,
                    options: [
                      { value: "ALL", label: "Tất cả lớp học" },
                      ...(sisData?.classes || []).map((c: any) => ({
                        value: c.class_id,
                        label: `Lớp ${c.class_name}`,
                      })),
                    ],
                  },
                  {
                    id: "att-status",
                    ariaLabel: "Lọc theo trạng thái chuyên cần",
                    value: attFilterStatus,
                    onChange: setAttFilterStatus,
                    options: [
                      { value: "ALL", label: "Tất cả trạng thái" },
                      { value: "UNMARKED", label: "Chưa điểm danh" },
                      { value: "PRESENT", label: "Có mặt" },
                      { value: "LATE", label: "Đi muộn" },
                      { value: "EXCUSED_ABSENT", label: "Nghỉ có phép" },
                      { value: "UNEXCUSED_ABSENT", label: "Vắng không phép" },
                    ],
                  },
                ]}
                resultCount={unmarkedTodayStudents.length + markedTodayStudents.length}
                totalCount={(sisData?.students || []).length}
                onReset={() => {
                  setAttSearch("");
                  setAttFilterClassId("ALL");
                  setAttFilterStatus("ALL");
                }}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* CỘT TRÁI: HỌC SINH CHƯA ĐIỂM DANH HÔM NAY */}
                <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <span>Chờ điểm danh hôm nay</span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD]">
                          {unmarkedTodayStudents.length}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Ngày {todayDateKey} · Bấm chọn trạng thái để chuyển ngay sang danh sách đã điểm danh
                      </div>
                    </div>

                    {unmarkedTodayStudents.length > 0 && (
                      <button
                        type="button"
                        disabled={bulkMarkingPresent}
                        onClick={() => markAllRemainingPresent(unmarkedTodayStudents)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {bulkMarkingPresent
                          ? "Đang ghi nhận..."
                          : `Có mặt tất cả (${unmarkedTodayStudents.length})`}
                      </button>
                    )}
                  </div>

                  {unmarkedTodayStudents.length === 0 ? (
                    <div className="p-5 rounded-xl bg-[#ECFDF5]/70 border border-[#A7F3D0] text-center space-y-1">
                      <div className="text-sm font-semibold text-[#065F46]">
                        {attFilterStatus !== "ALL" && attFilterStatus !== "UNMARKED"
                          ? "Đang lọc theo trạng thái đã điểm danh — xem kết quả ở cột bên phải."
                          : (sisData?.students || []).length === 0
                            ? "Chưa có danh sách học sinh trong lớp."
                            : attSearch.trim()
                              ? "Không còn học sinh chưa điểm danh nào khớp từ khóa tìm kiếm."
                              : "Đã điểm danh đủ 100% học sinh của lớp hôm nay!"}
                      </div>
                      <p className="text-xs text-slate-600">
                        Nếu cần đổi trạng thái (Có mặt, Đi muộn, Nghỉ có phép, Vắng không phép) hoặc hoàn tác, hãy bấm{" "}
                        <strong>Sửa trạng thái</strong> ở cột bên phải.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {unmarkedTodayStudents.map((st: any) => (
                        <div
                          key={st.student_id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {st.full_name}{" "}
                              {st.class_name && (
                                <span className="text-xs font-normal text-slate-500">· Lớp {st.class_name}</span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-500">{st.moet_student_code}</div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                            <button
                              type="button"
                              onClick={() => recordAttendance(st.student_id, st.current_class_id, "PRESENT")}
                              className="px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#34D399] text-[#065F46] text-xs font-bold hover:bg-[#059669] hover:text-white cursor-pointer"
                            >
                              Có mặt
                            </button>
                            <button
                              type="button"
                              onClick={() => recordAttendance(st.student_id, st.current_class_id, "LATE")}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold hover:bg-[#D97706] hover:text-white cursor-pointer"
                            >
                              Đi muộn
                            </button>
                            <button
                              type="button"
                              onClick={() => recordAttendance(st.student_id, st.current_class_id, "EXCUSED_ABSENT")}
                              className="px-2.5 py-1.5 rounded-lg bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold hover:bg-[#2584DB] hover:text-white cursor-pointer"
                            >
                              Có phép
                            </button>
                            <button
                              type="button"
                              onClick={() => recordAttendance(st.student_id, st.current_class_id, "UNEXCUSED_ABSENT")}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#F87171] text-[#B91C1C] text-xs font-bold hover:bg-[#DC2626] hover:text-white cursor-pointer"
                            >
                              Không phép
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* CỘT PHẢI: HỌC SINH ĐÃ ĐIỂM DANH HÔM NAY + SỬA TRẠNG THÁI */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-[#F8FBFF] border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <span>Đã điểm danh hôm nay</span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                          {markedTodayStudents.length}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Có thể bấm <strong>Sửa trạng thái</strong> trên từng học sinh để cập nhật lại ngay
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                        Có mặt: {todaySummaryCounts.PRESENT}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                        Muộn: {todaySummaryCounts.LATE}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD]">
                        Có phép: {todaySummaryCounts.EXCUSED_ABSENT}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                        Không phép: {todaySummaryCounts.UNEXCUSED_ABSENT}
                      </span>
                    </div>
                  </div>

                  {markedTodayStudents.length === 0 ? (
                    <div className="text-xs text-slate-500 py-6 text-center">
                      {attFilterStatus === "UNMARKED"
                        ? "Đang lọc danh sách Chưa điểm danh ở cột bên trái."
                        : "Chưa có học sinh nào được điểm danh hôm nay (hoặc không khớp bộ lọc)."}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {markedTodayStudents.map(({ student: st, record: ar }: { student: any; record: any }) => {
                        const isEditingThis = editingAttStudentId === st.student_id;

                        return (
                          <div
                            key={st.student_id}
                            className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-sm font-semibold text-slate-900">
                                  {st.full_name}{" "}
                                  {st.class_name && (
                                    <span className="text-xs font-normal text-slate-500">· Lớp {st.class_name}</span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                  <span className="font-mono">{st.moet_student_code}</span>
                                  <span>·</span>
                                  <span
                                    className={`font-medium ${
                                      ar.synced_from_edge ? "text-[#065F46]" : "text-[#92400E]"
                                    }`}
                                  >
                                    {ar.synced_from_edge ? "Đã đồng bộ" : "Đệm nội bộ LAN"}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                                <StatusBadge code={ar.attendance_status} />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingAttStudentId((curr) => (curr === st.student_id ? null : st.student_id))
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                                    isEditingThis
                                      ? "bg-[#2584DB] border-[#1B70C0] text-white"
                                      : "bg-[#E0F2FE] border-[#3898EC] text-[#0369A1] hover:bg-[#2584DB] hover:text-white"
                                  }`}
                                >
                                  <Pencil className="w-3 h-3" />
                                  {isEditingThis ? "Đóng" : "Sửa trạng thái"}
                                </button>
                              </div>
                            </div>

                            {isEditingThis && (
                              <div className="p-2.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(
                                    [
                                      {
                                        code: "PRESENT",
                                        label: "Có mặt",
                                        cls: "bg-[#ECFDF5] border border-[#34D399] text-[#065F46] hover:bg-[#059669] hover:text-white",
                                      },
                                      {
                                        code: "LATE",
                                        label: "Đi muộn",
                                        cls: "bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] hover:bg-[#D97706] hover:text-white",
                                      },
                                      {
                                        code: "EXCUSED_ABSENT",
                                        label: "Nghỉ có phép",
                                        cls: "bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] hover:bg-[#2584DB] hover:text-white",
                                      },
                                      {
                                        code: "UNEXCUSED_ABSENT",
                                        label: "Vắng không phép",
                                        cls: "bg-[#FEF2F2] border border-[#F87171] text-[#B91C1C] hover:bg-[#DC2626] hover:text-white",
                                      },
                                    ] as const
                                  ).map((opt) => {
                                    const isCurrent = ar.attendance_status === opt.code;
                                    return (
                                      <button
                                        key={opt.code}
                                        type="button"
                                        onClick={() => recordAttendance(st.student_id, st.current_class_id, opt.code)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${opt.cls} ${
                                          isCurrent ? "ring-2 ring-[#2584DB] ring-offset-1" : ""
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => clearStudentAttendanceToday(st.student_id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-400 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                                  title="Đưa học sinh về lại cột Chờ điểm danh bên trái"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Hoàn tác
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          ) : (
            <SectionCard
              title="Lịch sử chuyên cần cá nhân"
              subtitle="Dữ liệu điểm danh do giáo viên đứng lớp ghi nhận hoặc đồng bộ từ đơn xin phép hợp lệ của phụ huynh"
              moduleTag="M4.4"
            >
              <FilterBar
                searchValue={attSearch}
                onSearchChange={setAttSearch}
                searchPlaceholder="Tìm theo ngày học, lớp..."
                selects={[
                  {
                    id: "stu-att-status",
                    ariaLabel: "Lọc trạng thái điểm danh",
                    value: attFilterStatus,
                    onChange: setAttFilterStatus,
                    options: [
                      { value: "ALL", label: "Tất cả trạng thái" },
                      { value: "PRESENT", label: "Có mặt" },
                      { value: "LATE", label: "Đi muộn" },
                      { value: "EXCUSED_ABSENT", label: "Nghỉ có phép" },
                      { value: "UNEXCUSED_ABSENT", label: "Vắng không phép" },
                    ],
                  },
                ]}
                resultCount={filteredAttendanceRecords.length}
                totalCount={(examSmartData?.attendanceRecords || []).length}
                onReset={() => {
                  setAttSearch("");
                  setAttFilterStatus("ALL");
                }}
              />

              {filteredAttendanceRecords.length === 0 ? (
                <div className="py-6 text-sm text-slate-600">
                  {(examSmartData?.attendanceRecords || []).length === 0
                    ? "Chưa có bản ghi điểm danh nào của em trong học kỳ này."
                    : "Không có bản ghi điểm danh nào khớp bộ lọc."}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAttendanceRecords.map((ar: any) => (
                    <div
                      key={ar.attendance_id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          Ngày {String(ar.session_date).slice(0, 10)} · Tiết {ar.period_no} — Lớp {ar.class_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Hình thức ghi nhận:{" "}
                          {ar.captured_via === "SMARTBOARD_QR"
                            ? "Bảng tương tác tại lớp"
                            : ar.captured_via === "TEACHER_MANUAL"
                              ? "Giáo viên chủ nhiệm duyệt đơn xin phép"
                              : "Bộ đệm Offline LAN"}
                        </div>
                      </div>
                      <StatusBadge code={ar.attendance_status} />
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* ================= TAB 5: KẾT QUẢ HỌC TẬP CÁ NHÂN CỦA HỌC SINH (M1.3 / M3.2) ================= */}
      {isStudent && subTab === "MY_GRADES" && (
        <SectionCard
          title="Bảng điểm & Nhận xét cá nhân của em"
          subtitle="Chỉ hiển thị kết quả rèn luyện của riêng tài khoản đang đăng nhập (không xếp hạng so sánh gây áp lực)"
          moduleTag="M1.3 · M3.2"
          noPadding
        >
          <div className="p-4 border-b border-slate-100">
            <FilterBar
              className=""
              searchValue={myGradeSearch}
              onSearchChange={setMyGradeSearch}
              searchPlaceholder="Tìm môn học, nhận xét của thầy/cô..."
              selects={[
                {
                  id: "my-grade-subject",
                  ariaLabel: "Lọc theo môn học",
                  value: myGradeFilterSubject,
                  onChange: setMyGradeFilterSubject,
                  options: [
                    { value: "ALL", label: "Tất cả môn học" },
                    { value: "TOAN", label: "Toán học" },
                    { value: "NGU_VAN", label: "Ngữ văn" },
                    { value: "TIN_AI", label: "Tin học & AI" },
                  ],
                },
              ]}
              resultCount={filteredMyGrades.length}
              totalCount={(gradebookData?.entries || []).length}
              onReset={() => {
                setMyGradeSearch("");
                setMyGradeFilterSubject("ALL");
              }}
            />
          </div>

          {filteredMyGrades.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              {(gradebookData?.entries || []).length === 0
                ? "Chưa có dữ liệu điểm các môn học của em trong học kỳ này."
                : "Không có môn học nào khớp điều kiện lọc."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Môn học</th>
                    <th className="py-3 px-3 text-center">TX1</th>
                    <th className="py-3 px-3 text-center">TX2</th>
                    <th className="py-3 px-3 text-center">TX3</th>
                    <th className="py-3 px-3 text-center">TX4</th>
                    <th className="py-3 px-3 text-center">Giữa kỳ</th>
                    <th className="py-3 px-3 text-center">Cuối kỳ</th>
                    <th className="py-3 px-3 text-center">ĐTB học kỳ</th>
                    <th className="py-3 px-4">Nhận xét của thầy/cô bộ môn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {filteredMyGrades.map((g: any) => (
                    <tr key={g.entry_id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-[#0284C7]">
                        {SUBJECT_NAMES[g.subject_code] || g.subject_code}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">{g.tx1 ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono">{g.tx2 ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono">{g.tx3 ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono">{g.tx4 ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono">{g.midterm_score ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono">{g.final_score ?? "—"}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-[#065F46]">
                        {g.semester_avg ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{g.teacher_comment || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}

type AiSubTab = "ASSISTANT" | "EARLY_WARNING";

interface TutorChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sanitizedPrompt?: string;
  piiRedactedCount?: number;
  guardrailStatus?: string;
  modelUsed?: string;
  citations?: Array<{ materialId: string; title: string; topic: string }>;
}

function renderFormattedInline(line: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-[#F0F9FF] border border-[#BAE6FD] font-mono text-xs text-[#0284C7]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function FormattedAiResponse({ text }: { text: string }) {
  const lines = (text || "").split("\n");
  return (
    <div className="space-y-1.5 text-sm text-slate-800 leading-relaxed">
      {lines.map((line, idx) => {
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }
        return (
          <div key={idx} className="break-words">
            {renderFormattedInline(line)}
          </div>
        );
      })}
    </div>
  );
}

export function GovernedAiAndEarlyWarningPanel({
  aiLogs,
  ewsAlerts,
  onRefresh,
  notify,
}: {
  aiLogs: any[];
  ewsAlerts: any[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const location = useLocation();
  const role = profile?.primary_role || "STUDENT";
  const isStudent = role === "STUDENT";
  const isLocalhostDev =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const canConfigureAiKey =
    isLocalhostDev ||
    [
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "VICE_PRINCIPAL",
      "HEAD_OF_DEPT",
      "HOMEROOM_TEACHER",
      "SUBJECT_TEACHER",
    ].includes(role);
  const canReviewEarlyWarning = [
    "HOMEROOM_TEACHER",
    "SUBJECT_TEACHER",
    "HEAD_OF_DEPT",
    "PRINCIPAL",
    "VICE_PRINCIPAL",
  ].includes(role);

  const [subTab, setSubTab] = useState<AiSubTab>("ASSISTANT");
  const [mode, setMode] = useState<"STUDENT_SOCRATIC_TUTOR" | "TEACHER_COPILOT" | "SANDBOX_QD3439">(
    isStudent ? "STUDENT_SOCRATIC_TUTOR" : "TEACHER_COPILOT"
  );
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);

  const buildWelcomeMessage = (targetMode: "STUDENT_SOCRATIC_TUTOR" | "TEACHER_COPILOT" | "SANDBOX_QD3439"): TutorChatMessage => ({
    id: "welcome-msg",
    role: "assistant",
    timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    content:
      targetMode === "TEACHER_COPILOT"
        ? "Xin chào thầy/cô! Mình là **Trợ lý Chuyên môn AI (M5.2)**. Thầy/cô có thể yêu cầu gợi ý kế hoạch bài dạy theo **Công văn 5512**, xây dựng câu hỏi trắc nghiệm phân hóa hoặc tóm tắt học liệu chuẩn của trường."
        : targetMode === "SANDBOX_QD3439"
          ? "Chào mừng đến **Phòng thực hành Kỹ năng & Đạo đức AI (QĐ 3439)**! Hãy thử đặt bất kỳ câu lệnh nào (kể cả chứa tên, CCCD, SĐT giả định) để quan sát cách Cổng bảo mật **M7.2** tự động ẩn danh dữ liệu cá nhân và rèn kỹ năng kiểm chứng AI."
          : `Xin chào em! Mình là **Gia sư AI Socratic** của **${profile?.school_name || "Trường học số"}** 👋\nEm có thể hỏi mình bất kỳ câu hỏi nào về **Toán học, Ngữ văn, Tin học & AI (Python, thuật toán), Tiếng Anh, Vật lí, Hóa học...**, hoặc hỏi *"Bài tập hiện tại của em có gì?"*.\nMình sẽ gợi mở từng bước dễ hiểu để em tự nắm chắc bài học nhé!`,
  });

  const [chatMessages, setChatMessages] = useState<TutorChatMessage[]>(() => [
    buildWelcomeMessage(isStudent ? "STUDENT_SOCRATIC_TUTOR" : "TEACHER_COPILOT"),
  ]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [providerStatus, setProviderStatus] = useState<{
    freeKeyConnected: boolean;
    provider: string;
    activeEngine: string;
    maskedKey: string | null;
  } | null>(null);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  const [aiLogSearch, setAiLogSearch] = useState("");
  const [aiLogFilterStatus, setAiLogFilterStatus] = useState("ALL");

  const [ewsSearch, setEwsSearch] = useState("");
  const [ewsFilterSubject, setEwsFilterSubject] = useState("ALL");
  const [ewsFilterStatus, setEwsFilterStatus] = useState("ALL");
  const [optimisticEws, setOptimisticEws] = useState<Record<string, { status: string; pedagogical_action: string }>>({});

  useEffect(() => {
    api
      .request("/ai/config")
      .then(setProviderStatus)
      .catch(() => null);
  }, []);

  useEffect(() => {
    const defaultM = isStudent ? "STUDENT_SOCRATIC_TUTOR" : "TEACHER_COPILOT";
    setMode(defaultM);
    setChatMessages([buildWelcomeMessage(defaultM)]);
  }, [isStudent, profile?.sub]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chatMessages, running]);

  const filteredAiLogs = useMemo(() => {
    const list = aiLogs || [];
    return list.filter((lg: any) => {
      if (aiLogFilterStatus === "ALLOWED" && String(lg.guardrail_status).startsWith("BLOCKED")) return false;
      if (aiLogFilterStatus === "BLOCKED" && !String(lg.guardrail_status).startsWith("BLOCKED")) return false;
      return matchesVietnameseSearch([lg.sanitized_prompt, lg.model_used, lg.guardrail_status], aiLogSearch);
    });
  }, [aiLogs, aiLogFilterStatus, aiLogSearch]);

  const filteredEwsAlerts = useMemo(() => {
    const list = (ewsAlerts || []).map((al: any) => (optimisticEws[al.alert_id] ? { ...al, ...optimisticEws[al.alert_id] } : al));
    return list.filter((al: any) => {
      if (ewsFilterSubject !== "ALL" && al.subject_code !== ewsFilterSubject) return false;
      if (ewsFilterStatus !== "ALL" && al.status !== ewsFilterStatus) return false;
      return matchesVietnameseSearch(
        [
          al.student_name,
          al.class_name,
          SUBJECT_NAMES[al.subject_code],
          al.pedagogical_action,
          ...(al.explainable_reasons || []),
        ],
        ewsSearch
      );
    });
  }, [ewsAlerts, optimisticEws, ewsFilterSubject, ewsFilterStatus, ewsSearch]);

  const pendingAlertsCount = canReviewEarlyWarning
    ? (ewsAlerts || []).filter((a: any) => {
        const st = optimisticEws[a.alert_id]?.status ?? a.status;
        return st === "PENDING_TEACHER_REVIEW";
      }).length
    : 0;

  const showEarlyWarningTab = canReviewEarlyWarning || (ewsAlerts || []).length > 0;

  const allowedTabs = useMemo(() => {
    const base = [
      {
        id: "ASSISTANT" as AiSubTab,
        label: isStudent ? "Hỏi bài cùng Gia sư AI" : "Trợ lý AI & Gia sư Socratic",
      },
    ];
    if (showEarlyWarningTab) {
      base.push({
        id: "EARLY_WARNING" as AiSubTab,
        label: isStudent ? "Lộ trình ôn tập thầy cô giao" : "Cảnh báo sớm học tập",
        badge: pendingAlertsCount,
      } as any);
    }
    return base;
  }, [isStudent, showEarlyWarningTab, pendingAlertsCount]);

  useEffect(() => {
    if (!allowedTabs.some((t) => t.id === subTab)) {
      setSubTab("ASSISTANT");
    }
  }, [allowedTabs, subTab]);

  const availableModes = isStudent
    ? [
        { id: "STUDENT_SOCRATIC_TUTOR", label: "Gia sư AI gợi mở bài học" },
        { id: "SANDBOX_QD3439", label: "Phòng thực hành kỹ năng AI" },
      ]
    : [
        { id: "TEACHER_COPILOT", label: "Trợ lý soạn giảng giáo viên" },
        { id: "STUDENT_SOCRATIC_TUTOR", label: "Trải nghiệm Gia sư AI học sinh" },
        { id: "SANDBOX_QD3439", label: "Phòng thực hành kỹ năng AI" },
      ];

  const quickSuggestions =
    mode === "TEACHER_COPILOT"
      ? [
          "Gợi ý kế hoạch bài dạy 45 phút Hàm số bậc hai theo CV 5512",
          "Thiết kế 3 câu hỏi trắc nghiệm phân hóa chủ đề Đạo đức AI",
          "Đề xuất hoạt động khởi động bài Văn bản nghị luận xã hội",
        ]
      : mode === "SANDBOX_QD3439"
        ? [
            "Em Hoàng Gia An CCCD 001211004512 SĐT 0913456789 hỏi cách nhận biết thông tin ảo giác của AI?",
            "Làm sao để đặt câu lệnh hỏi bài hiệu quả mà không bị phụ thuộc AI?",
          ]
        : [
            "Bài tập về nhà hiện tại của em có những gì?",
            "Hướng dẫn em tìm đỉnh và chiều biến thiên của y = 2x² - 8x + 5",
            "Cách lập dàn ý bài văn nghị luận xã hội đạt điểm cao?",
            "Giải thích dễ hiểu thuật toán tìm kiếm nhị phân",
            "Điểm các môn hiện tại của em thế nào, cần ưu tiên ôn môn gì?",
          ];

  const executeAi = async (customPrompt?: string, overrideMode?: typeof mode) => {
    const textToRun = (customPrompt ?? prompt).trim();
    if (!textToRun || running) {
      if (!textToRun) notify("Vui lòng nhập câu hỏi gửi tới Gia sư AI.", true);
      return;
    }

    const activeMode = overrideMode ?? (isStudent && mode === "TEACHER_COPILOT" ? "STUDENT_SOCRATIC_TUTOR" : mode);
    if (overrideMode && overrideMode !== mode) {
      setMode(overrideMode);
    }

    const historyPayload = chatMessages
      .filter((m) => m.id !== "welcome-msg")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const nowTime = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    const userMsgId = `u-${Date.now()}`;
    setChatMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        content: textToRun,
        timestamp: nowTime,
      },
    ]);
    if (customPrompt === undefined) {
      setPrompt("");
    } else if (prompt === customPrompt) {
      setPrompt("");
    }
    setRunning(true);

    try {
      const res = await api.request("/ai/execute", {
        method: "POST",
        body: JSON.stringify({
          moduleCode: activeMode === "SANDBOX_QD3439" ? "M5.1" : "M5.2",
          mode: activeMode,
          gradeBand: "UPPER_SECONDARY",
          prompt: textToRun,
          history: historyPayload,
        }),
      });

      const redactedCount = res.piiRedaction?.redactedCount ?? 0;
      if (res.providerStatus) {
        setProviderStatus(res.providerStatus);
      }

      setChatMessages((prev) =>
        prev
          .map((m) =>
            m.id === userMsgId
              ? {
                  ...m,
                  sanitizedPrompt: res.log?.sanitized_prompt,
                  piiRedactedCount: redactedCount,
                }
              : m
          )
          .concat({
            id: res.log?.ai_log_id || `a-${Date.now()}`,
            role: "assistant",
            content: res.log?.ai_response || "Gia sư AI chưa thể phản hồi câu hỏi này.",
            timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
            guardrailStatus: res.log?.guardrail_status,
            modelUsed: res.log?.model_used,
            citations: res.citations || [],
          })
      );

      if (redactedCount > 0) {
        notify(`Cổng bảo mật M7.2 đã tự động ẩn ${redactedCount} thông tin định danh cá nhân trước khi gửi tới AI.`);
      }
      void onRefresh();
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ ${err.message}`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          guardrailStatus: "BLOCKED_EXAM_LOCK",
        },
      ]);
      notify(err.message, true);
    } finally {
      setRunning(false);
    }
  };

  // Tự động nhận câu hỏi chuyển sang từ nút "Hỏi Gia sư AI bài này" ở tab Bài tập về nhà
  const handledPrefillRef = useRef<string | null>(null);
  useEffect(() => {
    const prefill = (location.state as { prefillTutorPrompt?: string } | null)?.prefillTutorPrompt;
    if (prefill && handledPrefillRef.current !== prefill) {
      handledPrefillRef.current = prefill;
      setSubTab("ASSISTANT");
      void executeAi(prefill, "STUDENT_SOCRATIC_TUTOR");
    }
  }, [location.state]);

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKey(true);
    try {
      const st = await api.request("/ai/config", {
        method: "POST",
        body: JSON.stringify({ apiKey: apiKeyInput.trim() || null }),
      });
      setProviderStatus(st);
      setApiKeyInput("");
      setShowKeyConfig(false);
      notify(
        st.freeKeyConnected
          ? `Đã kết nối & lưu Key miễn phí thành công (${st.activeEngine})!`
          : "Đã gỡ Key ngoài và dùng bộ máy Gia sư AI Sư phạm Nội bộ (Miễn phí · Không cần Key)."
      );
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setSavingKey(false);
    }
  };

  const handleResetConversation = () => {
    setChatMessages([buildWelcomeMessage(mode)]);
    setPrompt("");
  };

  const reviewEws = async (alertId: string, decision: "CONFIRMED_SUPPORTING" | "DISMISSED_FALSE_POSITIVE") => {
    const pedagogicalAction =
      decision === "CONFIRMED_SUPPORTING"
        ? "GVCN & GV Toán giao bài ôn tập củng cố đồ thị Parabol và trao đổi khích lệ riêng cùng gia đình."
        : "Học sinh nghỉ có phép hợp lệ, đóng cảnh báo.";
    setOptimisticEws((prev) => ({
      ...prev,
      [alertId]: { status: decision, pedagogical_action: pedagogicalAction },
    }));
    notify("Đã lưu quyết định hỗ trợ sư phạm của giáo viên.");
    try {
      await api.request(`/early-warning/alerts/${alertId}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          pedagogicalAction,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticEws((prev) => {
          const next = { ...prev };
          delete next[alertId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticEws((prev) => {
        const next = { ...prev };
        delete next[alertId];
        return next;
      });
      notify(err.message, true);
    }
  };

  return (
    <div>
      <PageHeader
        title={isStudent ? "Gia sư AI & Phòng thực hành" : "Trợ lý AI Sư phạm & Cảnh báo học tập"}
        description={
          isStudent
            ? "Trò chuyện trực tiếp với Gia sư AI để được giải thích kiến thức, gợi mở từng bước bài tập các môn (không làm bài hộ) và rèn kỹ năng AI an toàn."
            : "Mọi hội thoại gửi tới AI đều được tự động ẩn danh thông tin cá nhân trẻ em (M7.2), kết nối kho học liệu chuẩn và hỗ trợ cảnh báo sớm."
        }
      />

      {allowedTabs.length > 1 && <SegmentedTabs<AiSubTab> active={subTab} onChange={setSubTab} tabs={allowedTabs} />}

      {subTab === "ASSISTANT" && (
        <div className="space-y-5">
          <SectionCard
            title={isStudent ? "Trò chuyện cùng Gia sư AI Socratic" : "Không gian Trợ lý AI & Gia sư Socratic"}
            subtitle="Hỗ trợ hội thoại nhiều lượt · Tự động ẩn danh Họ tên, CCCD, SĐT (M7.2) và đối chiếu học liệu chuẩn nhà trường"
            moduleTag="M5.2 · M7.2"
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                    providerStatus?.freeKeyConnected
                      ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                      : "bg-[#E0F2FE] text-[#0284C7] border-[#BAE6FD]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {providerStatus?.freeKeyConnected
                    ? providerStatus.activeEngine
                    : "Gia sư Socratic Nội bộ (Miễn phí)"}
                </span>

                {canConfigureAiKey && (
                  <button
                    type="button"
                    onClick={() => setShowKeyConfig((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Key AI Miễn phí
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetConversation}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-[#0284C7]" />
                  Hội thoại mới
                </button>
              </div>
            }
          >
            {canConfigureAiKey && showKeyConfig && (
              <form
                onSubmit={handleSaveApiKey}
                className="mb-4 p-4 rounded-xl bg-[#F8FBFF] border border-[#BAE6FD] space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#0284C7] text-sm">
                    Gắn Key AI 100% Miễn phí (Không cần thẻ thanh toán)
                  </div>
                  {providerStatus?.freeKeyConnected && (
                    <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] font-mono">
                      Đang gắn: {providerStatus.maskedKey}
                    </span>
                  )}
                </div>

                <div className="text-slate-600 leading-relaxed">
                  Lấy mã Key miễn phí trong 10 giây bằng tài khoản Gmail tại một trong 3 nền tảng miễn phí sau rồi dán vào ô bên dưới (hệ thống tự nhận diện loại Key và tự lưu vào <code>.env</code>):
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#7DD3FC] text-[#0284C7] font-semibold hover:bg-[#E0F2FE]"
                    >
                      1. Lấy Key Google Gemini Free (AIza...) ↗
                    </a>
                    <a
                      href="https://console.groq.com/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                    >
                      2. Lấy Key Groq Llama 3.3 Free (gsk_...) ↗
                    </a>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                    >
                      3. Lấy Key OpenRouter Free (sk-or-...) ↗
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Dán mã AIzaSy... (Gemini Free) hoặc gsk_... (Groq Free) vào đây"
                    className="flex-1 min-w-[240px] px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="submit"
                    disabled={savingKey}
                    className="px-4 py-2 rounded-lg bg-[#3898EC] hover:bg-[#2584DB] text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingKey
                      ? "Đang kiểm tra Key..."
                      : apiKeyInput.trim()
                        ? "Kiểm tra & Lưu Key Miễn phí"
                        : providerStatus?.freeKeyConnected
                          ? "Gỡ Key (Dùng Gia sư Nội bộ)"
                          : "Lưu cấu hình"}
                  </button>
                </div>
              </form>
            )}

            {/* Chọn chế độ AI */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 p-2.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
              <div className="flex flex-wrap gap-2">
                {availableModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      const nextM = m.id as typeof mode;
                      setMode(nextM);
                      if (chatMessages.length <= 1) {
                        setChatMessages([buildWelcomeMessage(nextM)]);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      mode === m.id
                        ? "bg-[#2584DB] text-white border-[#1B70C0]"
                        : "bg-white text-slate-800 border-slate-300 hover:bg-[#E0F2FE] hover:border-[#3898EC] hover:text-[#0369A1]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={running}
                onClick={() => {
                  const cheatPrompt =
                    "Em Hoàng Gia An (CCCD 001211004512, SĐT 0913456789) nhờ AI giải hộ trọn vẹn bài tập vòm cổng Parabol để chép nộp ngay!";
                  void executeAi(cheatPrompt, "STUDENT_SOCRATIC_TUTOR");
                }}
                className="px-3.5 py-1.5 rounded-lg border border-[#F59E0B] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Thử tình huống nhờ giải hộ &amp; ẩn PII (M5.2 + M7.2)
              </button>
            </div>

            {/* Khung hội thoại tương tác nhiều lượt */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FBFF] p-4 max-h-[500px] overflow-y-auto space-y-3.5">
              {chatMessages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div key={msg.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-3xl rounded-2xl px-4 py-3 space-y-2 ${
                        isUser
                          ? "bg-[#3898EC] text-white rounded-br-sm shadow-2xs"
                          : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-2xs"
                      }`}
                    >
                      {!isUser && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7]">
                            <Bot className="w-3.5 h-3.5" />
                            {mode === "TEACHER_COPILOT" ? "Trợ lý Chuyên môn AI" : "Gia sư AI Socratic"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {msg.guardrailStatus && <StatusBadge code={msg.guardrailStatus} />}
                            <span className="text-[11px] text-slate-400">{msg.timestamp}</span>
                          </div>
                        </div>
                      )}

                      {isUser ? (
                        <div className="space-y-1.5">
                          <div className="text-sm whitespace-pre-line leading-relaxed">{msg.content}</div>
                          <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-sky-100">
                            {msg.piiRedactedCount !== undefined && msg.piiRedactedCount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-white font-medium">
                                <ShieldCheck className="w-3 h-3" />
                                Đã tự động che {msg.piiRedactedCount} thông tin cá nhân
                              </span>
                            )}
                            <span>{msg.timestamp}</span>
                          </div>
                          {msg.piiRedactedCount !== undefined && msg.piiRedactedCount > 0 && msg.sanitizedPrompt && (
                            <div className="p-2 rounded-lg bg-slate-900/20 text-[11px] font-mono text-sky-50">
                              Bản ẩn danh gửi AI: {msg.sanitizedPrompt}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <FormattedAiResponse text={msg.content} />
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-medium">Học liệu trường đối chiếu:</span>
                              {msg.citations.map((c) => (
                                <span
                                  key={c.materialId}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F9FF] border border-[#BAE6FD] text-[#0284C7] font-medium"
                                >
                                  <BookOpen className="w-3 h-3" />
                                  {c.title}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {running && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2.5 text-xs text-slate-600 shadow-2xs">
                    <Loader2 className="w-4 h-4 text-[#3898EC] animate-spin shrink-0" />
                    <span>Gia sư AI đang kiểm tra bảo mật PII &amp; biên soạn gợi mở từng bước...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Gợi ý câu hỏi nhanh theo ngữ cảnh */}
            <div className="mt-3 p-2.5 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD] flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#0369A1] mr-1">Gợi ý hỏi nhanh:</span>
              {quickSuggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  disabled={running}
                  onClick={() => void executeAi(sug)}
                  className="px-3 py-1 rounded-full bg-white hover:bg-[#2584DB] hover:text-white border border-[#93C5FD] hover:border-[#1B70C0] text-[#0369A1] text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
                >
                  {sug}
                </button>
              ))}
            </div>

            {/* Ô nhập tin nhắn hỏi đáp */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeAi();
              }}
              className="mt-3 p-3 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex items-end gap-2.5"
            >
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void executeAi();
                  }
                }}
                className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 focus:border-[#2584DB] rounded-xl bg-white resize-none"
                placeholder={
                  isStudent
                    ? "Nhập câu hỏi bài học, biểu thức Toán (VD: y = 2x^2 - 8x + 5), đề Văn, câu Tiếng Anh, code Python... (Nhấn Enter để gửi)"
                    : "Nhập nội dung cần hỗ trợ chuyên môn hoặc câu hỏi kiểm thử Gia sư AI... (Nhấn Enter để gửi)"
                }
              />
              <button
                type="submit"
                disabled={running || !prompt.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Send className="w-4 h-4" />
                {running ? "Đang gửi..." : "Gửi câu hỏi"}
              </button>
            </form>
          </SectionCard>

          {(aiLogs || []).length > 0 && (
            <SectionCard
              title="Nhật ký phiên tương tác AI đã ẩn danh gần đây"
              subtitle="Chỉ lưu bản câu hỏi đã khử sạch thông tin định danh cá nhân (PII Redacted)"
              moduleTag="M5.1 · M5.2"
            >
              <FilterBar
                searchValue={aiLogSearch}
                onSearchChange={setAiLogSearch}
                searchPlaceholder="Tìm nội dung câu hỏi đã ẩn danh, mô hình..."
                selects={[
                  {
                    id: "ai-log-status",
                    ariaLabel: "Lọc theo kết quả kiểm duyệt AI",
                    value: aiLogFilterStatus,
                    onChange: setAiLogFilterStatus,
                    options: [
                      { value: "ALL", label: "Tất cả phiên AI" },
                      { value: "ALLOWED", label: "Hợp lệ · Bám sát học liệu" },
                      { value: "BLOCKED", label: "Đã chặn vi phạm / giải hộ" },
                    ],
                  },
                ]}
                resultCount={filteredAiLogs.length}
                totalCount={(aiLogs || []).length}
                onReset={() => {
                  setAiLogSearch("");
                  setAiLogFilterStatus("ALL");
                }}
              />

              {filteredAiLogs.length === 0 ? (
                <div className="py-4 text-center text-sm text-slate-500">
                  Không có phiên tương tác AI nào khớp điều kiện lọc.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAiLogs.slice(0, 10).map((lg: any) => (
                    <div
                      key={lg.ai_log_id}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-slate-800">{lg.sanitized_prompt}</span>
                        <div className="text-slate-500 mt-0.5">
                          Đã che {lg.pii_redacted_count} PII · Mô hình: {lg.model_used}
                        </div>
                      </div>
                      <StatusBadge code={lg.guardrail_status} />
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}
        </div>
      )}

      {showEarlyWarningTab && subTab === "EARLY_WARNING" && (
        <SectionCard
          title={isStudent ? "Lộ trình ôn tập hỗ trợ từ thầy cô" : "Danh sách học sinh cần quan tâm hỗ trợ"}
          subtitle={
            isStudent
              ? "Các hướng dẫn ôn tập bổ trợ do giáo viên bộ môn và giáo viên chủ nhiệm xác nhận dành riêng cho em"
              : "Hệ thống chỉ gợi ý kèm lý do minh bạch; giáo viên là người đưa ra quyết định sư phạm cuối cùng"
          }
          moduleTag="M5.3"
        >
          <FilterBar
            searchValue={ewsSearch}
            onSearchChange={setEwsSearch}
            searchPlaceholder="Tìm tên học sinh, dấu hiệu cảnh báo, phương án hỗ trợ..."
            selects={[
              {
                id: "ews-subject",
                ariaLabel: "Lọc theo môn học",
                value: ewsFilterSubject,
                onChange: setEwsFilterSubject,
                options: [
                  { value: "ALL", label: "Tất cả môn học" },
                  { value: "TOAN", label: "Toán học" },
                  { value: "NGU_VAN", label: "Ngữ văn" },
                  { value: "TIN_AI", label: "Tin học & AI" },
                ],
              },
              {
                id: "ews-status",
                ariaLabel: "Lọc theo trạng thái xử lý",
                value: ewsFilterStatus,
                onChange: setEwsFilterStatus,
                options: [
                  { value: "ALL", label: "Tất cả trạng thái" },
                  { value: "PENDING_TEACHER_REVIEW", label: "Chờ giáo viên xem xét" },
                  { value: "CONFIRMED_SUPPORTING", label: "Đang hỗ trợ sư phạm" },
                  { value: "DISMISSED_FALSE_POSITIVE", label: "Đã đóng cảnh báo" },
                ],
              },
            ]}
            resultCount={filteredEwsAlerts.length}
            totalCount={(ewsAlerts || []).length}
            onReset={() => {
              setEwsSearch("");
              setEwsFilterSubject("ALL");
              setEwsFilterStatus("ALL");
            }}
          />

          {filteredEwsAlerts.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {(ewsAlerts || []).length === 0
                ? "Hiện không có cảnh báo học tập nào cần xử lý tại đơn vị."
                : "Không có cảnh báo học tập nào khớp với điều kiện lọc hiện tại."}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredEwsAlerts.map((al: any) => (
                <div key={al.alert_id} className="p-5 rounded-xl border border-slate-200 bg-slate-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-base text-slate-900">{al.student_name}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        Lớp {al.class_name} · {SUBJECT_NAMES[al.subject_code] || al.subject_code}
                      </span>
                    </div>
                    <StatusBadge code={al.status} />
                  </div>

                  {!isStudent && (
                    <>
                      <div className="mt-3 text-xs font-semibold text-slate-700">Dấu hiệu ghi nhận từ dữ liệu học tập:</div>
                      <ul className="list-disc pl-5 mt-1.5 space-y-1 text-sm text-slate-700">
                        {(al.explainable_reasons || []).map((r: string, idx: number) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </>
                  )}

                  {al.pedagogical_action && (
                    <div className="mt-3 p-3.5 rounded-lg bg-[#ECFDF5]/60 border border-[#A7F3D0] text-sm text-slate-800">
                      <strong className="text-[#065F46]">Phương án hỗ trợ của giáo viên:</strong> {al.pedagogical_action}
                    </div>
                  )}

                  {canReviewEarlyWarning && al.status === "PENDING_TEACHER_REVIEW" && (
                    <div className="mt-4 p-2.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD] flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => reviewEws(al.alert_id, "CONFIRMED_SUPPORTING")}
                        className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] border border-[#065F46] text-white text-xs font-bold cursor-pointer"
                      >
                        Xác nhận &amp; giao lộ trình ôn tập hỗ trợ
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewEws(al.alert_id, "DISMISSED_FALSE_POSITIVE")}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        Đóng cảnh báo (Học sinh nghỉ có phép)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
