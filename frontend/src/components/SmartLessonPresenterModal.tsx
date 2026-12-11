import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Flame,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Send,
  StopCircle,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { api } from "../api/client";
import { downloadDataUrlFile } from "../utils/examHomeworkFileParser";
import { StatCard } from "./ui/EnterpriseUi";

const OPTION_LETTERS = ["A", "B", "C", "D"];
const OPTION_STYLES = [
  { bg: "bg-[#1677D2]", soft: "bg-[#EDF5FD] border-[#C8E0F8] text-[#16365C]", bar: "bg-[#1677D2]" },
  { bg: "bg-[#059669]", soft: "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]", bar: "bg-[#059669]" },
  { bg: "bg-[#D97706]", soft: "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]", bar: "bg-[#D97706]" },
  { bg: "bg-[#E11D48]", soft: "bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]", bar: "bg-[#E11D48]" },
];

export function SmartLessonPresenterModal({
  open,
  sessionId,
  onClose,
  notify,
}: {
  open: boolean;
  sessionId: string | null;
  onClose: () => void;
  notify: (msg: string, isError?: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlSeqRef = useRef(0);
  const [state, setState] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [showLeaderboardDrawer, setShowLeaderboardDrawer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [pushingScores, setPushingScores] = useState(false);

  const fetchState = useCallback(async () => {
    if (!sessionId) return;
    const seqBefore = controlSeqRef.current;
    try {
      const data = await api.request(`/lms/smart-lessons/sessions/${sessionId}/state`);
      // Bỏ qua kết quả poll cũ nếu giáo viên vừa bấm chuyển slide trong lúc poll đang chạy
      if (controlSeqRef.current !== seqBefore) return;
      setState(data);
      setDisplaySeconds(Number(data?.remainingSeconds || 0));
    } catch (err: any) {
      setInlineError(err?.message || "Không tải được trạng thái phiên trình chiếu.");
    }
  }, [sessionId]);

  useEffect(() => {
    if (!open || !sessionId) {
      setState(null);
      return;
    }
    setLoading(true);
    fetchState().finally(() => setLoading(false));
  }, [open, sessionId, fetchState]);

  // Polling nhẹ 1.8s khi phiên đang LIVE
  useEffect(() => {
    if (!open || !sessionId || state?.session?.status !== "LIVE") return;
    const timer = window.setInterval(() => {
      void fetchState();
    }, 1800);
    return () => window.clearInterval(timer);
  }, [open, sessionId, state?.session?.status, fetchState]);

  // Đếm ngược mượt mỗi 1s trên giao diện khi câu hỏi đang OPEN
  useEffect(() => {
    if (!open || state?.session?.question_state !== "OPEN") return;
    const tick = window.setInterval(() => {
      setDisplaySeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, state?.session?.question_state]);

  const sendControl = useCallback(
    async (action: "SET_SLIDE" | "OPEN_QUESTION" | "REVEAL_ANSWER" | "END_SESSION", slideIndex?: number) => {
      if (!sessionId || busyAction) return;
      controlSeqRef.current += 1;
      setBusyAction(true);
      setInlineError(null);
      try {
        const next = await api.request(`/lms/smart-lessons/sessions/${sessionId}/control`, {
          method: "POST",
          body: JSON.stringify({ action, slideIndex }),
        });
        setState(next);
        setDisplaySeconds(Number(next?.remainingSeconds || 0));
        if (action === "END_SESSION") {
          notify("Đã kết thúc phiên trình chiếu và tổng hợp bảng xếp hạng Mini-game.");
        }
      } catch (err: any) {
        const msg = err?.message || "Không thể điều khiển phiên trình chiếu.";
        setInlineError(msg);
        notify(msg, true);
      } finally {
        setBusyAction(false);
      }
    },
    [sessionId, busyAction, notify]
  );

  // Hỗ trợ phím mũi tên trái/phải cho bút trình chiếu & bàn phím
  useEffect(() => {
    if (!open || !state || state?.session?.status !== "LIVE") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        const cur = Number(state.session.current_slide_index || 0);
        const total = Number(state.session.total_slides || 1);
        if (cur < total - 1) void sendControl("SET_SLIDE", cur + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        const cur = Number(state.session.current_slide_index || 0);
        if (cur > 0) void sendControl("SET_SLIDE", cur - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, state, sendControl]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const handlePushScores = async () => {
    if (!sessionId || pushingScores) return;
    setPushingScores(true);
    try {
      const res = await api.request(`/lms/smart-lessons/sessions/${sessionId}/push-scores`, {
        method: "POST",
        body: JSON.stringify({ topN: 5, targetColumn: "tx1" }),
      });
      notify(res?.message || "Đã đẩy điểm thưởng sang Điểm đề xuất (M3.2).");
    } catch (err: any) {
      notify(err?.message || "Không thể đẩy điểm sang Điểm đề xuất.", true);
    } finally {
      setPushingScores(false);
    }
  };

  if (!open || !sessionId) return null;

  const sess = state?.session;
  const slide = state?.currentSlide;
  const isEnded = sess?.status === "ENDED";
  const isQuiz = slide && slide.type !== "CONTENT";
  const curIdx = Number(sess?.current_slide_index || 0);
  const totalSlides = Number(sess?.total_slides || 1);
  const liveStats = state?.liveStats || {
    totalClassStudents: 0,
    participantCount: 0,
    currentAnsweredCount: 0,
    optionDistribution: [],
  };
  const summary = state?.summary;
  const leaderboard: any[] = state?.leaderboard || [];

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-[#0F2440] text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Chế độ trình chiếu TV / Máy chiếu"
    >
      {/* Top Bar TV/Projector */}
      <div className="px-4 sm:px-6 py-3 bg-[#16365C] border-b border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
              isEnded ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40" : "bg-rose-500 text-white"
            }`}
          >
            {!isEnded && <span className="w-2 h-2 rounded-full bg-white animate-pulse" />}
            {isEnded ? "TỔNG KẾT BUỔI HỌC" : "ĐANG TRÌNH CHIẾU LIVE"}
          </span>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold truncate">{sess?.deck_title || "Đang tải bài giảng..."}</div>
            <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2">
              <span>Lớp {sess?.class_name || "—"}</span>
              <span>·</span>
              <span>{sess?.subject_code || "—"}</span>
              {sess?.day_of_week && sess?.period_no && (
                <>
                  <span>·</span>
                  <span>
                    Thứ {sess.day_of_week} · Tiết {sess.period_no}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sess?.join_code && (
            <div className="px-3 py-1.5 rounded-[10px] bg-white/10 border border-white/20 text-xs flex items-center gap-2">
              <span className="text-slate-300">Mã phòng:</span>
              <strong className="font-mono text-sm tracking-wider text-[#93C5FD]">{sess.join_code}</strong>
            </div>
          )}

          <div className="px-3 py-1.5 rounded-[10px] bg-white/10 border border-white/20 text-xs flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#93C5FD]" />
            <span>
              <strong>{liveStats.participantCount}</strong> / {liveStats.totalClassStudents} HS tham gia
            </span>
          </div>

          {sess?.attachment_name && sess?.attachment_data_url && (
            <button
              type="button"
              onClick={() => downloadDataUrlFile(sess.attachment_data_url, sess.attachment_name)}
              title={`Tải tài liệu bài giảng: ${sess.attachment_name}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-emerald-500/20 border border-emerald-400/40 hover:bg-emerald-500/35 text-emerald-100 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="max-w-[140px] truncate">{sess.attachment_name}</span>
            </button>
          )}

          {!isEnded && (
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-xs font-semibold cursor-pointer ${
                showNotes
                  ? "bg-[#1677D2] border-[#1677D2] text-white"
                  : "bg-white/10 border-white/20 hover:bg-white/15 text-white"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Giáo trình GV
            </button>
          )}

          {sess?.attachment_name && sess?.attachment_data_url && (
            <button
              type="button"
              onClick={() => downloadDataUrlFile(sess.attachment_data_url, sess.attachment_name)}
              title={`Tải tài liệu bài giảng: ${sess.attachment_name}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-emerald-500/20 border border-emerald-400/40 hover:bg-emerald-500/35 text-emerald-100 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="max-w-[140px] truncate">{sess.attachment_name}</span>
            </button>
          )}

          {!isEnded && (
            <button
              type="button"
              onClick={() => setShowLeaderboardDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-xs font-semibold cursor-pointer ${
                showLeaderboardDrawer
                  ? "bg-amber-500 border-amber-400 text-slate-950"
                  : "bg-white/10 border-white/20 hover:bg-white/15 text-white"
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              BXH ({leaderboard.length})
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Phóng to toàn màn hình TV / Máy chiếu"
            className="p-2 rounded-[10px] bg-white/10 border border-white/20 hover:bg-white/20 text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-white/10 border border-white/20 hover:bg-rose-600 hover:border-rose-500 text-xs font-semibold text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
            Đóng
          </button>
        </div>
      </div>

      {/* Main Presentation Stage */}
      {inlineError && (
        <div className="px-6 py-2 bg-rose-600 text-white text-xs font-bold flex items-center justify-between gap-2 shrink-0">
          <span>Lỗi điều khiển trình chiếu: {inlineError}</span>
          <button
            type="button"
            onClick={() => setInlineError(null)}
            className="underline cursor-pointer !shadow-none"
          >
            Đóng
          </button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col">
        {loading || !state ? (
          <div className="flex-1 flex items-center justify-center gap-3 text-slate-200">
            <Loader2 className="w-6 h-6 animate-spin text-[#60A5FA]" />
            <span>Đang khởi tạo màn hình trình chiếu...</span>
          </div>
        ) : isEnded ? (
          /* ==================== MÀN HÌNH TỔNG KẾT & BỤC VINH DANH (PODIUM) ==================== */
          <div className="max-w-6xl w-full mx-auto space-y-6 py-2">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white text-[#16365C] rounded-xl p-5 border border-[#E5EAF1]">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold">
                  <Trophy className="w-3.5 h-3.5" />
                  TỔNG KẾT MINI-GAME &amp; BÀI GIẢNG
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold mt-1.5">{sess.deck_title}</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Lớp {sess.class_name} · {summary?.totalQuizQuestions || 0} câu hỏi Mini-game · {leaderboard.length} học sinh tham gia
                </p>
              </div>
              <button
                type="button"
                disabled={pushingScores || leaderboard.length === 0}
                onClick={handlePushScores}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {pushingScores ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Đẩy điểm Top 5 sang Điểm đề xuất (M3.2)
              </button>
            </div>

            {/* Podium Top 1-2-3 */}
            {summary?.podiumTop3?.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                {[1, 0, 2].map((pos) => {
                  const st = summary.podiumTop3[pos];
                  if (!st) return <div key={pos} className="hidden md:block" />;
                  const isFirst = pos === 0;
                  const medal = isFirst
                    ? { label: "HẠNG 1 · QUÁN QUÂN", bg: "bg-amber-400 text-slate-950", height: "md:min-h-[210px]" }
                    : pos === 1
                      ? { label: "HẠNG 2 · Á QUÂN", bg: "bg-slate-200 text-slate-900", height: "md:min-h-[175px]" }
                      : { label: "HẠNG 3 · QUÝ QUÂN", bg: "bg-orange-300 text-slate-950", height: "md:min-h-[160px]" };
                  return (
                    <div
                      key={st.studentId}
                      className={`rounded-xl p-5 bg-[#16365C] border border-white/20 flex flex-col justify-between gap-3 ${medal.height}`}
                    >
                      <span className={`self-start px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${medal.bg}`}>
                        {medal.label}
                      </span>
                      <div>
                        <div className="text-lg sm:text-xl font-extrabold text-white">{st.studentName}</div>
                        <div className="text-xs font-mono text-slate-300">{st.moetStudentCode}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-white/15">
                        <span className="font-mono text-base font-extrabold text-amber-300">
                          {st.totalPoints.toLocaleString("vi-VN")} điểm
                        </span>
                        <span className="text-emerald-300 font-semibold">
                          Đúng {st.correctCount} ({st.accuracyPct}%)
                        </span>
                        {st.avgCorrectResponseMs !== null && (
                          <span className="text-sky-300 font-mono">
                            TB {(st.avgCorrectResponseMs / 1000).toFixed(2)}s
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3 Thẻ Danh hiệu nổi bật */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[#16365C]">
              <StatCard
                icon={Award}
                tone="emerald"
                label="Trả lời đúng nhiều nhất"
                value={summary?.mostAccurate ? summary.mostAccurate.studentName : "Chưa có"}
                description={
                  summary?.mostAccurate
                    ? `Đúng ${summary.mostAccurate.correctCount} câu (${summary.mostAccurate.accuracyPct}%) · ${summary.mostAccurate.totalPoints} điểm`
                    : "Chưa có câu trả lời"
                }
                trendLabel={summary?.mostAccurate ? `${summary.mostAccurate.accuracyPct}% chính xác` : undefined}
                trendDirection="up"
              />
              <StatCard
                icon={Zap}
                tone="primary"
                label="Trả lời nhanh nhất"
                value={summary?.fastestResponder ? summary.fastestResponder.studentName : "Chưa có"}
                description={
                  summary?.fastestResponder && summary.fastestResponder.avgCorrectResponseMs !== null
                    ? `Trung bình ${(summary.fastestResponder.avgCorrectResponseMs / 1000).toFixed(2)} giây / câu đúng (${summary.fastestResponder.avgCorrectResponseMs} ms)`
                    : "Chưa có câu trả lời đúng"
                }
                trendLabel={
                  summary?.fastestResponder && summary.fastestResponder.avgCorrectResponseMs !== null
                    ? `${(summary.fastestResponder.avgCorrectResponseMs / 1000).toFixed(1)}s`
                    : undefined
                }
                trendDirection="up"
              />
              <StatCard
                icon={Flame}
                tone="amber"
                label="Chuỗi đúng dài nhất (Best Streak)"
                value={summary?.bestStreakStudent ? summary.bestStreakStudent.studentName : "Chưa có"}
                description={
                  summary?.bestStreakStudent
                    ? `Chuỗi ${summary.bestStreakStudent.bestStreak} câu đúng liên tiếp`
                    : "Chưa có chuỗi đúng"
                }
                trendLabel={summary?.bestStreakStudent ? `Streak x${summary.bestStreakStudent.bestStreak}` : undefined}
                trendDirection="up"
              />
            </div>

            {/* Câu hỏi lớp sai nhiều nhất + Bảng phân tích câu hỏi */}
            {summary?.hardestQuestion && (
              <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider">
                      Câu hỏi lớp sai nhiều nhất — Nên giảng lại ngay
                    </div>
                    <div className="text-sm font-bold mt-0.5">{summary.hardestQuestion.questionPrompt}</div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-white border border-[#FECACA] text-xs font-bold text-[#DC2626]">
                  Đúng {summary.hardestQuestion.correctPct}% ({summary.hardestQuestion.wrongCount} HS sai)
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[#16365C]">
              {/* Bảng xếp hạng toàn lớp */}
              <div className="bg-white rounded-xl border border-[#E5EAF1] overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#E5EAF1] text-xs font-bold text-[#16365C] flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#1677D2]" />
                  Bảng xếp hạng toàn lớp ({leaderboard.length} HS)
                </div>
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th className="py-2.5 px-3">Hạng</th>
                        <th className="py-2.5 px-3">Học sinh</th>
                        <th className="py-2.5 px-3 text-center">Đúng</th>
                        <th className="py-2.5 px-3 text-center">Tốc độ TB</th>
                        <th className="py-2.5 px-3 text-right">Điểm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF1]">
                      {leaderboard.map((st) => (
                        <tr key={st.studentId}>
                          <td className="py-2.5 px-3 font-mono font-bold">#{st.rank}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#16365C]">{st.studentName}</td>
                          <td className="py-2.5 px-3 text-center font-mono text-emerald-700 font-semibold">
                            {st.correctCount} ({st.accuracyPct}%)
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                            {st.avgCorrectResponseMs !== null ? `${(st.avgCorrectResponseMs / 1000).toFixed(2)}s` : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1677D2]">
                            {st.totalPoints.toLocaleString("vi-VN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Phân tích từng câu hỏi */}
              <div className="bg-white rounded-xl border border-[#E5EAF1] overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#E5EAF1] text-xs font-bold text-[#16365C] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#1677D2]" />
                  Thống kê độ chính xác theo từng câu hỏi
                </div>
                <div className="divide-y divide-[#E5EAF1] max-h-72 overflow-y-auto">
                  {(summary?.questionBreakdown || []).map((q: any, idx: number) => (
                    <div key={q.slideId} className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#16365C]">
                          Câu {idx + 1}: {q.questionPrompt}
                        </span>
                        <span className="font-mono font-bold text-[#1677D2] shrink-0">
                          {q.type === "POLL" ? `${q.totalAnswers} chọn` : `${q.correctPct}% đúng`}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F5F7FB] overflow-hidden border border-[#E5EAF1]">
                        <div
                          className={`h-full rounded-full ${
                            q.type === "POLL"
                              ? "bg-[#1677D2]"
                              : q.correctPct >= 70
                                ? "bg-[#059669]"
                                : q.correctPct >= 40
                                  ? "bg-[#D97706]"
                                  : "bg-[#DC2626]"
                          }`}
                          style={{ width: `${Math.max(4, q.type === "POLL" ? 100 : q.correctPct)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>
                          {q.correctCount} đúng · {q.wrongCount} sai / {q.totalAnswers} lượt
                        </span>
                        <span className="font-mono">TB {(q.avgResponseMs / 1000).toFixed(1)}s</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ==================== MÀN HÌNH CHIẾU SLIDE HOẶC MINI-GAME ==================== */
          <div className="flex-1 max-w-6xl w-full mx-auto flex flex-col lg:flex-row gap-4 min-h-0">
            <div className="flex-1 bg-white text-[#16365C] rounded-2xl border border-[#E5EAF1] p-6 sm:p-10 flex flex-col justify-between shadow-2xl overflow-y-auto">
              {!isQuiz ? (
                /* SLIDE KIẾN THỨC */
                <div className="space-y-6 my-auto">
                  <div className="space-y-2">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#EDF5FD] border border-[#C8E0F8] text-[#1677D2] text-xs font-bold uppercase tracking-wide">
                      Slide {curIdx + 1} / {totalSlides} · Bài giảng thông minh
                    </span>
                    <h1 className="text-2xl sm:text-4xl font-extrabold text-[#16365C] leading-tight">
                      {slide?.title}
                    </h1>
                    {slide?.subtitle && <p className="text-base sm:text-lg text-slate-500 font-medium">{slide.subtitle}</p>}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className={`${slide?.imageDataUrl ? "lg:col-span-7" : "lg:col-span-12"} space-y-3.5`}>
                      {(slide?.bulletPoints || []).map((pt: string, idx: number) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F8FAFD] border border-[#E5EAF1] text-base sm:text-xl text-[#16365C] leading-relaxed"
                        >
                          <span className="w-7 h-7 rounded-lg bg-[#1677D2] text-white text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span>{pt}</span>
                        </div>
                      ))}
                    </div>

                    {slide?.imageDataUrl && (
                      <div className="lg:col-span-5">
                        <img
                          src={slide.imageDataUrl}
                          alt={slide.title}
                          className="w-full max-h-72 object-contain rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] p-2"
                        />
                      </div>
                    )}
                  </div>

                  {slide?.exampleBox && (
                    <div className="p-4 sm:p-5 rounded-xl bg-[#EDF5FD] border border-[#C8E0F8] text-sm sm:text-lg text-[#16365C]">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#1677D2] mb-1">
                        Ví dụ minh họa / Trọng tâm ghi nhớ
                      </div>
                      <div className="font-medium leading-relaxed">{slide.exampleBox}</div>
                    </div>
                  )}
                </div>
              ) : (
                /* SLIDE MINI-GAME QUIZIZZ */
                <div className="space-y-6 my-auto">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#16365C] text-white text-xs font-bold">
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      {slide.type === "POLL"
                        ? "BÌNH CHỌN NHANH"
                        : slide.type === "QUIZ_TRUE_FALSE"
                          ? "MINI-GAME ĐÚNG / SAI"
                          : "MINI-GAME QUIZIZZ"}
                    </span>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#F5F7FB] border border-[#E5EAF1] text-xs font-bold text-[#16365C]">
                        <Users className="w-3.5 h-3.5 text-[#1677D2]" />
                        Đã trả lời: <span className="font-mono text-[#1677D2]">{liveStats.currentAnsweredCount}</span> /{" "}
                        {liveStats.totalClassStudents} HS
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] border text-sm font-extrabold font-mono ${
                          sess.question_state === "OPEN"
                            ? displaySeconds <= 5
                              ? "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
                              : "bg-[#EDF5FD] border-[#C8E0F8] text-[#1677D2]"
                            : sess.question_state === "REVEALED"
                              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#059669]"
                              : "bg-[#F5F7FB] border-[#E5EAF1] text-slate-600"
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        {sess.question_state === "OPEN"
                          ? `${displaySeconds}s`
                          : sess.question_state === "REVEALED"
                            ? "ĐÃ MỞ ĐÁP ÁN"
                            : `CHỜ MỞ (${slide.timeLimitSeconds || 20}s)`}
                      </span>
                    </div>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#16365C] leading-snug">
                    {slide.questionPrompt || slide.title}
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(slide.options || []).map((opt: string, idx: number) => {
                      const style = OPTION_STYLES[idx % OPTION_STYLES.length];
                      const dist = liveStats.optionDistribution?.find((d: any) => d.optionIndex === idx);
                      const isRevealed = sess.question_state === "REVEALED";
                      const isCorrectOpt = slide.type !== "POLL" && Number(slide.correctOptionIndex) === idx;
                      return (
                        <div
                          key={idx}
                          className={`p-4 sm:p-5 rounded-xl border transition-all space-y-2.5 ${
                            isRevealed
                              ? isCorrectOpt
                                ? "bg-[#ECFDF5] border-[#059669] ring-2 ring-[#059669]/25"
                                : "bg-[#F8FAFD] border-[#E5EAF1] opacity-75"
                              : `${style.soft}`
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <span
                                className={`w-9 h-9 rounded-[10px] ${
                                  isRevealed && isCorrectOpt ? "bg-[#059669]" : style.bg
                                } text-white font-extrabold text-base flex items-center justify-center shrink-0`}
                              >
                                {OPTION_LETTERS[idx]}
                              </span>
                              <span className="text-base sm:text-lg font-bold leading-snug pt-0.5">{opt}</span>
                            </div>
                            {isRevealed && isCorrectOpt && (
                              <CheckCircle2 className="w-6 h-6 text-[#059669] shrink-0" />
                            )}
                          </div>

                          {isRevealed && dist && (
                            <div className="space-y-1 pt-1">
                              <div className="flex items-center justify-between text-xs font-semibold">
                                <span>{dist.count} học sinh chọn</span>
                                <span className="font-mono">{dist.pct}%</span>
                              </div>
                              <div className="h-2 rounded-full bg-white border border-[#E5EAF1] overflow-hidden">
                                <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${dist.pct}%` }} />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {sess.question_state === "REVEALED" && slide.explanation && (
                    <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#065F46]">
                      <strong>Giải thích đáp án:</strong> {slide.explanation}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Cột phụ bên phải: Giáo trình GV hoặc BXH trực tiếp */}
            {(showNotes || showLeaderboardDrawer) && (
              <div className="w-full lg:w-80 bg-[#16365C] border border-white/15 rounded-2xl p-4 flex flex-col gap-4 shrink-0 overflow-y-auto">
                {showNotes && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#93C5FD] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      Ghi chú giáo trình (Chỉ GV thấy)
                    </div>
                    <div className="p-3 rounded-xl bg-white/10 text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {slide?.teacherNotes || "Chưa có ghi chú riêng cho slide này."}
                    </div>
                  </div>
                )}

                {showLeaderboardDrawer && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      Bảng xếp hạng trực tiếp
                    </div>
                    {leaderboard.length === 0 ? (
                      <div className="text-xs text-slate-300 py-3">Chưa có học sinh nào ghi điểm.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {leaderboard.slice(0, 8).map((st) => (
                          <div
                            key={st.studentId}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-white/10 text-xs"
                          >
                            <span className="truncate font-semibold">
                              <span className="font-mono text-amber-300 mr-1.5">#{st.rank}</span>
                              {st.studentName}
                            </span>
                            <span className="font-mono font-bold text-[#93C5FD] shrink-0">{st.totalPoints}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Presenter Controls */}
      {!isEnded && state && (
        <div className="px-4 sm:px-6 py-3 bg-[#16365C] border-t border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyAction || curIdx <= 0}
              onClick={() => void sendControl("SET_SLIDE", curIdx - 1)}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Slide trước
            </button>
            <span className="px-3 py-2 rounded-[10px] bg-white/10 font-mono text-xs font-bold">
              {curIdx + 1} / {totalSlides}
            </span>
            <button
              type="button"
              disabled={busyAction || curIdx >= totalSlides - 1}
              onClick={() => void sendControl("SET_SLIDE", curIdx + 1)}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Slide sau
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Thanh nhảy nhanh từng Slide & Câu hỏi Mini-game */}
          <div className="hidden md:flex items-center gap-1 overflow-x-auto max-w-md">
            {(state?.slidesOutline || []).map((s: any, idx: number) => {
              const isQuizItem = s.type !== "CONTENT";
              const active = idx === curIdx;
              return (
                <button
                  key={s.slideId}
                  type="button"
                  disabled={busyAction}
                  onClick={() => void sendControl("SET_SLIDE", idx)}
                  title={`${idx + 1}. ${s.title}`}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                    active
                      ? "bg-[#1677D2] border-[#60A5FA] text-white"
                      : isQuizItem
                        ? "bg-amber-400/20 border-amber-300/40 text-amber-200 hover:bg-amber-400/35"
                        : "bg-white/10 border-white/15 text-slate-200 hover:bg-white/20"
                  }`}
                >
                  {isQuizItem ? `⚡${idx + 1}` : idx + 1}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isQuiz && sess?.question_state === "IDLE" && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void sendControl("OPEN_QUESTION")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-extrabold cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Mở câu hỏi Mini-game ({slide?.timeLimitSeconds || 20}s)
              </button>
            )}

            {isQuiz && sess?.question_state === "OPEN" && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void sendControl("REVEAL_ANSWER")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                Khóa &amp; Hiện đáp án
              </button>
            )}

            <button
              type="button"
              disabled={busyAction}
              onClick={() => void sendControl("END_SESSION")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              <StopCircle className="w-4 h-4" />
              Kết thúc &amp; Tổng kết Game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
