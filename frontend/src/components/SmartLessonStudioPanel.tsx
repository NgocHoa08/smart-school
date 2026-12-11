import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Calendar,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Presentation,
  Radio,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { api } from "../api/client";
import {
  downloadDataUrlFile,
  formatFileSize,
  parseTeacherLessonDocument,
  type ParsedTeacherLessonDocument,
  type UploadedFileAttachment,
} from "../utils/examHomeworkFileParser";
import { EmptyState, StatCard } from "./ui/EnterpriseUi";
import { SectionCard } from "./ui/SharedUi";
import { SmartLessonPresenterModal } from "./SmartLessonPresenterModal";

type SmartSlideType = "CONTENT" | "QUIZ_MCQ" | "QUIZ_TRUE_FALSE" | "POLL";

interface SmartSlide {
  slideId: string;
  orderIndex: number;
  type: SmartSlideType;
  title: string;
  subtitle?: string;
  bulletPoints?: string[];
  exampleBox?: string;
  teacherNotes?: string;
  imageDataUrl?: string | null;
  questionPrompt?: string;
  options?: string[];
  correctOptionIndex?: number | null;
  explanation?: string;
  timeLimitSeconds?: number;
  basePoints?: number;
}

const SUBJECT_OPTIONS = [
  { code: "TOAN", label: "Toán học" },
  { code: "NGU_VAN", label: "Ngữ văn" },
  { code: "TIN_AI", label: "Tin học & AI" },
  { code: "TIENG_ANH", label: "Tiếng Anh" },
  { code: "VAT_LY", label: "Vật lí" },
  { code: "HOA_HOC", label: "Hóa học" },
  { code: "SINH_HOC", label: "Sinh học" },
  { code: "LICH_SU", label: "Lịch sử" },
  { code: "DIA_LY", label: "Địa lí" },
];

const SLIDE_BADGE: Record<SmartSlideType, { label: string; cls: string }> = {
  CONTENT: { label: "Slide bài giảng", cls: "bg-[#EDF5FD] text-[#1677D2] border-[#C8E0F8]" },
  QUIZ_MCQ: { label: "Quizizz A/B/C/D", cls: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]" },
  QUIZ_TRUE_FALSE: { label: "Đúng / Sai", cls: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]" },
  POLL: { label: "Bình chọn", cls: "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]" },
};

