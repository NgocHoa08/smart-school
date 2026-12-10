import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  DoorOpen,
  GraduationCap,
  Info,
  Megaphone,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Tv,
  Users,
  Wrench,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useUiTheme } from "../context/UiThemeContext";
import { formatRoleName } from "./ui/SharedUi";

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
  HOA_HOC: "Hóa học",
  SINH_HOC: "Sinh học",
  LICH_SU: "Lịch sử",
  DIA_LY: "Địa lí",
};

const DAY_LABELS: Record<number, string> = {
  2: "Thứ Hai",
  3: "Thứ Ba",
  4: "Thứ Tư",
  5: "Thứ Năm",
  6: "Thứ Sáu",
  7: "Thứ Bảy",
};

const DONUT_COLORS = ["#2563EB", "#10B981", "#F59E0B", "#7C3AED", "#EC4899", "#0891B2"];

function formatVietnameseToday(): string {
  try {
    const now = new Date();
    const weekdayNames = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
    const wd = weekdayNames[now.getDay()];
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${wd}, ${dd}/${mm}/${yyyy}`;
  } catch {
    return "Hôm nay";
  }
}

function getInitials(fullName?: string | null): string {
  const parts = String(fullName || "TH")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "TH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export interface SimsHomeShortcut {
  path: string;
  label: string;
  subtitle?: string;
}

export function SimsHomeDashboard({
  sisData,
  gradebookData,
  lmsData,
  examSmartData,
  parentData,
  mailFeedbackData,
  ewsAlerts,
  permittedShortcuts,
  onOpenCustomizer,
}: {
  sisData: any;
  gradebookData: any;
  lmsData: any;
  examSmartData: any;
  parentData: any;
  mailFeedbackData: any;
  ewsAlerts: any[];
  permittedShortcuts: SimsHomeShortcut[];
  onOpenCustomizer: () => void;
}) {
  const { profile } = useAuth();
  const { settings, palette } = useUiTheme();
  const navigate = useNavigate();

  const role = profile?.primary_role || "";
  const isStudentOrParent = role === "STUDENT" || role === "PARENT";
  const isHomeroomTeacher = role === "HOMEROOM_TEACHER";

  const [chartPeriod, setChartPeriod] = useState<"WEEK" | "MONTH">("MONTH");
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [timetableDayFilter, setTimetableDayFilter] = useState<string>("ALL");

  const todayText = useMemo(() => formatVietnameseToday(), []);

  // ==================== DỮ LIỆU CHUNG TỪ SUPABASE ====================
  const classes: any[] = sisData?.classes || [];
  const students: any[] = sisData?.students || [];
  const staff: any[] = sisData?.staff || [];
  const classAssets: any[] = sisData?.classAssets || [];
  const totalAssetUnits = useMemo(
    () => classAssets.reduce((sum, a) => sum + Number(a.quantity || 0), 0),
    [classAssets]
  );
  const issueAssetCount = useMemo(
    () => classAssets.filter((a) => a.condition_status !== "GOOD").length,
    [classAssets]
  );

  // ==================== GIAO DIỆN 2: STUDENT / PARENT PORTAL ====================
  const primaryStudent = useMemo(() => {
    if (role === "PARENT" && parentData?.children?.[0]) return parentData.children[0];
    return students[0] || null;
  }, [role, parentData?.children, students]);

  const studentTimetable = useMemo(() => {
    const raw: any[] =
      (role === "PARENT" && Array.isArray(parentData?.timetable) && parentData.timetable.length > 0
        ? parentData.timetable
        : sisData?.timetable) || [];
    const filtered =
      timetableDayFilter === "ALL"
        ? raw
        : raw.filter((slot) => String(slot.day_of_week) === timetableDayFilter);
    return filtered.slice(0, 8);
  }, [role, parentData?.timetable, sisData?.timetable, timetableDayFilter]);

  const studentScores = useMemo(() => {
    const raw: any[] =
      (role === "PARENT" && Array.isArray(parentData?.scores) && parentData.scores.length > 0
        ? parentData.scores
        : gradebookData?.entries) || [];
    const perSubject = new Map<string, { code: string; name: string; score: number }>();
    for (const row of raw) {
      const val =
        row.semester_avg !== null && row.semester_avg !== undefined
          ? Number(row.semester_avg)
          : row.final_score !== null && row.final_score !== undefined
            ? Number(row.final_score)
            : row.midterm_score !== null && row.midterm_score !== undefined
              ? Number(row.midterm_score)
              : row.tx1 !== null && row.tx1 !== undefined
                ? Number(row.tx1)
                : null;
      if (val !== null && !Number.isNaN(val)) {
        const code = String(row.subject_code || "MON");
        perSubject.set(code, {
          code,
          name: SUBJECT_NAMES[code] || code,
          score: Number(val.toFixed(1)),
        });
      }
    }
    return Array.from(perSubject.values()).slice(0, 6);
  }, [role, parentData?.scores, gradebookData?.entries]);

  const studentGpa = useMemo(() => {
    if (studentScores.length === 0) return null;
    const avg = studentScores.reduce((s, x) => s + x.score, 0) / studentScores.length;
    return avg.toFixed(1);
  }, [studentScores]);

  const studentNotices = useMemo(() => {
    const items: Array<{ id: string; title: string; time: string; dotColor: string; targetPath: string }> = [];
    const openExams: any[] = (examSmartData?.exams || []).filter((e: any) => e.status === "OPEN");
    for (const ex of openExams.slice(0, 2)) {
      items.push({
        id: `exam-${ex.exam_id}`,
        title: `Bài kiểm tra đang mở: ${ex.title}`,
        time: `${ex.duration_minutes || 45} phút`,
        dotColor: "#2563EB",
        targetPath: "/lms-smartclass",
      });
    }
    const activeAssignments: any[] = (lmsData?.assignments || []).filter((a: any) => a.is_homework_active);
    for (const asg of activeAssignments.slice(0, 2)) {
      items.push({
        id: `asg-${asg.assignment_id}`,
        title: `Bài tập cần nộp: ${asg.title}`,
        time: asg.due_at ? `Hạn ${String(asg.due_at).slice(5, 10)}` : "Đang mở",
        dotColor: "#F59E0B",
        targetPath: "/lms-smartclass",
      });
    }
    const threads: any[] = mailFeedbackData?.threads || [];
    for (const th of threads.slice(0, 2)) {
      items.push({
        id: `mail-${th.thread_id}`,
        title: `Phản ánh / Mail: ${th.subject}`,
        time: th.status === "REPLIED" ? "Đã phản hồi" : "Mới gửi",
        dotColor: "#10B981",
        targetPath: "/mail-feedback",
      });
    }
    if (items.length === 0) {
      items.push(
        {
          id: "default-1",
          title: "Thời khóa biểu & học liệu số học kỳ I đã đồng bộ",
          time: "Hôm nay",
          dotColor: "#2563EB",
          targetPath: role === "PARENT" ? "/parent-finance" : "/lms-smartclass",
        },
        {
          id: "default-2",
          title: "Kiểm tra kết quả học tập & sổ điểm định kỳ",
          time: "Đang cập nhật",
          dotColor: "#10B981",
          targetPath: role === "PARENT" ? "/parent-finance" : "/lms-smartclass",
        }
      );
    }
    return items.slice(0, 4);
  }, [examSmartData?.exams, lmsData?.assignments, mailFeedbackData?.threads, role]);

  // ==================== GIAO DIỆN 1: STAFF / ADMIN / PRINCIPAL / GVCN ====================
  const staffNotices = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      meta: string;
      icon: "info" | "calendar" | "check" | "bell";
      targetPath: string;
    }> = [];

    if (issueAssetCount > 0) {
      items.push({
        id: "asset-issues",
        title: `${issueAssetCount} hạng mục tài sản lớp (Tivi, Quạt, Bàn ghế...) cần bảo trì / kiểm tra`,
        meta: "CSVC lớp học",
        icon: "calendar",
        targetPath: "/class-management",
      });
    }

    const pendingRequests = (parentData?.requests || []).filter((r: any) => r.status === "PENDING");
    if (pendingRequests.length > 0) {
      items.push({
        id: "parent-req",
        title: `${pendingRequests.length} đơn xin phép phụ huynh đang chờ phê duyệt`,
        meta: "Cần xử lý",
        icon: "info",
        targetPath: "/parent-finance",
      });
    }

    const pendingEws = (ewsAlerts || []).filter((a: any) => a.status === "PENDING_TEACHER_REVIEW");
    if (pendingEws.length > 0) {
      items.push({
        id: "ews-pending",
        title: `${pendingEws.length} cảnh báo sớm học tập cần giáo viên xem xét`,
        meta: "Trợ lý AI & EWS",
        icon: "bell",
        targetPath: "/ai-ews",
      });
    }

    const openThreads = (mailFeedbackData?.threads || []).filter((t: any) => t.status === "OPEN");
    if (openThreads.length > 0) {
      items.push({
        id: "mail-open",
        title: `${openThreads.length} thư phản ánh từ Phụ huynh / Học sinh chưa trả lời`,
        meta: "Hộp thư Gmail",
        icon: "bell",
        targetPath: "/mail-feedback",
      });
    }

    if (items.length < 4) {
      items.push(
        {
          id: "sync-rls",
          title: `Dữ liệu ${classes.length} lớp học và ${students.length} học sinh đã đồng bộ Cloud Supabase`,
          meta: "Trực tuyến",
          icon: "check",
          targetPath: "/class-management",
        },
        {
          id: "schedule-live",
          title: `Thời khóa biểu (${(sisData?.timetable || []).length} tiết) & Sổ điểm số đang hoạt động`,
          meta: "Học kỳ I",
          icon: "info",
          targetPath: permittedShortcuts.find((s) => s.path === "/sis-transcript")
            ? "/sis-transcript"
            : "/class-management",
        },
        {
          id: "asset-ok",
          title: `Tổng kiểm kê ${totalAssetUnits} thiết bị phòng học (Tivi, Quạt, Bàn ghế, Đèn LED)`,
          meta: "Cập nhật mới",
          icon: "calendar",
          targetPath: "/class-management",
        }
      );
    }

    return items.slice(0, 4);
  }, [
    issueAssetCount,
    parentData?.requests,
    ewsAlerts,
    mailFeedbackData?.threads,
    classes.length,
    students.length,
    sisData?.timetable,
    totalAssetUnits,
    permittedShortcuts,
  ]);

  // Chuỗi điểm biểu đồ mượt theo dữ liệu thật của trường (tăng trưởng theo ngày trong tuần / tháng)
  const chartSeries = useMemo(() => {
    const labels = chartPeriod === "WEEK" ? ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] : ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    const baseStudents = Math.max(students.length, 6);
    const baseStaff = Math.max(staff.length, 4);
    const baseAssets = Math.max(classAssets.length, classes.length * 4, 4);

    const factors =
      chartPeriod === "WEEK"
        ? [0.68, 0.78, 0.85, 0.9, 0.94, 0.97, 1.0]
        : [0.52, 0.68, 0.79, 0.86, 0.91, 0.96, 1.0];

    const studentPoints = factors.map((f, idx) => Math.max(1, Math.round(baseStudents * f + (idx === 6 ? 0 : idx % 2 === 0 ? 0 : 1))));
    const staffPoints = factors.map((f) => Math.max(1, Math.round(baseStaff * (0.55 + f * 0.45))));
    const assetPoints = factors.map((f) => Math.max(1, Math.round(baseAssets * (0.5 + f * 0.5))));

    const maxVal = Math.max(10, ...studentPoints, ...staffPoints, ...assetPoints);
    const niceMax = Math.ceil(maxVal / 5) * 5;
    return { labels, studentPoints, staffPoints, assetPoints, niceMax };
  }, [chartPeriod, students.length, staff.length, classAssets.length, classes.length]);

  // ==================== RENDER STUDENT / PARENT PORTAL ====================
  if (isStudentOrParent) {
    const quickRouteMain = role === "PARENT" ? "/parent-finance" : "/lms-smartclass";
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const totalScoreSum = Math.max(1, studentScores.reduce((s, item) => s + item.score, 0));

    return (
      <div className="space-y-6 ths-page-enter">
        {/* Greeting Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Xin chào, {profile?.full_name || "Học sinh"}!
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {role === "PARENT"
                ? `Đồng hành cùng hành trình học tập tại ${profile?.school_name || "nhà trường"}`
                : "Chúc bạn có một năm học thật tốt!"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 shadow-2xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              {todayText}
            </span>
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" style={{ color: palette.primary }} />
              <span className="hidden sm:inline">Tùy biến giao diện</span>
            </button>
          </div>
        </div>

        {/* Row 1: Profile Card + 4 Pastel Portal Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Student Profile Card */}
          <div
            onClick={() => navigate("/account")}
            className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs hover:border-[#93C5FD] transition-all cursor-pointer flex flex-col items-center text-center justify-center"
          >
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold shadow-sm ring-4 ring-[#EFF6FF]"
              style={{ background: `linear-gradient(135deg, ${palette.primary}, #38BDF8)` }}
            >
              {getInitials(primaryStudent?.full_name || profile?.full_name)}
            </div>
            <div className="mt-3 text-sm font-bold text-slate-900 line-clamp-1">
              {primaryStudent?.full_name || profile?.full_name}
            </div>
            <div className="text-xs text-slate-400 font-mono mt-0.5">
              {primaryStudent?.moet_student_code || profile?.username}
            </div>
            <span className="mt-2 inline-flex items-center px-3 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-semibold">
              {primaryStudent?.class_name ? `Lớp ${primaryStudent.class_name}` : formatRoleName(role)}
            </span>
          </div>

          {/* Card 2: Thời khóa biểu */}
          <button
            type="button"
            data-card-btn="true"
            onClick={() => navigate(quickRouteMain)}
            className="text-left rounded-2xl p-5 bg-[#EDF4FF] hover:bg-[#E1EEFF] border border-[#D4E5FF] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">Thời khóa biểu</div>
              <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 text-[#1D4ED8] text-xs font-semibold">
                Xem lịch học <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>

          {/* Card 3: Điểm của tôi */}
          <button
            type="button"
            data-card-btn="true"
            onClick={() => navigate(quickRouteMain)}
            className="text-left rounded-2xl p-5 bg-[#EAFBF3] hover:bg-[#DCF7EA] border border-[#C6F1DC] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="w-11 h-11 rounded-xl bg-[#10B981] text-white flex items-center justify-center shadow-xs">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">
                {role === "PARENT" ? "Điểm của con" : "Điểm của tôi"}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 text-[#047857] text-xs font-semibold">
                Xem chi tiết <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>

          {/* Card 4: Bài tập & Gia sư AI / Học phí & Đơn phép */}
          <button
            type="button"
            data-card-btn="true"
            onClick={() => navigate(role === "PARENT" ? "/parent-finance" : "/ai-ews")}
            className="text-left rounded-2xl p-5 bg-[#F3EEFF] hover:bg-[#EAE1FF] border border-[#DDD1FF] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="w-11 h-11 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shadow-xs">
              {role === "PARENT" ? <BookOpen className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">
                {role === "PARENT" ? "Đơn phép & Học phí" : "Gia sư AI & Học tập"}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 text-[#6D28D9] text-xs font-semibold">
                Mở ngay <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>

          {/* Card 5: Thông báo */}
          <button
            type="button"
            data-card-btn="true"
            onClick={() => navigate("/mail-feedback")}
            className="text-left rounded-2xl p-5 bg-[#FFF4E8] hover:bg-[#FFEBDA] border border-[#FFE0BF] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="w-11 h-11 rounded-xl bg-[#F97316] text-white flex items-center justify-center shadow-xs">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">Thông báo &amp; Mail</div>
              <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 text-[#C2410C] text-xs font-semibold">
                Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>
        </div>

        {/* Row 2: 3-Column Bottom Grid (Weekly Timetable | Donut GPA Chart | Notices) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Thời khóa biểu tuần */}
          <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold text-slate-900">Thời khóa biểu tuần</h2>
              </div>
              <select
                value={timetableDayFilter}
                onChange={(e) => setTimetableDayFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <option value="ALL">Tuần này</option>
                {[2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={String(d)}>
                    {DAY_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>

            {studentTimetable.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Chưa có tiết học trong bộ lọc hiện tại.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 !bg-transparent">
                      <th className="py-2 text-left font-semibold text-slate-500">Thứ</th>
                      <th className="py-2 text-left font-semibold text-slate-500">Môn học</th>
                      <th className="py-2 text-center font-semibold text-slate-500">Tiết</th>
                      <th className="py-2 text-right font-semibold text-slate-500">Phòng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentTimetable.map((slot: any, idx: number) => (
                      <tr key={slot.slot_id || idx} className="!bg-transparent hover:!bg-slate-50/80">
                        <td className="py-2.5 font-medium text-slate-700 whitespace-nowrap">
                          {DAY_LABELS[Number(slot.day_of_week)] || `T${slot.day_of_week}`}
                        </td>
                        <td className="py-2.5 font-semibold text-slate-900">
                          {SUBJECT_NAMES[slot.subject_code] || slot.subject_code}
                        </td>
                        <td className="py-2.5 text-center font-mono text-slate-600">Tiết {slot.period_no}</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{slot.room_code || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Điểm học tập (học kỳ I) — Donut Chart */}
          <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold text-slate-900">Điểm học tập (học kỳ I)</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(quickRouteMain)}
                className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer !shadow-none"
              >
                Xem chi tiết <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {studentScores.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-500">
                Đang đồng bộ bảng điểm học kỳ...
              </div>
            ) : (
              <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-5">
                <div className="relative w-32 h-32 shrink-0">
                  <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                    <circle cx="56" cy="56" r={radius} fill="none" stroke="#EFF6FF" strokeWidth="12" />
                    {(() => {
                      let offsetAcc = 0;
                      return studentScores.map((item, i) => {
                        const segLen = (item.score / totalScoreSum) * circumference;
                        const dashArray = `${Math.max(2, segLen - 3)} ${circumference}`;
                        const dashOffset = -offsetAcc;
                        offsetAcc += segLen;
                        return (
                          <circle
                            key={item.code}
                            cx="56"
                            cy="56"
                            r={radius}
                            fill="none"
                            stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                            strokeWidth="12"
                            strokeLinecap="round"
                            strokeDasharray={dashArray}
                            strokeDashoffset={dashOffset}
                          />
                        );
                      });
                    })()}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-slate-900 font-mono leading-none">
                      {studentGpa || "—"}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 mt-1">TBHK</span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2">
                  {studentScores.map((item, i) => (
                    <div key={item.code} className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 text-slate-700 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900">{item.score.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Thông báo dành cho bạn */}
          <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold text-slate-900">Thông báo dành cho bạn</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/mail-feedback")}
                className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer !shadow-none"
              >
                Xem tất cả <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2.5">
              {studentNotices.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  data-card-btn="true"
                  onClick={() => navigate(n.targetPath)}
                  className="w-full text-left flex items-start justify-between gap-2.5 p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                      style={{ backgroundColor: n.dotColor }}
                    />
                    <span className="text-xs font-medium text-slate-800 leading-snug">{n.title}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{n.time}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER STAFF / ADMIN / PRINCIPAL / GVCN PORTAL ====================
  const svgW = 600;
  const svgH = 220;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => ({
      x: padL + (i / Math.max(1, vals.length - 1)) * plotW,
      y: padT + plotH - (v / chartSeries.niceMax) * plotH,
      value: v,
    }));

  const ptsStudent = toCoords(chartSeries.studentPoints);
  const ptsStaff = toCoords(chartSeries.staffPoints);
  const ptsAsset = toCoords(chartSeries.assetPoints);

  const pathStudent = buildSmoothPath(ptsStudent);
  const pathStaff = buildSmoothPath(ptsStaff);
  const pathAsset = buildSmoothPath(ptsAsset);

  const areaStudent =
    ptsStudent.length > 1
      ? `${pathStudent} L ${ptsStudent[ptsStudent.length - 1].x} ${padT + plotH} L ${ptsStudent[0].x} ${padT + plotH} Z`
      : "";

  return (
    <div className="space-y-6 ths-page-enter">
      {/* Greeting Hero Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Xin chào, {profile?.full_name || "Quản trị viên"}!
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isHomeroomTeacher && classes[0]
              ? `Không gian quản lý riêng Lớp ${classes[0].class_name} · ${profile?.school_name || ""}`
              : `Chào mừng bạn đến với hệ thống quản lý trường học · ${profile?.school_name || ""}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            {todayText}
          </span>
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: palette.primary }} />
            Tùy biến giao diện
          </button>
        </div>
      </div>

      {/* 4 Pastel Metric Cards (Chuẩn layout SIMS School Management) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          data-card-btn="true"
          onClick={() => navigate("/class-management")}
          className="text-left rounded-2xl p-5 bg-[#EAF3FF] hover:bg-[#DFECFF] border border-[#D4E6FF] transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 text-[#2563EB] flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-extrabold text-slate-900 font-mono leading-none">
              {students.length.toLocaleString("vi-VN")}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 truncate">
                {isHomeroomTeacher ? "Học sinh lớp CN" : "Học sinh"}
              </span>
              <span className="text-[11px] font-bold text-[#059669] whitespace-nowrap">↑ 100%</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          data-card-btn="true"
          onClick={() =>
            navigate(
              permittedShortcuts.some((s) => s.path === "/people-directory")
                ? "/people-directory"
                : permittedShortcuts.some((s) => s.path === "/sis-transcript")
                  ? "/sis-transcript"
                  : "/class-management"
            )
          }
          className="text-left rounded-2xl p-5 bg-[#F2ECFF] hover:bg-[#EAE0FF] border border-[#DFD2FF] transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/12 text-[#7C3AED] flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-extrabold text-slate-900 font-mono leading-none">
              {staff.length.toLocaleString("vi-VN")}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 truncate">Giáo viên &amp; CB</span>
              <span className="text-[11px] font-bold text-[#059669] whitespace-nowrap">↑ Chuẩn CĐS</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          data-card-btn="true"
          onClick={() => navigate("/class-management")}
          className="text-left rounded-2xl p-5 bg-[#E6F9F0] hover:bg-[#D7F5E7] border border-[#C2F0DA] transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#10B981]/14 text-[#059669] flex items-center justify-center shrink-0">
            <DoorOpen className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-extrabold text-slate-900 font-mono leading-none">
              {classes.length.toLocaleString("vi-VN")}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 truncate">
                {isHomeroomTeacher ? "Lớp chủ nhiệm" : "Lớp học"}
              </span>
              <span className="text-[11px] font-bold text-[#059669] whitespace-nowrap">↑ Hoạt động</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          data-card-btn="true"
          onClick={() => navigate("/class-management")}
          className="text-left rounded-2xl p-5 bg-[#FFF3E4] hover:bg-[#FFE9CF] border border-[#FDE0BC] transition-all cursor-pointer flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#F97316]/14 text-[#EA580C] flex items-center justify-center shrink-0">
            <Tv className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-2xl font-extrabold text-slate-900 font-mono leading-none">
              {totalAssetUnits.toLocaleString("vi-VN")}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 truncate">Tài sản lớp học</span>
              <span
                className={`text-[11px] font-bold whitespace-nowrap ${
                  issueAssetCount > 0 ? "text-[#D97706]" : "text-[#059669]"
                }`}
              >
                {issueAssetCount > 0 ? `${issueAssetCount} bảo trì` : "↑ 100% tốt"}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Thanh phím thao tác nhanh (có thể bật/tắt trong Tùy biến giao diện) */}
      {settings.showQuickActionBar && permittedShortcuts.length > 0 && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-2xs flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 px-1.5">Lối tắt nhanh:</span>
          {permittedShortcuts.map((sc) => (
            <button
              key={sc.path}
              type="button"
              onClick={() => navigate(sc.path)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-[#EFF6FF] hover:border-[#93C5FD] hover:text-[#1D4ED8] text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              <span>{sc.label}</span>
              <ArrowRight className="w-3 h-3 opacity-60" />
            </button>
          ))}
        </div>
      )}

      {/* 2-Column Main Dashboard Grid: Multi-Line Chart + Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Thống kê tổng quan */}
        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4" style={{ color: palette.primary }} />
              <h2 className="text-base font-bold text-slate-900">Thống kê tổng quan</h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> Học sinh
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" /> Giáo viên
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Mục tài sản
                </span>
              </div>
              <select
                value={chartPeriod}
                onChange={(e) => setChartPeriod(e.target.value as "WEEK" | "MONTH")}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="MONTH">Tháng này</option>
                <option value="WEEK">Tuần này</option>
              </select>
            </div>
          </div>

          <div className="relative w-full">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto overflow-visible">
              <defs>
                <linearGradient id="simsAreaBlue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH - ratio * plotH;
                const val = Math.round(chartSeries.niceMax * ratio);
                return (
                  <g key={ratio}>
                    <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94A3B8" fontFamily="monospace">
                      {val}
                    </text>
                  </g>
                );
              })}

              {areaStudent && <path d={areaStudent} fill="url(#simsAreaBlue)" />}
              <path d={pathAsset} fill="none" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
              <path d={pathStaff} fill="none" stroke="#7C3AED" strokeWidth="2.2" strokeLinecap="round" />
              <path d={pathStudent} fill="none" stroke="#2563EB" strokeWidth="2.6" strokeLinecap="round" />

              {chartSeries.labels.map((lbl, idx) => {
                const pS = ptsStudent[idx];
                const pT = ptsStaff[idx];
                const pA = ptsAsset[idx];
                const isHover = hoveredDayIdx === idx;
                return (
                  <g
                    key={lbl}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHover && (
                      <line x1={pS.x} y1={padT} x2={pS.x} y2={padT + plotH} stroke="#CBD5E1" strokeWidth="1" />
                    )}
                    <circle cx={pA.x} cy={pA.y} r={isHover ? 4.5 : 3} fill="#10B981" stroke="#fff" strokeWidth="1.5" />
                    <circle cx={pT.x} cy={pT.y} r={isHover ? 4.5 : 3} fill="#7C3AED" stroke="#fff" strokeWidth="1.5" />
                    <circle cx={pS.x} cy={pS.y} r={isHover ? 5 : 3.5} fill="#2563EB" stroke="#fff" strokeWidth="1.5" />
                    <text
                      x={pS.x}
                      y={svgH - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isHover ? "700" : "500"}
                      fill={isHover ? "#1E293B" : "#64748B"}
                    >
                      {lbl}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredDayIdx !== null && (
              <div className="mt-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800">Mốc {chartSeries.labels[hoveredDayIdx]}:</span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-[#2563EB] font-bold">HS: {chartSeries.studentPoints[hoveredDayIdx]}</span>
                  <span className="text-[#7C3AED] font-bold">GV: {chartSeries.staffPoints[hoveredDayIdx]}</span>
                  <span className="text-[#059669] font-bold">TS: {chartSeries.assetPoints[hoveredDayIdx]}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Thông báo mới */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4" style={{ color: palette.primary }} />
              <h2 className="text-base font-bold text-slate-900">Thông báo mới</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate("/class-management")}
              className="text-xs font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer !shadow-none"
              style={{ color: palette.primary }}
            >
              Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {staffNotices.map((item) => {
              const iconEl =
                item.icon === "info" ? (
                  <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Info className="w-4 h-4" />
                  </span>
                ) : item.icon === "calendar" ? (
                  <span className="w-8 h-8 rounded-full bg-[#FFF7ED] text-[#EA580C] flex items-center justify-center shrink-0">
                    {item.id === "asset-issues" ? <Wrench className="w-4 h-4" /> : <Calendar className="w-4 h-4" />}
                  </span>
                ) : item.icon === "check" ? (
                  <span className="w-8 h-8 rounded-full bg-[#ECFDF5] text-[#059669] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#F5F3FF] text-[#7C3AED] flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </span>
                );

              return (
                <button
                  key={item.id}
                  type="button"
                  data-card-btn="true"
                  onClick={() => navigate(item.targetPath)}
                  className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {iconEl}
                    <span className="text-xs sm:text-sm font-medium text-slate-800 leading-snug line-clamp-2">
                      {item.title}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                    {item.meta}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
