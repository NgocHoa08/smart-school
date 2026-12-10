import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Radio,
  Sparkles,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import { api } from "../api/client";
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
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<string | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState(0);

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

  // Xóa phản hồi cục bộ khi giáo viên chuyển slide mới
  const currentSlideId = liveState?.currentSlide?.slideId || "";
  useEffect(() => {
    setLocalFeedback(null);
  }, [currentSlideId]);

  const handleSubmitOption = async (optionIdx: number) => {
    if (!activeSessionId || !currentSlideId || submittingAnswer) return;
    setSubmittingAnswer(true);
    try {
      const res = await api.request(`/lms/smart-lessons/sessions/${activeSessionId}/answer`, {
        method: "POST",
        body: JSON.stringify({
          slideId: currentSlideId,
          selectedOptionIndex: optionIdx,
        }),
      });
      setLocalFeedback(res?.feedback || "Đã gửi câu trả lời!");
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
  const slide = liveState?.currentSlide;
  const myResponse = liveState?.myCurrentResponse;
  const mySummary = liveState?.mySummary;
  const isQuiz = slide && slide.type !== "CONTENT";

  return (
    <div className="space-y-4 ths-view-enter">
      {/* Thanh chọn phiên LIVE nếu lớp đang phát */}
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
      )}

      {/* Khung xem đồng bộ Slide / Mini-game trên Điện thoại & Tablet */}
      {sess && slide ? (
        <div className="bg-white rounded-xl border border-[#E5EAF1] overflow-hidden shadow-[0_2px_10px_-2px_rgba(22,54,92,0.06)]">
          <div className="px-4 py-3 bg-[#F8FAFD] border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#16365C]">
              {sess.deck_title} ·{" "}
              <span className="text-[#1677D2] font-mono">
                Slide {Number(sess.current_slide_index) + 1}/{sess.total_slides}
              </span>
            </div>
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
          ) : !isQuiz ? (
            /* ĐỒNG BỘ SLIDE KIẾN THỨC */
            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-[#16365C]">{slide.title}</h2>
                {slide.subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1">{slide.subtitle}</p>}
              </div>

              {slide.imageDataUrl && (
                <img
                  src={slide.imageDataUrl}
                  alt={slide.title}
                  className="w-full max-h-60 object-contain rounded-xl border border-[#E5EAF1] bg-[#F8FAFD] p-2"
                />
              )}

              <div className="space-y-2.5">
                {(slide.bulletPoints || []).map((pt: string, idx: number) => (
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

              {slide.exampleBox && (
                <div className="p-3.5 rounded-xl bg-[#EDF5FD] border border-[#C8E0F8] text-xs sm:text-sm text-[#16365C]">
                  <div className="font-bold text-[#1677D2] mb-1">Ví dụ minh họa / Trọng tâm:</div>
                  <div>{slide.exampleBox}</div>
                </div>
              )}

              <div className="text-[11px] text-slate-500 text-center pt-1">
                Màn hình đang tự động đồng bộ theo bài giảng trên TV/Máy chiếu của giáo viên.
              </div>
            </div>
          ) : (
            /* MINI-GAME QUIZIZZ TRÊN ĐIỆN THOẠI / TABLET */
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#16365C] text-white text-xs font-bold">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  {slide.type === "POLL" ? "Bình chọn nhanh" : "Mini-game Quizizz"}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-extrabold font-mono ${
                    sess.question_state === "OPEN"
                      ? displaySeconds <= 5
                        ? "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
                        : "bg-[#EDF5FD] border-[#C8E0F8] text-[#1677D2]"
                      : "bg-[#F5F7FB] border-[#E5EAF1] text-slate-600"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {sess.question_state === "OPEN"
                    ? `${displaySeconds}s`
                    : sess.question_state === "REVEALED"
                      ? "Đã hiện đáp án"
                      : "Chờ GV mở câu hỏi"}
                </span>
              </div>

              <h3 className="text-base sm:text-xl font-extrabold text-[#16365C] leading-snug">
                {slide.questionPrompt || slide.title}
              </h3>

              {/* Phản hồi ngay khi HS đã gửi đáp án */}
              {(myResponse || localFeedback) && (
                <div
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                    myResponse
                      ? myResponse.is_correct
                        ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                        : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#EDF5FD] border-[#C8E0F8] text-[#16365C]"
                  }`}
                >
                  {myResponse ? (
                    myResponse.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    )
                  ) : (
                    <Sparkles className="w-5 h-5 text-[#1677D2] shrink-0" />
                  )}
                  <div className="flex-1">
                    {localFeedback ||
                      (myResponse.is_correct
                        ? `Chính xác! +${myResponse.points_earned} điểm · ${(myResponse.response_time_ms / 1000).toFixed(1)}s`
                        : "Chưa chính xác (0 điểm)")}
                  </div>
                  {myResponse && myResponse.streak_count >= 2 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold shrink-0">
                      <Flame className="w-3.5 h-3.5" /> x{myResponse.streak_count}
                    </span>
                  )}
                </div>
              )}

              {/* 4 Nút đáp án cảm ứng lớn chuẩn Quizizz */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(slide.options || []).map((opt: string, idx: number) => {
                  const isMine = myResponse && Number(myResponse.selected_option_index) === idx;
                  const isRevealed = sess.question_state === "REVEALED";
                  const isCorrect =
                    isRevealed && slide.type !== "POLL" && Number(slide.correctOptionIndex) === idx;
                  const disabled =
                    submittingAnswer || Boolean(myResponse) || sess.question_state !== "OPEN";

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={disabled}
                      onClick={() => void handleSubmitOption(idx)}
                      className={`min-h-[64px] p-4 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer disabled:cursor-not-allowed ${
                        isRevealed
                          ? isCorrect
                            ? "bg-[#059669] border-[#047857] text-white ring-2 ring-[#059669]/30"
                            : isMine
                              ? "bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]"
                              : "bg-[#F8FAFD] border-[#E5EAF1] text-slate-500 opacity-70"
                          : isMine
                            ? `${QUIZ_BTN_STYLES[idx % 4]} ring-2 ring-offset-2 ring-[#1677D2]`
                            : `${QUIZ_BTN_STYLES[idx % 4]} ${disabled ? "opacity-55" : ""}`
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

              {sess.question_state === "REVEALED" && slide.explanation && (
                <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs sm:text-sm text-[#065F46]">
                  <strong>Giải thích đáp án:</strong> {slide.explanation}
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