export function SmartLessonStudioPanel({
  sisData,
  initialPrefill,
  notify,
}: {
  sisData: any;
  initialPrefill?: { classId?: string; subjectCode?: string; slotId?: string; autoPresentDeckId?: string } | null;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const classes: any[] = sisData?.classes || [];
  const timetable: any[] = sisData?.timetable || [];

  const [workspace, setWorkspace] = useState<{
    decks: any[];
    activeSessions: any[];
    recentSessions: any[];
  }>({ decks: [], activeSessions: [], recentSessions: [] });
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  // Khối 1: Form AI Generator
  const [aiClassId, setAiClassId] = useState("");
  const [aiSubjectCode, setAiSubjectCode] = useState("TOAN");
  const [aiSlotId, setAiSlotId] = useState("");
  const [aiTitle, setAiTitle] = useState("");
  const [aiObjectives, setAiObjectives] = useState("");
  const [aiSlideCount, setAiSlideCount] = useState(5);
  const [aiQuizCount, setAiQuizCount] = useState(4);
  const [aiDifficulty, setAiDifficulty] = useState<"BASIC" | "ADVANCED" | "REVIEW">("BASIC");
  const [generatingAi, setGeneratingAi] = useState(false);

  // Tài liệu tự soạn của giáo viên (.docx, .pptx, .pdf, .txt, .md, ảnh)
  const [uploadedDoc, setUploadedDoc] = useState<ParsedTeacherLessonDocument | null>(null);
  const [parsingDoc, setParsingDoc] = useState(false);
  const [editorAttachment, setEditorAttachment] = useState<UploadedFileAttachment | null>(null);
  const [editorSourceExcerpt, setEditorSourceExcerpt] = useState<string | null>(null);

  // Khối 2: Editor 2 cột
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editorTitle, setEditorTitle] = useState("");
  const [editorTopic, setEditorTopic] = useState("");
  const [editorObjectives, setEditorObjectives] = useState("");
  const [editorClassId, setEditorClassId] = useState("");
  const [editorSubjectCode, setEditorSubjectCode] = useState("TOAN");
  const [editorSlotId, setEditorSlotId] = useState("");
  const [editorAiGenerated, setEditorAiGenerated] = useState(false);
  const [editorAiModel, setEditorAiModel] = useState<string | null>(null);
  const [slides, setSlides] = useState<SmartSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [savingDeck, setSavingDeck] = useState(false);
  const [startingLive, setStartingLive] = useState(false);

  // Presenter Modal
  const [presenterSessionId, setPresenterSessionId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await api.request("/lms/smart-lessons");
      setWorkspace({
        decks: res?.decks || [],
        activeSessions: res?.activeSessions || [],
        recentSessions: res?.recentSessions || [],
      });
    } catch (err: any) {
      notify(err?.message || "Không tải được kho bài giảng thông minh.", true);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!aiClassId && classes[0]?.class_id) {
      setAiClassId(classes[0].class_id);
    }
    if (!editorClassId && classes[0]?.class_id) {
      setEditorClassId(classes[0].class_id);
    }
  }, [classes, aiClassId, editorClassId]);

  // Áp dụng prefill khi đi từ Thời khóa biểu ("+ Soạn bài AI" hoặc "Chiếu ngay")
  useEffect(() => {
    if (!initialPrefill) return;
    if (initialPrefill.classId) setAiClassId(initialPrefill.classId);
    if (initialPrefill.subjectCode) setAiSubjectCode(initialPrefill.subjectCode);
    if (initialPrefill.slotId) setAiSlotId(initialPrefill.slotId);
    if (initialPrefill.autoPresentDeckId && workspace.decks.length > 0) {
      const target = workspace.decks.find((d) => d.deck_id === initialPrefill.autoPresentDeckId);
      if (target) {
        if (target.active_session_id) {
          setPresenterSessionId(target.active_session_id);
        } else {
          void handleStartLive(target.deck_id, target.class_id, target.timetable_slot_id);
        }
      }
    }
  }, [initialPrefill, workspace.decks.length]);

  const filteredAiSlots = useMemo(
    () => timetable.filter((t) => (!aiClassId || t.class_id === aiClassId)),
    [timetable, aiClassId]
  );

  const filteredEditorSlots = useMemo(
    () => timetable.filter((t) => (!editorClassId || t.class_id === editorClassId)),
    [timetable, editorClassId]
  );

  const handleTeacherDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setParsingDoc(true);
    try {
      const parsed = await parseTeacherLessonDocument(file);
      setUploadedDoc(parsed);
      setEditorAttachment(parsed.attachment);
      setEditorSourceExcerpt(parsed.extractedText ? parsed.extractedText.slice(0, 3500) : null);
      if (!aiTitle.trim() && parsed.suggestedTitle) {
        setAiTitle(parsed.suggestedTitle);
      }
      const extraMsg = parsed.pptxSlides.length > 0
        ? ` (đã đọc ${parsed.pptxSlides.length} slide PowerPoint)`
        : parsed.extractedText
          ? ` (đã trích xuất ${parsed.extractedText.length.toLocaleString("vi-VN")} ký tự nội dung)`
          : " (đã đính kèm tệp gốc vào bài giảng)";
      notify(`Đã tải lên tài liệu "${file.name}"${extraMsg}.`);
    } catch (err: any) {
      notify(err?.message || "Không thể đọc tệp tài liệu tải lên.", true);
    } finally {
      setParsingDoc(false);
    }
  };

  const handleBuildDirectFromDocument = () => {
    if (!uploadedDoc) return;
    const baseTitle = aiTitle.trim() || uploadedDoc.suggestedTitle || uploadedDoc.attachment.name;
    let builtSlides: SmartSlide[] = [];

    if (uploadedDoc.pptxSlides.length > 0) {
      builtSlides = uploadedDoc.pptxSlides.map((ps, idx) => ({
        slideId: `doc-slide-${Date.now()}-${idx + 1}`,
        orderIndex: idx,
        type: "CONTENT",
        title: ps.title || `Slide ${idx + 1}`,
        subtitle: `Trích từ ${uploadedDoc.attachment.name}`,
        bulletPoints: ps.bullets.length > 0 ? ps.bullets : ["Nội dung trình bày theo giáo án PowerPoint của giáo viên."],
        exampleBox: "",
        teacherNotes: `Trình chiếu trực tiếp từ tài liệu "${uploadedDoc.attachment.name}".`,
        imageDataUrl: null,
      }));
    } else if (uploadedDoc.isImage && uploadedDoc.attachment.dataUrl) {
      builtSlides = [
        {
          slideId: `doc-img-${Date.now()}`,
          orderIndex: 0,
          type: "CONTENT",
          title: baseTitle,
          subtitle: `Tài liệu hình ảnh giáo viên: ${uploadedDoc.attachment.name}`,
          bulletPoints: [
            aiObjectives.trim() || "Quan sát hình ảnh bài giảng trên màn hình TV / Điện thoại và ghi chú các ý trọng tâm.",
          ],
          exampleBox: "",
          teacherNotes: `Ảnh bài giảng đính kèm từ "${uploadedDoc.attachment.name}".`,
          imageDataUrl: uploadedDoc.attachment.dataUrl,
        },
      ];
    } else if (uploadedDoc.extractedText) {
      const lines = uploadedDoc.extractedText
        .split(/\r?\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 6);
      const chunkSize = 4;
      for (let i = 0; i < lines.length && builtSlides.length < 12; i += chunkSize) {
        const chunk = lines.slice(i, i + chunkSize);
        builtSlides.push({
          slideId: `doc-txt-${Date.now()}-${builtSlides.length + 1}`,
          orderIndex: builtSlides.length,
          type: "CONTENT",
          title: builtSlides.length === 0 ? baseTitle : `${builtSlides.length}. ${chunk[0].slice(0, 72)}`,
          subtitle: `Từ tài liệu tự soạn: ${uploadedDoc.attachment.name}`,
          bulletPoints: chunk.map((c) => (c.length > 240 ? `${c.slice(0, 237)}...` : c)),
          exampleBox: "",
          teacherNotes: `Trích từ tài liệu gốc "${uploadedDoc.attachment.name}".`,
          imageDataUrl: null,
        });
      }
    }

    if (builtSlides.length === 0) {
      builtSlides = [
        {
          slideId: `doc-file-${Date.now()}`,
          orderIndex: 0,
          type: "CONTENT",
          title: baseTitle,
          subtitle: `Tài liệu đính kèm của giáo viên: ${uploadedDoc.attachment.name} (${formatFileSize(uploadedDoc.attachment.sizeBytes)})`,
          bulletPoints: [
            aiObjectives.trim() || "Học sinh xem hoặc tải xuống tài liệu bài giảng đính kèm ở thanh trên cùng.",
            "Thầy/cô có thể bổ sung thêm Slide nội dung hoặc bấm '+ Quiz A/B/C/D' để chèn câu hỏi Mini-game tương tác.",
          ],
          exampleBox: `Tệp gốc đính kèm: ${uploadedDoc.attachment.name}`,
          teacherNotes: `Mở trực tiếp tài liệu đính kèm "${uploadedDoc.attachment.name}" trong lúc trình chiếu.`,
          imageDataUrl: null,
        },
      ];
    }

    setEditingDeckId(null);
    setEditorTitle(baseTitle);
    setEditorTopic(baseTitle);
    setEditorObjectives(aiObjectives.trim());
    setEditorClassId(aiClassId || classes[0]?.class_id || "");
    setEditorSubjectCode(aiSubjectCode);
    setEditorSlotId(aiSlotId);
    setEditorAiGenerated(false);
    setEditorAiModel(null);
    setEditorAttachment(uploadedDoc.attachment);
    setEditorSourceExcerpt(uploadedDoc.extractedText ? uploadedDoc.extractedText.slice(0, 3500) : null);
    setSlides(builtSlides);
    setActiveSlideIdx(0);
    notify(`Đã mở ${builtSlides.length} slide từ tài liệu "${uploadedDoc.attachment.name}". Bạn có thể thêm câu hỏi Quizizz rồi Lưu / Chiếu TV!`);
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiTitle.trim()) {
      notify("Vui lòng nhập Tên bài học / Chủ đề để AI biên soạn Slide & Mini-game.", true);
      return;
    }
    setGeneratingAi(true);
    try {
      const res = await api.request("/lms/smart-lessons/ai-generate", {
        method: "POST",
        body: JSON.stringify({
          title: aiTitle.trim(),
          subjectCode: aiSubjectCode,
          classId: aiClassId || classes[0]?.class_id,
          topicGdpt2018: aiTitle.trim(),
          objectives: aiObjectives.trim(),
          slideCount: aiSlideCount,
          quizCount: aiQuizCount,
          difficulty: aiDifficulty,
          sourceDocumentName: uploadedDoc?.attachment.name || undefined,
          sourceDocumentText: uploadedDoc?.extractedText || undefined,
        }),
      });
      setEditingDeckId(null);
      setEditorTitle(res.title || aiTitle.trim());
      setEditorTopic(res.topicGdpt2018 || aiTitle.trim());
      setEditorObjectives(res.objectives || aiObjectives.trim());
      setEditorClassId(aiClassId || classes[0]?.class_id || "");
      setEditorSubjectCode(aiSubjectCode);
      setEditorSlotId(aiSlotId);
      setEditorAiGenerated(true);
      setEditorAiModel(res.aiModelUsed || null);
      setEditorAttachment(uploadedDoc?.attachment || null);
      setEditorSourceExcerpt(uploadedDoc?.extractedText ? uploadedDoc.extractedText.slice(0, 3500) : null);
      setSlides(res.slides || []);
      setActiveSlideIdx(0);
      notify(
        `AI đã soạn xong ${(res.slides || []).length} slide bài giảng & Mini-game${
          uploadedDoc ? ` bám sát tài liệu "${uploadedDoc.attachment.name}"` : ""
        } (${res.aiModelUsed}).`
      );
    } catch (err: any) {
      notify(err?.message || "Không thể gọi AI soạn bài giảng.", true);
    } finally {
      setGeneratingAi(false);
    }
  };

  const openDeckInEditor = (deck: any) => {
    setEditingDeckId(deck.deck_id);
    setEditorTitle(deck.title || "");
    setEditorTopic(deck.topic_gdpt2018 || "");
    setEditorObjectives(deck.objectives || "");
    setEditorClassId(deck.class_id || classes[0]?.class_id || "");
    setEditorSubjectCode(deck.subject_code || "TOAN");
    setEditorSlotId(deck.timetable_slot_id || "");
    setEditorAiGenerated(Boolean(deck.ai_generated));
    setEditorAiModel(deck.ai_model_used || null);
    setEditorAttachment(
      deck.attachment_name
        ? {
            name: deck.attachment_name,
            mime: deck.attachment_mime || "application/octet-stream",
            sizeBytes: Number(deck.attachment_size_bytes || 0),
            dataUrl: deck.attachment_data_url || null,
            headerHexSample: "",
            oversizedForInlineStorage: !deck.attachment_data_url,
          }
        : null
    );
    setEditorSourceExcerpt(deck.source_document_excerpt || null);
    setSlides(Array.isArray(deck.slides_json) ? deck.slides_json : []);
    setActiveSlideIdx(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveDeck = async (): Promise<string | null> => {
    if (!editorTitle.trim() || !editorClassId) {
      notify("Vui lòng nhập Tên bài giảng và chọn Lớp áp dụng.", true);
      return null;
    }
    if (slides.length === 0) {
      notify("Bài giảng cần có ít nhất 1 slide.", true);
      return null;
    }
    setSavingDeck(true);
    try {
      const payload = {
        classId: editorClassId,
        subjectCode: editorSubjectCode,
        timetableSlotId: editorSlotId || null,
        title: editorTitle.trim(),
        topicGdpt2018: editorTopic.trim() || editorTitle.trim(),
        objectives: editorObjectives.trim(),
        aiGenerated: editorAiGenerated,
        aiModelUsed: editorAiModel,
        slides: slides.map((s, idx) => ({ ...s, orderIndex: idx })),
        status: "READY",
        attachmentName: editorAttachment?.name || null,
        attachmentMime: editorAttachment?.mime || null,
        attachmentSizeBytes: editorAttachment?.sizeBytes || null,
        attachmentDataUrl: editorAttachment?.dataUrl || null,
        sourceDocumentExcerpt: editorSourceExcerpt || null,
      };
      const saved = editingDeckId
        ? await api.request(`/lms/smart-lessons/decks/${editingDeckId}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await api.request("/lms/smart-lessons/decks", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      setEditingDeckId(saved.deck_id);
      notify(`Đã lưu bài giảng "${saved.title}" lên Cloud Supabase.`);
      await loadWorkspace();
      return saved.deck_id;
    } catch (err: any) {
      notify(err?.message || "Không thể lưu bài giảng.", true);
      return null;
    } finally {
      setSavingDeck(false);
    }
  };

  const handleStartLive = async (deckId: string, classId?: string, slotId?: string | null) => {
    if (startingLive) return;
    setStartingLive(true);
    try {
      const res = await api.request(`/lms/smart-lessons/decks/${deckId}/start-live`, {
        method: "POST",
        body: JSON.stringify({ classId, timetableSlotId: slotId ?? undefined }),
      });
      const sessId = res?.session?.session_id;
      if (sessId) {
        setPresenterSessionId(sessId);
        notify(`Đã mở phòng chiếu TV/Máy chiếu (Mã ${res.session.join_code}). Học sinh lớp ${res.session.class_name} có thể vào ngay!`);
        await loadWorkspace();
      }
    } catch (err: any) {
      notify(err?.message || "Không thể bắt đầu trình chiếu trực tiếp.", true);
    } finally {
      setStartingLive(false);
    }
  };

  const handleSaveAndPresent = async () => {
    const savedId = await handleSaveDeck();
    if (savedId) {
      await handleStartLive(savedId, editorClassId, editorSlotId || null);
    }
  };

  const handleDeleteDeck = async (deck: any) => {
    try {
      await api.request(`/lms/smart-lessons/decks/${deck.deck_id}`, { method: "DELETE" });
      if (editingDeckId === deck.deck_id) {
        setEditingDeckId(null);
        setSlides([]);
      }
      notify(`Đã xóa bài giảng "${deck.title}".`);
      await loadWorkspace();
    } catch (err: any) {
      notify(err?.message || "Không thể xóa bài giảng.", true);
    }
  };

  const addSlide = (type: SmartSlideType) => {
    const newSlide: SmartSlide =
      type === "CONTENT"
        ? {
            slideId: `slide-${Date.now()}`,
            orderIndex: slides.length,
            type: "CONTENT",
            title: `Nội dung trọng tâm ${slides.length + 1}`,
            subtitle: "Mục tiêu & kiến thức cốt lõi",
            bulletPoints: ["Ý chính thứ nhất", "Ý chính thứ hai", "Ý chính thứ ba"],
            exampleBox: "Ví dụ minh họa ngắn gọn...",
            teacherNotes: "Ghi chú hướng dẫn giảng dạy cho giáo viên...",
            imageDataUrl: null,
          }
        : {
            slideId: `quiz-${Date.now()}`,
            orderIndex: slides.length,
            type,
            title:
              type === "QUIZ_TRUE_FALSE"
                ? `Mini-game Đúng / Sai`
                : type === "POLL"
                  ? `Bình chọn nhanh`
                  : `Mini-game Quizizz`,
            questionPrompt: "Nhập câu hỏi tương tác cho học sinh...",
            options:
              type === "QUIZ_TRUE_FALSE"
                ? ["Đúng", "Sai"]
                : ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
            correctOptionIndex: type === "POLL" ? null : 0,
            explanation: "Giải thích ngắn gọn sau khi khóa đáp án...",
            timeLimitSeconds: 20,
            basePoints: 1000,
            teacherNotes: "Cho học sinh trả lời trên điện thoại/tablet rồi bấm Hiện đáp án.",
          };
    const next = [...slides, newSlide];
    setSlides(next);
    setActiveSlideIdx(next.length - 1);
  };

  const updateActiveSlide = (patch: Partial<SmartSlide>) => {
    setSlides((prev) => prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s)));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setSlides(copy);
    setActiveSlideIdx(target);
  };

  const removeSlide = (idx: number) => {
    const next = slides.filter((_, i) => i !== idx);
    setSlides(next);
    setActiveSlideIdx(Math.max(0, Math.min(activeSlideIdx, next.length - 1)));
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      notify("Vui lòng chọn ảnh minh họa dưới 1.5MB để hiển thị mượt trên TV và điện thoại học sinh.", true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateActiveSlide({ imageDataUrl: String(reader.result || "") });
    };
    reader.readAsDataURL(file);
  };

  const activeSlide = slides[activeSlideIdx] || null;
  const totalQuizSlidesInWorkspace = workspace.decks.reduce((acc, d) => {
    const list = Array.isArray(d.slides_json) ? d.slides_json : [];
    return acc + list.filter((s: any) => s.type !== "CONTENT").length;
  }, 0);

  return (
    <div className="space-y-5 ths-view-enter">
      {/* Thống kê tổng quan Studio */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Presentation}
          tone="primary"
          label="Bộ bài giảng thông minh"
          value={workspace.decks.length}
          description="Slide kiến thức + Giáo trình + Mini-game"
          trendLabel="Gắn tiết TKB"
          trendDirection="up"
        />
        <StatCard
          icon={Radio}
          tone="rose"
          label="Phiên đang phát LIVE"
          value={workspace.activeSessions.length}
          description="Đang trình chiếu trên TV / Máy chiếu"
          trendLabel={workspace.activeSessions.length > 0 ? "Đang trực tiếp" : "Sẵn sàng"}
          trendDirection={workspace.activeSessions.length > 0 ? "up" : "neutral"}
        />
        <StatCard
          icon={Zap}
          tone="emerald"
          label="Câu hỏi Mini-game Quizizz"
          value={totalQuizSlidesInWorkspace}
          description="Trắc nghiệm A/B/C/D · Đúng/Sai · Bình chọn"
          trendLabel="Chấm tốc độ ms"
          trendDirection="up"
        />
        <StatCard
          icon={Trophy}
          tone="amber"
          label="Buổi học đã tổng kết"
          value={workspace.recentSessions.length}
          description="Lưu Podium Top 3 & phân tích câu sai nhiều nhất"
          trendLabel="Đồng bộ M3.2"
          trendDirection="up"
        />
      </div>

      {/* Banner phiên đang LIVE nếu có */}
      {workspace.activeSessions.length > 0 && (
        <div className="p-4 rounded-xl bg-[#16365C] text-white border border-[#16365C] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500 text-white text-xs font-extrabold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              ĐANG TRÌNH CHIẾU LIVE
            </span>
            <div>
              <div className="text-sm font-bold">{workspace.activeSessions[0].deck_title}</div>
              <div className="text-xs text-slate-300">
                Lớp {workspace.activeSessions[0].class_name} · Mã phòng{" "}
                <strong className="font-mono text-[#93C5FD]">{workspace.activeSessions[0].join_code}</strong> ·{" "}
                {workspace.activeSessions[0].participant_count || 0} HS đã tham gia
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPresenterSessionId(workspace.activeSessions[0].session_id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
          >
            <Tv className="w-4 h-4" />
            Mở lại màn hình TV / Máy chiếu
          </button>
        </div>
      )}

      {/* KHỐI 1: AI SLIDE & MINI-GAME GENERATOR */}
      <SectionCard
        title="1. Soạn nhanh Slide Bài giảng + Giáo trình + Mini-game bằng AI"
        subtitle="Chỉ cần nhập tên bài học và mục tiêu — AI tự động biên soạn trọn bộ Slide trình chiếu TV, ghi chú giáo trình và câu hỏi Quizizz"
        moduleTag="M5.2 · AI Studio"
      >
        <form onSubmit={handleGenerateWithAi} className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Lớp học áp dụng *</label>
              <select
                value={aiClassId}
                onChange={(e) => {
                  setAiClassId(e.target.value);
                  setAiSlotId("");
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              >
                {classes.map((c) => (
                  <option key={c.class_id} value={c.class_id}>
                    Lớp {c.class_name} (Khối {c.grade_level})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Môn học *</label>
              <select
                value={aiSubjectCode}
                onChange={(e) => setAiSubjectCode(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Gắn vào Tiết học trên Thời khóa biểu</label>
              <select
                value={aiSlotId}
                onChange={(e) => setAiSlotId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              >
                <option value="">— Chưa gắn tiết cụ thể (linh hoạt) —</option>
                {filteredAiSlots.map((slot) => (
                  <option key={slot.slot_id} value={slot.slot_id}>
                    Thứ {slot.day_of_week} · Tiết {slot.period_no} · {slot.subject_code} (Lớp {slot.class_name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Tên bài học / Chủ đề GDPT 2018 *</label>
              <input
                type="text"
                value={aiTitle}
                onChange={(e) => setAiTitle(e.target.value)}
                placeholder="VD: Hàm số bậc hai và ứng dụng thực tiễn"
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#16365C] mb-1">Mục tiêu / Yêu cầu cần đạt (tùy chọn)</label>
              <input
                type="text"
                value={aiObjectives}
                onChange={(e) => setAiObjectives(e.target.value)}
                placeholder="VD: Nhận biết đồ thị Parabol, tìm đỉnh & giải bài toán tối ưu..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              />
            </div>
          </div>

          {/* Khung Tải lên Tài liệu tự soạn của Giáo viên (Word / PowerPoint / PDF / TXT / Ảnh) */}
          <div className="p-3.5 rounded-xl border border-dashed border-[#C8E0F8] bg-[#F8FAFD] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Paperclip className="w-4 h-4 text-[#1677D2] shrink-0" />
                <div>
                  <span className="font-bold text-[#16365C]">Tải lên tài liệu tự soạn của giáo viên</span>
                  <span className="text-slate-500 ml-1.5">
                    (Hỗ trợ Word <code className="font-mono">.docx</code>, PowerPoint <code className="font-mono">.pptx</code>,{" "}
                    <code className="font-mono">.pdf</code>, <code className="font-mono">.txt/.md</code>, Ảnh — tối đa 2.8MB)
                  </span>
                </div>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#1677D2] bg-white hover:bg-[#EDF5FD] text-[#1677D2] text-xs font-bold cursor-pointer">
                {parsingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {parsingDoc ? "Đang đọc tệp..." : uploadedDoc ? "Đổi tài liệu khác" : "Chọn tệp tài liệu"}
                <input
                  type="file"
                  accept=".docx,.pptx,.pdf,.txt,.md,.png,.jpg,.jpeg,.webp"
                  onChange={handleTeacherDocumentUpload}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedDoc && (
              <div className="p-2.5 rounded-[10px] bg-white border border-[#E5EAF1] flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#1677D2] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[#16365C] truncate">{uploadedDoc.attachment.name}</div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{formatFileSize(uploadedDoc.attachment.sizeBytes)}</span>
                      {uploadedDoc.pptxSlides.length > 0 && (
                        <span className="text-[#059669] font-semibold">
                          · Đã trích xuất {uploadedDoc.pptxSlides.length} slide PowerPoint
                        </span>
                      )}
                      {uploadedDoc.pptxSlides.length === 0 && uploadedDoc.extractedText && (
                        <span className="text-[#059669] font-semibold">
                          · Đã trích xuất {uploadedDoc.extractedText.length.toLocaleString("vi-VN")} ký tự cho AI đọc
                        </span>
                      )}
                      {uploadedDoc.attachment.oversizedForInlineStorage && (
                        <span className="text-amber-700 font-semibold">
                          · Tệp &gt; 2.8MB: chỉ trích xuất nội dung chữ, không lưu nhúng file gốc
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleBuildDirectFromDocument}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-[11px] font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Mở Slide từ tài liệu (Không cần AI)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedDoc(null);
                      setEditorAttachment(null);
                      setEditorSourceExcerpt(null);
                    }}
                    className="p-1.5 rounded-lg border border-[#E5EAF1] hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer !shadow-none"
                    title="Gỡ tài liệu"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Số slide kiến thức</label>
                <select
                  value={aiSlideCount}
                  onChange={(e) => setAiSlideCount(Number(e.target.value))}
                  className="px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  {[3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} slide
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Số câu Mini-game Quizizz</label>
                <select
                  value={aiQuizCount}
                  onChange={(e) => setAiQuizCount(Number(e.target.value))}
                  className="px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} câu hỏi
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mức độ</label>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as any)}
                  className="px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  <option value="BASIC">Cơ bản (GDPT 2018)</option>
                  <option value="ADVANCED">Nâng cao / Phân hóa</option>
                  <option value="REVIEW">Ôn tập tổng hợp</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={generatingAi}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {generatingAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {generatingAi ? "AI đang biên soạn Slide & Quiz..." : "Tạo Slide & Mini-game bằng AI"}
            </button>
          </div>
        </form>
      </SectionCard>

      {/* KHỐI 2: TRÌNH BIÊN TẬP BÀI GIẢNG 2 CỘT */}
      {slides.length > 0 && (
        <SectionCard
          title={`2. Trình biên tập Slide & Mini-game (${slides.length} slide)`}
          subtitle={
            editorAiGenerated
              ? `Được soạn bởi ${editorAiModel || "AI Studio"} · Chỉnh sửa tự do trước khi lưu hoặc trình chiếu lên TV/Máy chiếu`
              : "Chỉnh sửa nội dung bài giảng, ghi chú giáo trình và câu hỏi tương tác"
          }
          moduleTag="M4.5 · Editor"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingDeck}
                onClick={() => void handleSaveDeck()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#16365C] text-xs font-bold cursor-pointer"
              >
                {savingDeck ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Lưu bài giảng
              </button>
              <button
                type="button"
                disabled={savingDeck || startingLive}
                onClick={() => void handleSaveAndPresent()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
              >
                {startingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Tv className="w-3.5 h-3.5" />}
                Chiếu lên TV / Máy chiếu
              </button>
            </div>
          }
        >
          {/* Tài liệu đính kèm trong Trình biên tập */}
          {editorAttachment && (
            <div className="mb-4 p-3 rounded-[10px] bg-[#EDF5FD]/70 border border-[#C8E0F8] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#16365C] min-w-0">
                <Paperclip className="w-4 h-4 text-[#1677D2] shrink-0" />
                <span className="font-bold truncate">Tài liệu đính kèm: {editorAttachment.name}</span>
                {editorAttachment.sizeBytes > 0 && (
                  <span className="text-slate-500 font-mono">({formatFileSize(editorAttachment.sizeBytes)})</span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {editorAttachment.dataUrl && (
                  <button
                    type="button"
                    onClick={() => downloadDataUrlFile(editorAttachment.dataUrl!, editorAttachment.name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#C8E0F8] bg-white hover:bg-[#1677D2] hover:text-white text-[#1677D2] text-[11px] font-bold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Tải xuống
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditorAttachment(null);
                    setEditorSourceExcerpt(null);
                  }}
                  className="px-2 py-1 rounded-lg border border-[#E5EAF1] bg-white hover:bg-rose-50 text-rose-600 text-[11px] font-semibold cursor-pointer"
                >
                  Gỡ tệp
                </button>
              </div>
            </div>
          )}

          {/* Metadata thanh trên */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 pb-4 border-b border-[#E5EAF1]">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tên bài giảng</label>
              <input
                type="text"
                value={editorTitle}
                onChange={(e) => setEditorTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Lớp &amp; Môn</label>
              <div className="flex gap-2">
                <select
                  value={editorClassId}
                  onChange={(e) => setEditorClassId(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  {classes.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      Lớp {c.class_name}
                    </option>
                  ))}
                </select>
                <select
                  value={editorSubjectCode}
                  onChange={(e) => setEditorSubjectCode(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                >
                  {SUBJECT_OPTIONS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Gắn vào tiết Thời khóa biểu</label>
              <select
                value={editorSlotId}
                onChange={(e) => setEditorSlotId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
              >
                <option value="">— Không gắn tiết cụ thể —</option>
                {filteredEditorSlots.map((slot) => (
                  <option key={slot.slot_id} value={slot.slot_id}>
                    Thứ {slot.day_of_week} · Tiết {slot.period_no} · {slot.subject_code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cột trái: Danh sách Slide */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => addSlide("CONTENT")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#C8E0F8] bg-[#EDF5FD] text-[#1677D2] text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Slide bài giảng
                </button>
                <button
                  type="button"
                  onClick={() => addSlide("QUIZ_MCQ")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Quiz A/B/C/D
                </button>
                <button
                  type="button"
                  onClick={() => addSlide("QUIZ_TRUE_FALSE")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Đúng/Sai
                </button>
                <button
                  type="button"
                  onClick={() => addSlide("POLL")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] text-[11px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Bình chọn
                </button>
              </div>

              <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                {slides.map((s, idx) => {
                  const badge = SLIDE_BADGE[s.type] || SLIDE_BADGE.CONTENT;
                  const active = idx === activeSlideIdx;
                  return (
                    <div
                      key={s.slideId}
                      onClick={() => setActiveSlideIdx(idx)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                        active
                          ? "border-[#1677D2] bg-[#EDF5FD]/70"
                          : "border-[#E5EAF1] bg-white hover:bg-[#F5F7FB]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-500">#{idx + 1}</span>
                          <span className={`px-1.5 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#16365C] truncate mt-1">
                          {s.type === "CONTENT" ? s.title : s.questionPrompt || s.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => moveSlide(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-30 cursor-pointer !shadow-none"
                          aria-label="Lên trên"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSlide(idx, 1)}
                          disabled={idx === slides.length - 1}
                          className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-30 cursor-pointer !shadow-none"
                          aria-label="Xuống dưới"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSlide(idx)}
                          className="p-1 rounded hover:bg-rose-50 text-rose-600 cursor-pointer !shadow-none"
                          aria-label="Xóa slide"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cột phải: Chỉnh sửa chi tiết slide đang chọn */}
            <div className="lg:col-span-8 p-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] space-y-3.5">
              {activeSlide && activeSlide.type === "CONTENT" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Tiêu đề Slide</label>
                      <input
                        type="text"
                        value={activeSlide.title}
                        onChange={(e) => updateActiveSlide({ title: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">Phụ đề ngắn</label>
                      <input
                        type="text"
                        value={activeSlide.subtitle || ""}
                        onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">
                      Nội dung chiếu lên TV / Máy chiếu (mỗi dòng 1 ý gạch đầu dòng)
                    </label>
                    <textarea
                      rows={4}
                      value={(activeSlide.bulletPoints || []).join("\n")}
                      onChange={(e) =>
                        updateActiveSlide({
                          bulletPoints: e.target.value.split("\n"),
                        })
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">
                      Khung Ví dụ minh họa / Công thức trọng tâm
                    </label>
                    <input
                      type="text"
                      value={activeSlide.exampleBox || ""}
                      onChange={(e) => updateActiveSlide({ exampleBox: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <label className="block text-xs font-semibold text-[#16365C] mb-1">
                        Ghi chú Giáo trình (Chỉ giáo viên thấy khi chiếu)
                      </label>
                      <textarea
                        rows={3}
                        value={activeSlide.teacherNotes || ""}
                        onChange={(e) => updateActiveSlide({ teacherNotes: e.target.value })}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-[#16365C]">Ảnh minh họa / Sơ đồ (tùy chọn)</label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#EDF5FD] text-xs font-semibold text-[#1677D2] cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        Tải ảnh lên slide
                        <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
                      </label>
                      {activeSlide.imageDataUrl && (
                        <div className="relative inline-block">
                          <img
                            src={activeSlide.imageDataUrl}
                            alt="Minh họa"
                            className="h-24 rounded-lg border border-[#E5EAF1] bg-white p-1"
                          />
                          <button
                            type="button"
                            onClick={() => updateActiveSlide({ imageDataUrl: null })}
                            className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : activeSlide ? (
                /* EDITOR SLIDE MINI-GAME QUIZIZZ */
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#16365C] inline-flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#1677D2]" />
                      Thiết lập câu hỏi Mini-game ({SLIDE_BADGE[activeSlide.type]?.label})
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">Thời gian đếm ngược:</label>
                      <select
                        value={activeSlide.timeLimitSeconds || 20}
                        onChange={(e) => updateActiveSlide({ timeLimitSeconds: Number(e.target.value) })}
                        className="px-2.5 py-1 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                      >
                        {[15, 20, 30, 45].map((sec) => (
                          <option key={sec} value={sec}>
                            {sec} giây
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">Nội dung câu hỏi *</label>
                    <textarea
                      rows={2}
                      value={activeSlide.questionPrompt || ""}
                      onChange={(e) => updateActiveSlide({ questionPrompt: e.target.value, title: e.target.value.slice(0, 60) })}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#16365C]">
                      Các phương án trả lời {activeSlide.type !== "POLL" && "(tích chọn đáp án đúng)"}
                    </div>
                    {(activeSlide.options || []).map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        {activeSlide.type !== "POLL" && (
                          <input
                            type="radio"
                            name={`correct-${activeSlide.slideId}`}
                            checked={Number(activeSlide.correctOptionIndex) === optIdx}
                            onChange={() => updateActiveSlide({ correctOptionIndex: optIdx })}
                            className="w-4 h-4 accent-[#059669] cursor-pointer"
                            title="Chọn làm đáp án đúng"
                          />
                        )}
                        <span className="w-6 h-6 rounded-md bg-[#16365C] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {["A", "B", "C", "D"][optIdx]}
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(activeSlide.options || [])];
                            nextOpts[optIdx] = e.target.value;
                            updateActiveSlide({ options: nextOpts });
                          }}
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#16365C] mb-1">Giải thích đáp án (hiện khi GV khóa câu)</label>
                    <input
                      type="text"
                      value={activeSlide.explanation || ""}
                      onChange={(e) => updateActiveSlide({ explanation: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                    />
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </SectionCard>
      )}

      {/* KHỐI 3: KHO BÀI GIẢNG ĐÃ SOẠN & LỊCH SỬ BUỔI DẠY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <SectionCard
            title={`3. Kho Bài giảng Thông minh đã soạn (${workspace.decks.length})`}
            subtitle="Bấm Chiếu lên TV để mở màn hình trình chiếu lớn và đồng bộ tức thì sang điện thoại học sinh"
            moduleTag="M4.5 · Thư viện"
          >
            {loadingWorkspace ? (
              <div className="py-8 text-center text-xs text-slate-500">Đang tải danh sách bài giảng...</div>
            ) : workspace.decks.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Chưa có bộ bài giảng thông minh nào"
                description="Hãy dùng khung Tạo Slide & Mini-game bằng AI ở trên để tạo bài giảng đầu tiên chỉ trong 5 giây!"
              />
            ) : (
              <div className="space-y-2.5">
                {workspace.decks.map((d) => {
                  const slideArr = Array.isArray(d.slides_json) ? d.slides_json : [];
                  const quizCnt = slideArr.filter((s: any) => s.type !== "CONTENT").length;
                  return (
                    <div
                      key={d.deck_id}
                      className="p-3.5 rounded-xl border border-[#E5EAF1] bg-white hover:border-[#C8E0F8] transition-all flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#16365C] truncate">{d.title}</span>
                          {d.ai_generated && (
                            <span className="px-2 py-0.5 rounded-full bg-[#EDF5FD] border border-[#C8E0F8] text-[#1677D2] text-[10px] font-bold">
                              AI Generated
                            </span>
                          )}
                          {d.attachment_name && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[10px] font-bold">
                              <Paperclip className="w-2.5 h-2.5" />
                              Có tài liệu GV
                            </span>
                          )}
                          {d.active_session_id && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                              LIVE
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#16365C]">Lớp {d.class_name}</span>
                          <span>·</span>
                          <span>{d.subject_code}</span>
                          <span>·</span>
                          <span>
                            {slideArr.length} slide ({quizCnt} Mini-game)
                          </span>
                          {d.day_of_week && d.period_no && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F5F7FB] border border-[#E5EAF1] text-[#16365C] font-medium">
                              <Calendar className="w-3 h-3 text-[#1677D2]" />
                              Thứ {d.day_of_week} · Tiết {d.period_no}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDeckInEditor(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#16365C] text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            d.active_session_id
                              ? setPresenterSessionId(d.active_session_id)
                              : void handleStartLive(d.deck_id, d.class_id, d.timetable_slot_id)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {d.active_session_id ? "Mở TV LIVE" : "Chiếu TV"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDeck(d)}
                          className="p-1.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#DC2626] cursor-pointer"
                          title="Xóa bài giảng"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title={`Lịch sử Buổi dạy & Thống kê Game (${workspace.recentSessions.length})`}
            subtitle="Xem lại Podium Top 3, người nhanh nhất, đúng nhiều nhất và câu hỏi lớp sai nhiều nhất"
            moduleTag="M4.5 · Báo cáo"
          >
            {workspace.recentSessions.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="Chưa có buổi học nào kết thúc"
                description="Sau khi giáo viên bấm Kết thúc & Tổng kết Game, báo cáo chi tiết sẽ được lưu tại đây."
              />
            ) : (
              <div className="space-y-2.5">
                {workspace.recentSessions.map((rs) => (
                  <div
                    key={rs.session_id}
                    className="p-3 rounded-xl border border-[#E5EAF1] bg-white flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#16365C] truncate">{rs.deck_title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Lớp {rs.class_name} · {rs.participant_count || 0} HS ·{" "}
                        {String(rs.ended_at || rs.started_at || "").slice(0, 10)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPresenterSessionId(rs.session_id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#C8E0F8] bg-[#EDF5FD] hover:bg-[#1677D2] hover:text-white text-[#1677D2] text-xs font-bold shrink-0 cursor-pointer"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Xem thống kê
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Fullscreen TV / Projector Presenter Modal */}
      <SmartLessonPresenterModal
        open={Boolean(presenterSessionId)}
        sessionId={presenterSessionId}
        onClose={() => {
          setPresenterSessionId(null);
          void loadWorkspace();
        }}
        notify={notify}
      />
    </div>
  );
}
