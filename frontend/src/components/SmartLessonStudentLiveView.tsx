import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flame,
  Loader2,
  Radio,
  Sparkles,
  Trophy,
  Tv,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "../api/client";
import { downloadDataUrlFile } from "../utils/examHomeworkFileParser";
import { EmptyState } from "./ui/EnterpriseUi";
import { SectionCard } from "./ui/SharedUi";

const QUIZ_BTN_STYLES = [
  "bg-[#1677D2] hover:bg-[#1261AD] border-[#1261AD] text-white",
  "bg-[#059669] hover:bg-[#047857] border-[#047857] text-white",
  "bg-[#D97706] hover:bg-[#B45309] border-[#B45309] text-white",
  "bg-[#E11D48] hover:bg-[#BE123C] border-[#BE123C] text-white",
];
const LETTERS = ["A", "B", "C", "D"];

export function SmartLessonStudentLiveView({
  notify,
}: {
  notify: (msg: string, isError?: boolean) => void;
}) {
  const [workspace, setWorkspace] = useState<{
    decks: any[];
    activeSessions: any[];
    recentSessions: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<any>(null);
  const [viewMode, setViewMode] = useState<"FOLLOW_TV" | "QUIZ_MODE">("FOLLOW_TV");
  const [quizIndex, setQuizIndex] = useState(0);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [feedbackBySlideId, setFeedbackBySlideId] = useState<Record<string, string>>({});
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const quizQuestionStartedAtRef = useRef<number>(Date.now());

  const loadWorkspace = useCallback(async () => {
    try {
      const data = await api.request("/lms/smart-lessons");
      setWorkspace(data);
      const firstLive = data?.activeSessions?.[0];
      if (firstLive && !activeSessionId) {
        setActiveSessionId(firstLive.session_id);
      }
    } catch {
      // ignore transient polling error
    } finally {
      setLoading(false);
    }
  }, [activeSessionId]);

  useEffect(() => {
    void loadWorkspace();
    const t = window.setInterval(() => {
      void loadWorkspace();
    }, 5000);
    return () => window.clearInterval(t);
  }, [loadWorkspace]);

  const loadSessionState = useCallback(async () => {
    if (!activeSessionId) return;
    try {
      const st = await api.request(`/lms/smart-lessons/sessions/${activeSessionId}/state`);
      setLiveState(st);
      setDisplaySeconds(Number(st?.remainingSeconds || 0));
    } catch {
      // ignore transient polling error
    }
  }, [activeSessionId]);

  useEffect(() => {
    if (!activeSessionId) {
      setLiveState(null);
      return;
    }
    void loadSessionState();
    const t = window.setInterval(() => {
      void loadSessionState();
    }, 2000);
    return () => window.clearInterval(t);
  }, [activeSessionId, loadSessionState]);

  useEffect(() => {
    if (liveState?.session?.question_state !== "OPEN") return;
    const tick = window.setInterval(() => {
      setDisplaySeconds((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [liveState?.session?.question_state]);

  // Nếu giáo viên chuyển sang slide câu hỏi trên TV -> tự động đồng bộ hiển thị ngay
  const teacherSlide = liveState?.currentSlide;
  const teacherSlideIsQuiz = Boolean(teacherSlide && teacherSlide.type !== "CONTENT");
  const quizSlides: any[] = liveState?.quizSlides || [];
  const myResponsesBySlideId: Record<string, any> = liveState?.myResponsesBySlideId || {};

  useEffect(() => {
    quizQuestionStartedAtRef.current = Date.now();
  }, [quizIndex, teacherSlide?.slideId, viewMode]);

  const handleSubmitOption = async (targetSlide: any, optionIdx: number) => {
    if (!activeSessionId || !targetSlide?.slideId || submittingAnswer) return;
    setSubmittingAnswer(true);
    try {
      const elapsedMs = Math.max(400, Date.now() - quizQuestionStartedAtRef.current);
      const res = await api.request(`/lms/smart-lessons/sessions/${activeSessionId}/answer`, {
        method: "POST",
        body: JSON.stringify({
          slideId: targetSlide.slideId,
          selectedOptionIndex: optionIdx,
          clientElapsedMs: elapsedMs,
        }),
      });
      setFeedbackBySlideId((prev) => ({
        ...prev,
        [targetSlide.slideId]: res?.feedback || "Đã gửi câu trả lời!",
      }));
      await loadSessionState();
    } catch (err: any) {
      notify(err?.message || "Không thể gửi câu trả lời.", true);
    } finally {
      setSubmittingAnswer(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#1677D2]" />
        Đang kết nối lớp học tương tác...
      </div>
    );
  }

  const activeSessions = workspace?.activeSessions || [];
  const recentSessions = workspace?.recentSessions || [];
  const sess = liveState?.session;
  const mySummary = liveState?.mySummary;
  const answeredQuizCount = Object.keys(myResponsesBySlideId).length;

  // Slide hiển thị: nếu ở QUIZ_MODE thì hiển thị câu hỏi Mini-game đang chọn; nếu ở FOLLOW_TV thì theo đúng TV giáo viên
  const activeQuizSlide = quizSlides[Math.min(quizIndex, Math.max(0, quizSlides.length - 1))] || null;
  const showingQuizSlide = viewMode === "QUIZ_MODE" ? activeQuizSlide : teacherSlideIsQuiz ? teacherSlide : null;
  const showingResponse = showingQuizSlide ? myResponsesBySlideId[showingQuizSlide.slideId] || null : null;

  return (
    <div className="space-y-4 ths-view-enter">
      {/* Thanh phiên LIVE */}
      {activeSessions.length > 0 && (
        <div className="p-4 rounded-xl bg-[#16365C] text-white border border-[#16365C] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500 text-white text-xs font-extrabold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              ĐANG TRỰC TIẾP
            </span>
            <div>
              <div className="text-sm font-bold">{activeSessions[0].deck_title}</div>
              <div className="text-xs text-slate-300">
                GV: {activeSessions[0].teacher_name} · Lớp {activeSessions[0].class_name} · Mã {activeSessions[0].join_code}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSessionId === activeSessions[0].session_id && quizSlides.length > 0 && sess?.status === "LIVE" && (
              <div className="inline-flex rounded-[10px] bg-white/10 p-1 border border-white/15">
                <button
                  type="button"
                  onClick={() => setViewMode("FOLLOW_TV")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    viewMode === "FOLLOW_TV" ? "bg-white text-[#16365C]" : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  Theo TV giáo viên
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("QUIZ_MODE")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    viewMode === "QUIZ_MODE" ? "bg-[#1677D2] text-white" : "text-amber-300 hover:text-white"
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Chọn đáp án Mini-game ({answeredQuizCount}/{quizSlides.length})
                </button>
              </div>
            )}

            {activeSessionId !== activeSessions[0].session_id && (
              <button
                type="button"
                onClick={() => setActiveSessionId(activeSessions[0].session_id)}
                className="px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
              >
                Vào lớp học ngay
              </button>
            )}
          </div>
        </div>
      )}

      {/* Khung xem đồng bộ Slide / Mini-game trên Điện thoại & Tablet */}
      {sess && teacherSlide ? (
        <div className="bg-white rounded-xl border border-[#E5EAF1] overflow-hidden shadow-[0_2px_10px_-2px_rgba(22,54,92,0.06)]">
          <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#16365C]">
              {sess.deck_title} ·{" "}
              <span className="text-[#1677D2] font-mono">
                {viewMode === "QUIZ_MODE" && quizSlides.length > 0
                  ? `Mini-game Câu ${quizIndex + 1}/${quizSlides.length}`
                  : `Slide ${Number(sess.current_slide_index) + 1}/${sess.total_slides}`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {sess.attachment_name && sess.attachment_data_url && (
                <button
                  type="button"
                  onClick={() => downloadDataUrlFile(sess.attachment_data_url, sess.attachment_name)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold hover:bg-[#059669] hover:text-white transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Tài liệu: {sess.attachment_name}
                </button>
              )}
              {mySummary && (
                <div className="inline-flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-[#EDF5FD] border border-[#C8E0F8] text-[#1677D2] font-bold font-mono">
                    {mySummary.totalPoints} điểm
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] font-bold">
                    Hạng #{mySummary.rank}
                  </span>
                </div>
              )}
            </div>
          </div>

          {sess.status === "ENDED" ? (
            <div className="p-5 sm:p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] mx-auto flex items-center justify-center">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#16365C]">Hoàn thành buổi học tương tác!</h3>
                <p className="text-xs text-slate-500 mt-1">{sess.deck_title}</p>
              </div>

              {mySummary ? (
                <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                  <div className="p-3 rounded-xl bg-[#EDF5FD] border border-[#C8E0F8]">
                    <div className="text-[11px] font-semibold text-slate-600">Hạng của em</div>
                    <div className="text-xl font-extrabold font-mono text-[#1677D2] mt-0.5">#{mySummary.rank}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                    <div className="text-[11px] font-semibold text-slate-600">Tổng điểm</div>
                    <div className="text-xl font-extrabold font-mono text-[#059669] mt-0.5">
                      {mySummary.totalPoints}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <div className="text-[11px] font-semibold text-slate-600">Chính xác</div>
                    <div className="text-xl font-extrabold font-mono text-[#D97706] mt-0.5">
                      {mySummary.accuracyPct}%
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500">Buổi học đã kết thúc. Em chưa gửi câu trả lời nào trong phiên này.</div>
              )}

              {(liveState?.summary?.podiumTop3 || []).length > 0 && (
                <div className="max-w-md mx-auto text-left space-y-2 pt-2">
                  <div className="text-xs font-bold text-[#16365C]">Top 3 dẫn đầu lớp {sess.class_name}:</div>
                  {liveState.summary.podiumTop3.map((st: any) => (
                    <div
                      key={st.studentId}
                      className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-[#F8FAFD] border border-[#E5EAF1] text-xs"
                    >
                      <span className="font-semibold text-[#16365C]">
                        <span className="font-mono font-bold text-[#1677D2] mr-2">#{st.rank}</span>
                        {st.studentName}
                      </span>
                      <span className="font-mono font-bold text-[#059669]">{st.totalPoints} điểm</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : !showingQuizSlide ? (
            /* ĐỒNG BỘ SLIDE KIẾN THỨC + NÚT CHUYỂN NHANH SANG CHỌN ĐÁP ÁN MINI-GAME */
            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-[#16365C]">{teacherSlide.title}</h2>
                {teacherSlide.subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{teacherSlide.subtitle}</p>}
              </div>

              {teacherSlide.imageDataUrl && (
                <img
                  src={teacherSlide.imageDataUrl}
                  alt={teacherSlide.title}
                  className="w-full max-h-60 object-contain rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] p-2"
                />
              )}

              <div className="space-y-2.5">
                {(teacherSlide.bulletPoints || []).map((pt: string, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 p-3 rounded-[10px] bg-[#F8FAFD] border border-[#E5EAF1] text-sm text-[#16365C]"
                  >
                    <span className="w-6 h-6 rounded-md bg-[#1677D2] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{pt}</span>
                  </div>
                ))}
              </div>

              {teacherSlide.exampleBox && (
                <div className="p-3.5 rounded-xl bg-[#EDF5FD] border border-[#C8E0F8] text-xs sm:text-sm text-[#16365C]">
                  <div className="font-bold text-[#1677D2] mb-1">Ví dụ minh họa / Trọng tâm:</div>
                  <div>{teacherSlide.exampleBox}</div>
                </div>
              )}

              {quizSlides.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-[#92400E]">
                    <Zap className="w-5 h-5 text-[#D97706] shrink-0" />
                    <div>
                      <div className="font-bold">
                        Bài giảng này có {quizSlides.length} câu hỏi Mini-game Quizizz ({answeredQuizCount}/{quizSlides.length} đã trả lời)
                      </div>
                      <div className="text-[11px] opacity-90 mt-0.5">
                        Đang chiếu slide lý thuyết trên TV — em có thể đợi thầy/cô chuyển slide hoặc bấm vào làm Mini-game ngay!
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode("QUIZ_MODE")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Mở câu hỏi &amp; Chọn đáp án
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* MINI-GAME QUIZIZZ TRÊN ĐIỆN THOẠI / TABLET — 4 NÚT ĐÁP ÁN LỚN CHỌN NGAY */
            <div className="p-4 sm:p-6 space-y-4">
              {/* Thanh chọn từng câu hỏi khi ở QUIZ_MODE */}
              {viewMode === "QUIZ_MODE" && quizSlides.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5EAF1]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quizSlides.map((q, idx) => {
                      const done = Boolean(myResponsesBySlideId[q.slideId]);
                      const isCorrectDone = myResponsesBySlideId[q.slideId]?.is_correct;
                      const active = idx === quizIndex;
                      return (
                        <button
                          key={q.slideId}
                          type="button"
                          onClick={() => setQuizIndex(idx)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                            active
                              ? "bg-[#1677D2] border-[#1677D2] text-white"
                              : done
                                ? isCorrectDone
                                  ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                                  : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                                : "bg-[#F8FAFD] border-[#E5EAF1] text-[#16365C] hover:bg-[#EDF5FD]"
                          }`}
                        >
                          Câu {idx + 1} {done ? (isCorrectDone ? "✓" : "✗") : ""}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={quizIndex <= 0}
                      onClick={() => setQuizIndex((i) => Math.max(0, i - 1))}
                      className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#16365C] disabled:opacity-40 cursor-pointer"
                      aria-label="Câu trước"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={quizIndex >= quizSlides.length - 1}
                      onClick={() => setQuizIndex((i) => Math.min(quizSlides.length - 1, i + 1))}
                      className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white hover:bg-[#F5F7FB] text-[#16365C] disabled:opacity-40 cursor-pointer"
                      aria-label="Câu tiếp theo"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#16365C] text-white text-xs font-bold">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  {showingQuizSlide.type === "POLL"
                    ? "Bình chọn nhanh"
                    : showingQuizSlide.type === "QUIZ_TRUE_FALSE"
                      ? "Mini-game Đúng / Sai"
                      : "Mini-game Quizizz"}
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full border bg-[#EDF5FD] border-[#C8E0F8] text-[#1677D2] text-xs font-extrabold font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  {viewMode === "FOLLOW_TV" && sess.question_state === "OPEN"
                    ? `${displaySeconds}s`
                    : showingResponse
                      ? "Đã hoàn thành"
                      : `${showingQuizSlide.timeLimitSeconds || 20}s · Chọn đáp án`}
                </span>
              </div>

              <h3 className="text-base sm:text-xl font-extrabold text-[#16365C] leading-snug">
                {showingQuizSlide.questionPrompt || showingQuizSlide.title}
              </h3>

              {/* Phản hồi tức thì khi HS đã bấm chọn đáp án */}
              {(showingResponse || feedbackBySlideId[showingQuizSlide.slideId]) && (
                <div
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                    showingResponse
                      ? showingResponse.is_correct
                        ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                        : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#EDF5FD] border-[#C8E0F8] text-[#16365C]"
                  }`}
                >
                  {showingResponse ? (
                    showingResponse.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    )
                  ) : (
                    <Sparkles className="w-5 h-5 text-[#1677D2] shrink-0" />
                  )}
                  <div className="flex-1">
                    {feedbackBySlideId[showingQuizSlide.slideId] ||
                      (showingResponse.is_correct
                        ? `Chính xác! +${showingResponse.points_earned} điểm · ${(showingResponse.response_time_ms / 1000).toFixed(1)}s`
                        : "Chưa chính xác (0 điểm)")}
                  </div>
                  {showingResponse && showingResponse.streak_count >= 2 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold shrink-0">
                      <Flame className="w-3.5 h-3.5" /> x{showingResponse.streak_count}
                    </span>
                  )}
                </div>
              )}

              {/* 4 Nút đáp án cảm ứng lớn chuẩn Quizizz */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(showingQuizSlide.options || []).map((opt: string, idx: number) => {
                  const isMine = showingResponse && Number(showingResponse.selected_option_index) === idx;
                  const isRevealed =
                    Boolean(showingResponse) ||
                    (viewMode === "FOLLOW_TV" && sess.question_state === "REVEALED");
                  const isCorrect =
                    isRevealed &&
                    showingQuizSlide.type !== "POLL" &&
                    showingQuizSlide.correctOptionIndex !== null &&
                    Number(showingQuizSlide.correctOptionIndex) === idx;
                  const disabled =
                    submittingAnswer ||
                    Boolean(showingResponse) ||
                    (viewMode === "FOLLOW_TV" && sess.question_state === "REVEALED");

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={disabled}
                      onClick={() => void handleSubmitOption(showingQuizSlide, idx)}
                      className={`min-h-[64px] p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer disabled:cursor-not-allowed ${
                        isRevealed
                          ? isCorrect
                            ? "bg-[#059669] border-[#047857] text-white ring-2 ring-[#059669]/30"
                            : isMine
                              ? "bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]"
                              : "bg-[#F8FAFD] border-[#E5EAF1] text-slate-500 opacity-75"
                          : `${QUIZ_BTN_STYLES[idx % 4]}`
                      }`}
                    >
                      <span className="w-9 h-9 rounded-lg bg-black/15 font-extrabold text-base flex items-center justify-center shrink-0">
                        {LETTERS[idx]}
                      </span>
                      <span className="text-sm sm:text-base font-bold leading-snug flex-1">{opt}</span>
                      {isRevealed && isCorrect && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {(Boolean(showingResponse) || (viewMode === "FOLLOW_TV" && sess.question_state === "REVEALED")) &&
                showingQuizSlide.explanation && (
                  <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs sm:text-sm text-[#065F46]">
                    <strong>Giải thích đáp án:</strong> {showingQuizSlide.explanation}
                  </div>
                )}

              {viewMode === "QUIZ_MODE" && showingResponse && quizIndex < quizSlides.length - 1 && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setQuizIndex((i) => Math.min(quizSlides.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                  >
                    Câu tiếp theo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <SectionCard
          title="Phòng học Tương tác Trực tiếp (TV ↔ Điện thoại / Tablet)"
          subtitle="Khi giáo viên bấm trình chiếu bài giảng trên TV/Máy chiếu, bài giảng và Mini-game sẽ tự động hiển thị tại đây."
          moduleTag="M4.5 · Live"
        >
          <EmptyState
            icon={Radio}
            title="Hiện chưa có tiết học trực tiếp nào đang phát"
            description="Hãy giữ nguyên màn hình này — ngay khi thầy/cô mở bài giảng tương tác cho lớp em, hệ thống sẽ tự động kết nối trong vòng 2 giây."
          />
        </SectionCard>
      )}

      {/* Lịch sử các buổi học tương tác gần đây của lớp */}
      {recentSessions.length > 0 && (
        <SectionCard
          title={`Lịch sử Mini-game & Bài giảng đã học (${recentSessions.length})`}
          subtitle="Chạm vào bất kỳ buổi học nào để xem lại bảng xếp hạng và thành tích của em"
          moduleTag="M4.5 · Lịch sử"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recentSessions.map((rs: any) => (
              <button
                key={rs.session_id}
                type="button"
                data-card-btn="true"
                onClick={() => setActiveSessionId(rs.session_id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  activeSessionId === rs.session_id
                    ? "border-[#1677D2] bg-[#EDF5FD]/70"
                    : "border-[#E5EAF1] bg-white hover:bg-[#F5F7FB]"
                }`}
              >
                <div className="text-xs font-bold text-[#16365C]">{rs.deck_title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  GV: {rs.teacher_name} · {String(rs.ended_at || rs.started_at || "").slice(0, 10)}
                </div>
                <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]">
                    {rs.my_total_points || 0} điểm
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#EDF5FD] border border-[#C8E0F8] text-[#1677D2]">
                    Đúng {rs.my_correct_count || 0} câu
                  </span>
                </div>
              </button>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
