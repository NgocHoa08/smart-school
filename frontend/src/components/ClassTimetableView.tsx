import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  CalendarDays,
  Clock,
  LayoutGrid,
  ListFilter,
  MapPin,
  Pencil,
  Play,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { FilterBar, matchesVietnameseSearch, SectionCard, StatusBadge } from "./ui/SharedUi";

export const TIMETABLE_SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
  HOA_HOC: "Hóa học",
  SINH_HOC: "Sinh học",
  LICH_SU: "Lịch sử & Địa lí",
  GDTC: "Giáo dục thể chất",
  SHL_HDTN: "Chào cờ / Sinh hoạt & HĐTN",
};

const SUBJECT_PILL_STYLES: Record<string, string> = {
  TOAN: "bg-[#EDF5FD] text-[#1677D2] border-[#C8E0F8]",
  NGU_VAN: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
  TIN_AI: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
  TIENG_ANH: "bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]",
  VAT_LY: "bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]",
  HOA_HOC: "bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8]",
  SINH_HOC: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
  LICH_SU: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
  GDTC: "bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]",
  SHL_HDTN: "bg-[#F5F7FB] text-[#16365C] border-[#E5EAF1]",
};

const SUBJECT_ACCENT_HEX: Record<string, string> = {
  TOAN: "#1677D2",
  NGU_VAN: "#D97706",
  TIN_AI: "#059669",
  TIENG_ANH: "#4F46E5",
  VAT_LY: "#0891B2",
  HOA_HOC: "#DB2777",
  SINH_HOC: "#10B981",
  LICH_SU: "#B45309",
  GDTC: "#16A34A",
  SHL_HDTN: "#16365C",
};

export const DAY_OF_WEEK_LABELS: Array<{ day: number; label: string; shortLabel: string }> = [
  { day: 2, label: "Thứ Hai", shortLabel: "T2" },
  { day: 3, label: "Thứ Ba", shortLabel: "T3" },
  { day: 4, label: "Thứ Tư", shortLabel: "T4" },
  { day: 5, label: "Thứ Năm", shortLabel: "T5" },
  { day: 6, label: "Thứ Sáu", shortLabel: "T6" },
  { day: 7, label: "Thứ Bảy", shortLabel: "T7" },
];

export const PERIOD_META: Array<{ period: number; session: "MORNING" | "AFTERNOON"; timeRange: string }> = [
  { period: 1, session: "MORNING", timeRange: "07:15 – 08:00" },
  { period: 2, session: "MORNING", timeRange: "08:05 – 08:50" },
  { period: 3, session: "MORNING", timeRange: "09:05 – 09:50" },
  { period: 4, session: "MORNING", timeRange: "09:55 – 10:40" },
  { period: 5, session: "MORNING", timeRange: "10:45 – 11:30" },
  { period: 6, session: "AFTERNOON", timeRange: "13:30 – 14:15" },
  { period: 7, session: "AFTERNOON", timeRange: "14:20 – 15:05" },
  { period: 8, session: "AFTERNOON", timeRange: "15:20 – 16:05" },
];

function getCurrentVnDayOfWeek(): number {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  if (jsDay === 0) return 2; // Chủ nhật xem trước lịch Thứ Hai
  return jsDay + 1; // Mon(1) -> 2, Tue(2) -> 3 ... Sat(6) -> 7
}

function getPeriodTimeLabel(periodNo: number): string {
  const found = PERIOD_META.find((p) => p.period === Number(periodNo));
  if (found) return found.timeRange;
  return Number(periodNo) <= 5 ? "Buổi sáng" : "Buổi chiều";
}

export interface ClassTimetableViewProps {
  /** Dữ liệu học vụ chung từ /sis/overview (cho Học sinh, Giáo viên, Giáo vụ, BGH) */
  sisData?: any;
  /** Chế độ Cổng Phụ huynh: truyền hồ sơ con đang chọn và danh sách tiết học từ /portals/parent/overview */
  parentChild?: any;
  parentChildrenList?: any[];
  onSelectParentChild?: (studentId: string) => void;
  parentTimetable?: any[];
  onRequestLeaveForChild?: () => void;
  /** Cho phép chỉnh sửa lịch học (Giáo viên, Tổ trưởng, Giáo vụ, BGH) */
  canEdit?: boolean;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}

export function ClassTimetableView({
  sisData,
  parentChild,
  parentChildrenList = [],
  onSelectParentChild,
  parentTimetable,
  onRequestLeaveForChild,
  canEdit = false,
  onRefresh,
  notify,
}: ClassTimetableViewProps) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const role = profile?.primary_role || "STUDENT";
  const [smartDecks, setSmartDecks] = useState<any[]>([]);
  const [smartActiveSessions, setSmartActiveSessions] = useState<any[]>([]);

  useEffect(() => {
    if (role === "PARENT") return;
    let cancelled = false;
    api
      .request("/lms/smart-lessons")
      .then((res) => {
        if (cancelled) return;
        setSmartDecks(res?.decks || []);
        setSmartActiveSessions(res?.activeSessions || []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [role]);

  const deckBySlotId = useMemo(() => {
    const m = new Map<string, any>();
    for (const d of smartDecks) {
      if (d.timetable_slot_id && !m.has(d.timetable_slot_id)) {
        m.set(d.timetable_slot_id, d);
      }
    }
    return m;
  }, [smartDecks]);

  const liveSessionBySlotId = useMemo(() => {
    const m = new Map<string, any>();
    for (const s of smartActiveSessions) {
      if (s.timetable_slot_id) m.set(s.timetable_slot_id, s);
    }
    return m;
  }, [smartActiveSessions]);
  const currentUserId = profile?.sub || "";
  const isStudent = role === "STUDENT";
  const isParentMode = role === "PARENT" || Boolean(parentTimetable && !sisData);

  const todayDow = useMemo(() => getCurrentVnDayOfWeek(), []);
  const isActualSunday = useMemo(() => new Date().getDay() === 0, []);

  const classesList: any[] = sisData?.classes || [];
  const staffTeachers = useMemo(() => {
    const list = (sisData?.staff || []).filter((s: any) =>
      ["PRINCIPAL", "VICE_PRINCIPAL", "HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(s.primary_role)
    );
    return list;
  }, [sisData?.staff]);

  const studentOwnRecord = isStudent ? sisData?.students?.[0] : null;
  const lockedClassId = isParentMode
    ? parentChild?.current_class_id || ""
    : isStudent
      ? studentOwnRecord?.current_class_id || classesList[0]?.class_id || ""
      : "";

  const [selectedClassId, setSelectedClassId] = useState<string>(lockedClassId);
  const [onlyMyTeachingSlots, setOnlyMyTeachingSlots] = useState(false);
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");

  const [search, setSearch] = useState("");
  const [filterDay, setFilterDay] = useState("ALL");
  const [filterSession, setFilterSession] = useState("ALL");
  const [filterSubject, setFilterSubject] = useState("ALL");

  // --- Optimistic 0ms CRUD State cho Giáo viên ---
  const [optimisticAddedSlots, setOptimisticAddedSlots] = useState<any[]>([]);
  const [optimisticEditedSlots, setOptimisticEditedSlots] = useState<Record<string, any>>({});
  const [optimisticDeletedSlotIds, setOptimisticDeletedSlotIds] = useState<Record<string, boolean>>({});

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<string | null>(null);

  const [slotDraft, setSlotDraft] = useState({
    classId: "",
    dayOfWeek: "2",
    periodNo: "1",
    subjectCode: "TOAN",
    teacherId: "",
    roomCode: "P.201-SMART",
    lessonNote: "",
  });

  // Chọn lớp mặc định thông minh theo phân công giảng dạy của giáo viên hoặc lớp của học sinh / con
  useEffect(() => {
    if (lockedClassId) {
      setSelectedClassId(lockedClassId);
      return;
    }
    if (!selectedClassId && classesList.length > 0) {
      const homeroomCls = classesList.find((c: any) => c.homeroom_teacher_id === currentUserId);
      const assignedClsId = (sisData?.teachingAssignments || []).find(
        (ta: any) => ta.teacher_id === currentUserId
      )?.class_id;
      setSelectedClassId(homeroomCls?.class_id || assignedClsId || classesList[0].class_id);
    }
  }, [lockedClassId, classesList, sisData?.teachingAssignments, currentUserId, selectedClassId]);

  const activeClassObj = useMemo(() => {
    if (isParentMode && parentChild) {
      return {
        class_id: parentChild.current_class_id,
        class_name: parentChild.class_name,
        room_code: parentChild.class_room_code || "P.201-SMART",
        homeroom_teacher_name: parentChild.homeroom_teacher_name || "GVCN lớp",
      };
    }
    return classesList.find((c: any) => c.class_id === selectedClassId) || classesList[0] || null;
  }, [isParentMode, parentChild, classesList, selectedClassId]);

  const rawTimetableSlots: any[] = isParentMode ? parentTimetable || [] : sisData?.timetable || [];

  const allMergedSlots = useMemo(() => {
    const existingKeys = new Set(
      rawTimetableSlots.map((s: any) => `${s.class_id}:${s.day_of_week}:${s.period_no}`)
    );
    const pendingAdds = optimisticAddedSlots.filter(
      (s) => !existingKeys.has(`${s.class_id}:${s.day_of_week}:${s.period_no}`)
    );
    return [...pendingAdds, ...rawTimetableSlots]
      .filter((s: any) => !optimisticDeletedSlotIds[s.slot_id])
      .map((s: any) => (optimisticEditedSlots[s.slot_id] ? { ...s, ...optimisticEditedSlots[s.slot_id] } : s))
      .sort((a: any, b: any) => Number(a.day_of_week) - Number(b.day_of_week) || Number(a.period_no) - Number(b.period_no));
  }, [rawTimetableSlots, optimisticAddedSlots, optimisticDeletedSlotIds, optimisticEditedSlots]);

  // Các tiết thuộc phạm vi đang chọn (theo Lớp hoặc Lịch dạy cá nhân của Giáo viên)
  const scopedSlots = useMemo(() => {
    return allMergedSlots.filter((s: any) => {
      if (onlyMyTeachingSlots && canEdit) {
        return s.teacher_id === currentUserId;
      }
      if (activeClassObj?.class_id && s.class_id !== activeClassObj.class_id) {
        return false;
      }
      return true;
    });
  }, [allMergedSlots, onlyMyTeachingSlots, canEdit, currentUserId, activeClassObj?.class_id]);

  const filteredSlots = useMemo(() => {
    return scopedSlots.filter((s: any) => {
      if (filterDay !== "ALL" && String(s.day_of_week) !== filterDay) return false;
      if (filterSession === "MORNING" && Number(s.period_no) > 5) return false;
      if (filterSession === "AFTERNOON" && Number(s.period_no) <= 5) return false;
      if (filterSubject !== "ALL" && s.subject_code !== filterSubject) return false;

      const dayLabel = DAY_OF_WEEK_LABELS.find((d) => d.day === Number(s.day_of_week))?.label || "";
      return matchesVietnameseSearch(
        [
          TIMETABLE_SUBJECT_NAMES[s.subject_code] || s.subject_code,
          s.teacher_name,
          s.room_code,
          s.class_name,
          s.lesson_note,
          dayLabel,
          `Tiết ${s.period_no}`,
        ],
        search
      );
    });
  }, [scopedSlots, filterDay, filterSession, filterSubject, search]);

  const todaySlots = useMemo(
    () => scopedSlots.filter((s: any) => Number(s.day_of_week) === todayDow),
    [scopedSlots, todayDow]
  );

  const slotGridMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of filteredSlots) {
      const key = `${s.day_of_week}:${s.period_no}`;
      if (!map.has(key)) {
        map.set(key, s);
      }
    }
    return map;
  }, [filteredSlots]);

  const visiblePeriods = useMemo(() => {
    const maxInClass = scopedSlots.reduce((mx, s) => Math.max(mx, Number(s.period_no) || 0), 5);
    const upper = Math.max(7, maxInClass);
    return PERIOD_META.filter((p) => {
      if (p.period > upper) return false;
      if (filterSession === "MORNING" && p.session !== "MORNING") return false;
      if (filterSession === "AFTERNOON" && p.session !== "AFTERNOON") return false;
      return true;
    });
  }, [scopedSlots, filterSession]);

  const getDefaultSubjectAndTeacher = (targetClassId: string) => {
    const myAssign = (sisData?.teachingAssignments || []).find(
      (ta: any) => ta.teacher_id === currentUserId && (!targetClassId || ta.class_id === targetClassId)
    );
    if (myAssign) {
      return { subjectCode: myAssign.subject_code, teacherId: currentUserId };
    }
    const anyClassAssign = (sisData?.teachingAssignments || []).find((ta: any) => ta.class_id === targetClassId);
    if (anyClassAssign) {
      return { subjectCode: anyClassAssign.subject_code, teacherId: anyClassAssign.teacher_id };
    }
    const isSelfTeachingRole = ["HEAD_OF_DEPT", "HOMEROOM_TEACHER", "SUBJECT_TEACHER"].includes(role);
    return {
      subjectCode: "TOAN",
      teacherId: isSelfTeachingRole ? currentUserId : staffTeachers[0]?.user_id || currentUserId,
    };
  };

  const openAddSlotModal = (presetDay?: number, presetPeriod?: number) => {
    const targetClsId = activeClassObj?.class_id || classesList[0]?.class_id || "";
    const targetCls = classesList.find((c: any) => c.class_id === targetClsId);
    const defaults = getDefaultSubjectAndTeacher(targetClsId);
    setEditingSlotId(null);
    setConfirmDeleteSlotId(null);
    setSlotDraft({
      classId: targetClsId,
      dayOfWeek: String(presetDay || (filterDay !== "ALL" ? Number(filterDay) : 2)),
      periodNo: String(presetPeriod || 5),
      subjectCode: defaults.subjectCode,
      teacherId: defaults.teacherId,
      roomCode: targetCls?.room_code || "P.201-SMART",
      lessonNote: "",
    });
    setShowAddForm(true);
  };

  const openEditSlotForm = (slot: any) => {
    setShowAddForm(false);
    setConfirmDeleteSlotId(null);
    setEditingSlotId(slot.slot_id);
    setSlotDraft({
      classId: slot.class_id,
      dayOfWeek: String(slot.day_of_week),
      periodNo: String(slot.period_no),
      subjectCode: slot.subject_code || "TOAN",
      teacherId: slot.teacher_id || currentUserId,
      roomCode: slot.room_code || "P.201-SMART",
      lessonNote: slot.lesson_note || "",
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const classId = slotDraft.classId || activeClassObj?.class_id;
    const dayOfWeek = Number(slotDraft.dayOfWeek);
    const periodNo = Number(slotDraft.periodNo);
    const subjectCode = slotDraft.subjectCode;
    const teacherId = slotDraft.teacherId || currentUserId;
    const roomCode = slotDraft.roomCode.trim() || "P.201-SMART";
    const lessonNote = slotDraft.lessonNote.trim();

    if (!classId) {
      notify("Vui lòng chọn lớp học cần xếp lịch.", true);
      return;
    }

    const clsObj = classesList.find((c: any) => c.class_id === classId);
    const teacherObj = staffTeachers.find((t: any) => t.user_id === teacherId);
    const teacherDisplayName =
      teacherObj?.full_name || (teacherId === currentUserId ? profile?.full_name : "Giáo viên bộ môn");
    const dayLabel = DAY_OF_WEEK_LABELS.find((d) => d.day === dayOfWeek)?.label || `Thứ ${dayOfWeek}`;

    // Kiểm tra nhanh trùng tiết ngay trên client trước khi gửi
    const duplicateInClass = allMergedSlots.find(
      (s: any) =>
        s.class_id === classId &&
        Number(s.day_of_week) === dayOfWeek &&
        Number(s.period_no) === periodNo &&
        s.slot_id !== editingSlotId
    );
    if (duplicateInClass) {
      notify(
        `Lớp ${clsObj?.class_name || ""} đã có môn ${TIMETABLE_SUBJECT_NAMES[duplicateInClass.subject_code] || duplicateInClass.subject_code} vào ${dayLabel} - Tiết ${periodNo}. Hãy bấm "Sửa" trên tiết đó hoặc chọn tiết khác.`,
        true
      );
      return;
    }

    if (editingSlotId) {
      const targetId = editingSlotId;
      const patch = {
        class_id: classId,
        class_name: clsObj?.class_name || activeClassObj?.class_name || "",
        day_of_week: dayOfWeek,
        period_no: periodNo,
        subject_code: subjectCode,
        teacher_id: teacherId,
        teacher_name: teacherDisplayName,
        room_code: roomCode,
        lesson_note: lessonNote || null,
      };
      setOptimisticEditedSlots((prev) => ({ ...prev, [targetId]: patch }));
      setEditingSlotId(null);
      notify(
        `Đã cập nhật lịch học Lớp ${patch.class_name}: ${dayLabel} · Tiết ${periodNo} (${TIMETABLE_SUBJECT_NAMES[subjectCode] || subjectCode}).`
      );

      try {
        await api.request(`/sis/timetable/${targetId}`, {
          method: "PUT",
          body: JSON.stringify({
            classId,
            dayOfWeek,
            periodNo,
            subjectCode,
            teacherId,
            roomCode,
            lessonNote: lessonNote || null,
          }),
        });
        void onRefresh().finally(() => {
          setOptimisticEditedSlots((prev) => {
            const next = { ...prev };
            delete next[targetId];
            return next;
          });
        });
      } catch (err: any) {
        setOptimisticEditedSlots((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
        notify(err.message, true);
      }
    } else {
      const tempId = `temp-slot-${Date.now()}`;
      const newRow = {
        slot_id: tempId,
        class_id: classId,
        class_name: clsObj?.class_name || activeClassObj?.class_name || "",
        day_of_week: dayOfWeek,
        period_no: periodNo,
        subject_code: subjectCode,
        teacher_id: teacherId,
        teacher_name: teacherDisplayName,
        room_code: roomCode,
        lesson_note: lessonNote || null,
      };
      setOptimisticAddedSlots((prev) => [newRow, ...prev]);
      setShowAddForm(false);
      notify(
        `Đã thêm tiết ${TIMETABLE_SUBJECT_NAMES[subjectCode] || subjectCode} vào ${dayLabel} · Tiết ${periodNo} (Lớp ${newRow.class_name}).`
      );

      try {
        await api.request("/sis/timetable", {
          method: "POST",
          body: JSON.stringify({
            classId,
            dayOfWeek,
            periodNo,
            subjectCode,
            teacherId,
            roomCode,
            lessonNote: lessonNote || undefined,
          }),
        });
        void onRefresh().finally(() => {
          setOptimisticAddedSlots((prev) => prev.filter((x) => x.slot_id !== tempId));
        });
      } catch (err: any) {
        setOptimisticAddedSlots((prev) => prev.filter((x) => x.slot_id !== tempId));
        notify(err.message, true);
      }
    }
  };

  const handleDeleteSlot = async (slot: any) => {
    const targetId = slot.slot_id;
    const dayLabel = DAY_OF_WEEK_LABELS.find((d) => d.day === Number(slot.day_of_week))?.label || `Thứ ${slot.day_of_week}`;
    setConfirmDeleteSlotId(null);
    if (editingSlotId === targetId) setEditingSlotId(null);
    setOptimisticDeletedSlotIds((prev) => ({ ...prev, [targetId]: true }));
    notify(
      `Đã xóa tiết ${TIMETABLE_SUBJECT_NAMES[slot.subject_code] || slot.subject_code} (${dayLabel} · Tiết ${slot.period_no}) khỏi thời khóa biểu.`
    );

    try {
      await api.request(`/sis/timetable/${targetId}`, { method: "DELETE" });
      void onRefresh().finally(() => {
        setOptimisticDeletedSlotIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticDeletedSlotIds((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      notify(err.message, true);
    }
  };

  const todayDayLabel = DAY_OF_WEEK_LABELS.find((d) => d.day === todayDow)?.label || "Hôm nay";

  return (
    <div className="space-y-4">
      {/* Thanh thông tin con dành riêng cho Phụ huynh kiểm tra lịch học */}
      {isParentMode && parentChild && (
        <div className="p-4 rounded-xl bg-[#E0F2FE] border border-[#93C5FD] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#0369A1] flex flex-wrap items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#2584DB]" />
              <span>
                Thời khóa biểu của con: {parentChild.full_name} — Lớp {parentChild.class_name}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#93C5FD] text-xs font-mono text-[#0284C7]">
                {parentChild.moet_student_code}
              </span>
            </div>
            <div className="text-xs text-slate-700 mt-1 flex flex-wrap items-center gap-3">
              <span>
                GV chủ nhiệm: <strong>{parentChild.homeroom_teacher_name || "Nhà trường phân công"}</strong>
              </span>
              <span>·</span>
              <span>
                Phòng học chính: <strong className="font-mono">{parentChild.class_room_code || "P.201-SMART"}</strong>
              </span>
              <span>·</span>
              <span>Mọi thay đổi lịch học từ thầy cô đều đồng bộ tức thời tại đây</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-white border border-[#93C5FD]">
            {parentChildrenList.length > 1 && onSelectParentChild && (
              <select
                value={parentChild.student_id}
                onChange={(e) => onSelectParentChild(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#3898EC] rounded-lg bg-[#EEF7FF] text-[#0369A1] font-bold cursor-pointer"
              >
                {parentChildrenList.map((c: any) => (
                  <option key={c.student_id} value={c.student_id}>
                    {c.full_name} (Lớp {c.class_name})
                  </option>
                ))}
              </select>
            )}
            {onRequestLeaveForChild && (
              <button
                type="button"
                onClick={onRequestLeaveForChild}
                className="px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
              >
                Xin nghỉ phép cho con
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4 Thẻ tóm tắt nhanh Thời khóa biểu */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {onlyMyTeachingSlots ? "Chế độ hiển thị lịch" : "Lớp học đang xem"}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#0284C7]">
              {onlyMyTeachingSlots ? "Lịch tôi dạy" : `Lớp ${activeClassObj?.class_name || "10A1"}`}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 truncate">
            {onlyMyTeachingSlots
              ? `GV: ${profile?.full_name}`
              : `GVCN: ${activeClassObj?.homeroom_teacher_name || "Ban chủ nhiệm lớp"}`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Tổng số tiết trong tuần</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono text-slate-900">{scopedSlots.length}</span>
            <span className="text-xs text-slate-500">tiết / tuần (Thứ 2 – Thứ 7)</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Sáng: {scopedSlots.filter((s) => Number(s.period_no) <= 5).length} tiết · Chiều:{" "}
            {scopedSlots.filter((s) => Number(s.period_no) > 5).length} tiết
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {isActualSunday ? `Lịch học ngày mai (${todayDayLabel})` : `Lịch học hôm nay (${todayDayLabel})`}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono text-[#065F46]">{todaySlots.length}</span>
            <span className="text-xs text-slate-500">tiết học</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 truncate">
            {todaySlots.length > 0
              ? todaySlots
                  .map((s) => TIMETABLE_SUBJECT_NAMES[s.subject_code] || s.subject_code)
                  .join(" · ")
              : "Không có tiết học"}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Phòng học & Ghi chú dặn dò</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-lg font-bold font-mono text-[#0284C7]">
              {activeClassObj?.room_code || "P.201-SMART"}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {scopedSlots.filter((s) => Boolean(s.lesson_note)).length} tiết có ghi chú / dặn dò từ GV
          </div>
        </div>
      </div>

      {/* Khung Lịch học Hôm nay nổi bật để Học sinh & Phụ huynh nắm ngay trong 2 giây */}
      <div className="p-4 rounded-xl bg-[#F0F8FF] border border-[#93C5FD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[#0369A1] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2584DB]" />
            <span>
              {isActualSunday
                ? `Chuẩn bị bài cho ngày mai — ${todayDayLabel}`
                : `Tiết học trong ngày — ${todayDayLabel}`}
              {!onlyMyTeachingSlots && activeClassObj?.class_name ? ` (Lớp ${activeClassObj.class_name})` : ""}
            </span>
          </div>
          <StatusBadge
            code="APPROVED"
            customLabel={`${todaySlots.length} tiết trong ngày`}
          />
        </div>

        {todaySlots.length === 0 ? (
          <div className="text-xs text-slate-600 py-1">
            Hôm nay không có tiết học chính khóa nào được xếp trong thời khóa biểu.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {todaySlots.map((s: any) => (
              <div
                key={s.slot_id}
                className="p-3 rounded-xl bg-white border border-[#BAE6FD] shadow-2xs flex flex-col justify-between gap-1.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold font-mono text-[#0369A1]">
                      Tiết {s.period_no} ({getPeriodTimeLabel(s.period_no)})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700">
                      {s.room_code}
                    </span>
                  </div>
                  <div className="mt-1.5 font-bold text-sm text-slate-900">
                    {TIMETABLE_SUBJECT_NAMES[s.subject_code] || s.subject_code}
                    {onlyMyTeachingSlots && s.class_name ? ` · Lớp ${s.class_name}` : ""}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">GV: {s.teacher_name}</div>
                </div>
                {s.lesson_note && (
                  <div className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-1 rounded-md font-medium">
                    Dặn dò: {s.lesson_note}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Thẻ chính: Bảng Thời khóa biểu Tuần & Vùng nút Chỉnh sửa của Giáo viên */}
      <SectionCard
        title={
          isStudent
            ? `Thời khóa biểu tuần của em — Lớp ${activeClassObj?.class_name || "10A1"}`
            : isParentMode
              ? `Bảng Thời khóa biểu tuần — Lớp ${activeClassObj?.class_name || "10A1"}`
              : onlyMyTeachingSlots
                ? "Lịch giảng dạy cá nhân trong tuần"
                : `Quản lý Thời khóa biểu — Lớp ${activeClassObj?.class_name || "10A1"}`
        }
        subtitle={
          canEdit
            ? "Giáo viên có thể bấm vào ô trống để xếp tiết mới, hoặc bấm Sửa / Xóa trên từng tiết học để đổi phòng, đổi tiết và cập nhật dặn dò cho học sinh & phụ huynh"
            : "Hiển thị đầy đủ môn học, khung giờ, phòng học thông minh, giáo viên giảng dạy và ghi chú chuẩn bị bài từng tiết"
        }
        moduleTag="M3.1 · TKB"
        noPadding
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            {/* Chọn lớp cho Giáo viên / BGH / Giáo vụ */}
            {!isStudent && !isParentMode && classesList.length > 0 && (
              <select
                aria-label="Chọn lớp xem thời khóa biểu"
                value={selectedClassId}
                disabled={onlyMyTeachingSlots}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setEditingSlotId(null);
                }}
                className="px-3 py-1.5 text-xs border border-[#3898EC] rounded-lg bg-[#EEF7FF] text-[#0369A1] font-bold cursor-pointer disabled:opacity-50"
              >
                {classesList.map((c: any) => (
                  <option key={c.class_id} value={c.class_id}>
                    Lớp {c.class_name} (Khối {c.grade_level})
                  </option>
                ))}
              </select>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => setOnlyMyTeachingSlots((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  onlyMyTeachingSlots
                    ? "bg-[#2584DB] border-[#1B70C0] text-white"
                    : "bg-white border-[#3898EC] text-[#0369A1] hover:bg-[#E0F2FE]"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {onlyMyTeachingSlots ? "Đang xem: Tiết tôi dạy" : "Lịch dạy của tôi"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setViewMode((m) => (m === "GRID" ? "LIST" : "GRID"))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#3898EC] hover:text-[#0369A1] text-slate-800 text-xs font-bold cursor-pointer"
            >
              {viewMode === "GRID" ? (
                <>
                  <ListFilter className="w-3.5 h-3.5" />
                  Xem dạng danh sách
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Xem lưới tuần
                </>
              )}
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  if (showAddForm || editingSlotId) {
                    setShowAddForm(false);
                    setEditingSlotId(null);
                  } else {
                    openAddSlotModal();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddForm || editingSlotId ? "Đóng biểu mẫu" : "Thêm tiết học"}
              </button>
            )}
          </div>
        }
      >
        {/* Biểu mẫu Thêm / Chỉnh sửa Tiết học dành cho Giáo viên */}
        {canEdit && (showAddForm || editingSlotId) && (
          <form
            onSubmit={handleSaveSlot}
            className="p-4 bg-[#F0F9FF] border- border-[#7DD3FC] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-[#0369A1] flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5 text-[#2584DB]" />
                {editingSlotId
                  ? "Chỉnh sửa tiết học trên Thời khóa biểu (đồng bộ tức thì sang Cổng Học sinh & Phụ huynh)"
                  : "Xếp tiết học mới vào Thời khóa biểu lớp"}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lớp học *</label>
                <select
                  value={slotDraft.classId}
                  onChange={(e) => {
                    const nextClsId = e.target.value;
                    const cls = classesList.find((c: any) => c.class_id === nextClsId);
                    setSlotDraft((p) => ({
                      ...p,
                      classId: nextClsId,
                      roomCode: cls?.room_code || p.roomCode,
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                >
                  {classesList.map((c: any) => (
                    <option key={c.class_id} value={c.class_id}>
                      Lớp {c.class_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Thứ trong tuần *</label>
                <select
                  value={slotDraft.dayOfWeek}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, dayOfWeek: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                >
                  {DAY_OF_WEEK_LABELS.map((d) => (
                    <option key={d.day} value={String(d.day)}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tiết học & Giờ *</label>
                <select
                  value={slotDraft.periodNo}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, periodNo: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                >
                  {PERIOD_META.map((p) => (
                    <option key={p.period} value={String(p.period)}>
                      Tiết {p.period} ({p.session === "MORNING" ? "Sáng" : "Chiều"} · {p.timeRange})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Môn học *</label>
                <select
                  value={slotDraft.subjectCode}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, subjectCode: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                >
                  {Object.entries(TIMETABLE_SUBJECT_NAMES).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giáo viên giảng dạy *</label>
                <select
                  value={slotDraft.teacherId}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, teacherId: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
                >
                  {staffTeachers.map((t: any) => (
                    <option key={t.user_id} value={t.user_id}>
                      {t.full_name}
                    </option>
                  ))}
                  {!staffTeachers.some((t: any) => t.user_id === currentUserId) && (
                    <option value={currentUserId}>{profile?.full_name}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng học *</label>
                <input
                  required
                  value={slotDraft.roomCode}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, roomCode: e.target.value }))}
                  placeholder="VD: P.201-SMART, LAB-AI-01"
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-[260px]">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nội dung bài học / Dặn dò học sinh &amp; phụ huynh (hiển thị trên lịch của HS &amp; PH)
                </label>
                <input
                  value={slotDraft.lessonNote}
                  onChange={(e) => setSlotDraft((p) => ({ ...p, lessonNote: e.target.value }))}
                  placeholder="VD: Kiểm tra 15 phút đầu giờ · Mang máy tính cầm tay / đồng phục thể thao..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-[#E6F3FE] border border-[#93C5FD]">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingSlotId(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                >
                  {editingSlotId ? "Lưu cập nhật lịch học" : "Lưu tiết học mới"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Bộ lọc tìm kiếm nhanh */}
        <div className="p-4 border-b border-slate-100">
          <FilterBar
            className=""
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Tìm môn học, tên giáo viên, phòng học, nội dung dặn dò..."
            selects={[
              {
                id: "tt-day",
                ariaLabel: "Lọc theo thứ trong tuần",
                value: filterDay,
                onChange: setFilterDay,
                options: [
                  { value: "ALL", label: "Cả tuần (Thứ 2 – Thứ 7)" },
                  ...DAY_OF_WEEK_LABELS.map((d) => ({ value: String(d.day), label: d.label })),
                ],
              },
              {
                id: "tt-session",
                ariaLabel: "Lọc theo buổi học",
                value: filterSession,
                onChange: setFilterSession,
                options: [
                  { value: "ALL", label: "Cả ngày (Sáng & Chiều)" },
                  { value: "MORNING", label: "Buổi sáng (Tiết 1 – 5)" },
                  { value: "AFTERNOON", label: "Buổi chiều (Tiết 6 – 8)" },
                ],
              },
              {
                id: "tt-subject",
                ariaLabel: "Lọc theo môn học",
                value: filterSubject,
                onChange: setFilterSubject,
                options: [
                  { value: "ALL", label: "Tất cả môn học" },
                  ...Object.entries(TIMETABLE_SUBJECT_NAMES).map(([code, name]) => ({
                    value: code,
                    label: name,
                  })),
                ],
              },
            ]}
            resultCount={filteredSlots.length}
            totalCount={scopedSlots.length}
            onReset={() => {
              setSearch("");
              setFilterDay("ALL");
              setFilterSession("ALL");
              setFilterSubject("ALL");
            }}
          />
        </div>

        {/* CHẾ ĐỘ 1: BẢNG LƯỚI CALENDAR THỜI KHÓA BIỂU TUẦN (THỨ 2 -> THỨ 7) */}
        {viewMode === "GRID" && !onlyMyTeachingSlots ? (
          (() => {
            const visibleDays = DAY_OF_WEEK_LABELS.filter((d) => filterDay === "ALL" || String(d.day) === filterDay);
            const totalGridCells = visibleDays.length * visiblePeriods.length;
            const scheduledCount = filteredSlots.length;
            const emptySlotCount = Math.max(0, totalGridCells - scheduledCount);

            return (
              <div>
                {/* Thanh chú giải Calendar phân biệt rõ Tiết đã xếp & Tiết trống */}
                <div className="px-4 py-2.5 bg-[#F8FAFD] border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-3 h-3 rounded-[4px] bg-white border border-[#1677D2] border-l-[3px]" />
                      Tiết đã xếp (<strong className="font-mono text-[#16365C]">{scheduledCount}</strong>)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-3 h-3 rounded-[4px] bg-[#F5F7FB] border border-dashed border-slate-300" />
                      Tiết trống (<strong className="font-mono text-slate-700">{emptySlotCount}</strong>)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1677D2]" />
                      Hôm nay ({todayDayLabel})
                    </span>
                  </div>
                  {canEdit && (
                    <span className="text-[11px] font-medium text-slate-500">
                      Bấm trực tiếp vào ô <strong className="text-[#1677D2]">+ Xếp tiết</strong> để thêm lịch nhanh
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[920px]">
                    <thead>
                      <tr className="bg-[#F8FAFD] border-b border-[#E5EAF1] text-[#16365C]">
                        <th className="py-3 px-3.5 w-32 font-bold text-[#16365C] bg-[#F5F7FB] border-r border-[#E5EAF1]">
                          Tiết / Khung giờ
                        </th>
                        {visibleDays.map((d) => {
                          const isTodayCol = d.day === todayDow && !isActualSunday;
                          return (
                            <th
                              key={d.day}
                              className={`py-3 px-3 font-bold border-r border-[#E5EAF1] last:border-r-0 ${
                                isTodayCol ? "bg-[#EDF5FD] text-[#1677D2]" : "text-[#16365C]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span>{d.label}</span>
                                {isTodayCol && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#1677D2] text-white text-[10px] font-semibold">
                                    Hôm nay
                                  </span>
                                )}
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF1]">
                      {visiblePeriods.map((pm, idx) => {
                        const prevSession = idx > 0 ? visiblePeriods[idx - 1].session : pm.session;
                        const showAfternoonDivider = pm.session === "AFTERNOON" && prevSession === "MORNING";

                        return (
                          <React.Fragment key={pm.period}>
                            {showAfternoonDivider && (
                              <tr className="!bg-[#F5F7FB] border-y border-[#E5EAF1]">
                                <td
                                  colSpan={visibleDays.length + 1}
                                  className="py-2 px-3.5 text-[11px] font-bold text-[#16365C] tracking-wide uppercase"
                                >
                                  Buổi chiều · Thực hành STEM, Phòng Lab AI &amp; Bồi dưỡng chuyên đề
                                </td>
                              </tr>
                            )}
                            <tr className="align-top !bg-white hover:!bg-white">
                              <td className="py-3 px-3.5 bg-[#F8FAFD] border-r border-[#E5EAF1] whitespace-nowrap">
                                <div className="font-bold text-[#16365C]">Tiết {pm.period}</div>
                                <div className="font-mono text-[11px] text-slate-500 mt-0.5">{pm.timeRange}</div>
                                <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-white border border-[#E5EAF1] text-[10px] font-semibold text-slate-500">
                                  {pm.session === "MORNING" ? "Sáng" : "Chiều"}
                                </span>
                              </td>

                              {visibleDays.map((d) => {
                                const slot = slotGridMap.get(`${d.day}:${pm.period}`);
                                const isTodayCol = d.day === todayDow && !isActualSunday;

                                if (!slot) {
                                  return (
                                    <td
                                      key={d.day}
                                      className={`p-2 border-r border-[#E5EAF1] last:border-r-0 ${
                                        isTodayCol ? "bg-[#EDF5FD]/35" : "bg-[#FAFBFD]"
                                      }`}
                                    >
                                      {canEdit && filterSubject === "ALL" && !search.trim() ? (
                                        <button
                                          type="button"
                                          data-card-btn="true"
                                          onClick={() => openAddSlotModal(d.day, pm.period)}
                                          className="w-full min-h-[76px] rounded-[10px] border border-dashed border-[#CBD5E1] bg-white/60 hover:border-[#1677D2] hover:bg-[#EDF5FD]/70 text-slate-400 hover:text-[#1677D2] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          <span>Xếp tiết</span>
                                        </button>
                                      ) : (
                                        <div className="min-h-[72px] rounded-[10px] border border-dashed border-[#E5EAF1] bg-[#F5F7FB]/70 flex items-center justify-center text-[11px] font-medium text-slate-400">
                                          Tiết trống
                                        </div>
                                      )}
                                    </td>
                                  );
                                }

                                const accentHex = SUBJECT_ACCENT_HEX[slot.subject_code] || "#1677D2";
                                const isConfirmDel = confirmDeleteSlotId === slot.slot_id;

                                return (
                                  <td
                                    key={d.day}
                                    className={`p-2 border-r border-[#E5EAF1] last:border-r-0 ${
                                      isTodayCol ? "bg-[#EDF5FD]/45" : "bg-white"
                                    }`}
                                  >
                                    <div
                                      style={{ borderLeftColor: accentHex, borderLeftWidth: "3px" }}
                                      className="p-2.5 rounded-[10px] border border-[#E5EAF1] bg-white shadow-[0_1px_2px_rgba(22,54,92,0.05)] hover:shadow-[0_4px_10px_-2px_rgba(22,54,92,0.1)] transition-all space-y-1.5"
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <span className="text-xs font-bold text-[#16365C] leading-snug">
                                          {TIMETABLE_SUBJECT_NAMES[slot.subject_code] || slot.subject_code}
                                        </span>
                                        <span className="font-mono text-[10px] font-semibold text-[#1677D2] bg-[#EDF5FD] px-1.5 py-0.5 rounded border border-[#C8E0F8] shrink-0">
                                          {slot.room_code}
                                        </span>
                                      </div>

                                      <div className="text-[11px] font-medium text-slate-600 truncate">
                                        {slot.teacher_name}
                                      </div>

                                      {slot.lesson_note && (
                                        <div className="text-[11px] text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-1 rounded-md leading-snug">
                                          {slot.lesson_note}
                                        </div>
                                      )}

                                      {/* Liên kết Bài giảng Thông minh AI & Mini-game Quizizz theo đúng tiết học */}
                                      {(() => {
                                        const attachedDeck = deckBySlotId.get(slot.slot_id);
                                        const liveSess = liveSessionBySlotId.get(slot.slot_id);
                                        if (liveSess) {
                                          return (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                navigate(
                                                  `/lms-smartclass?tab=SMART_LESSON${
                                                    attachedDeck ? `&deckId=${attachedDeck.deck_id}` : ""
                                                  }`
                                                )
                                              }
                                              className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer !shadow-none"
                                            >
                                              <Radio className="w-3 h-3 animate-pulse" />
                                              {role === "STUDENT" ? "Vào học LIVE ngay" : "Đang chiếu LIVE · Mở TV"}
                                            </button>
                                          );
                                        }
                                        if (attachedDeck) {
                                          return (
                                            <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-md bg-[#EDF5FD] border border-[#C8E0F8]">
                                              <span className="text-[10px] font-bold text-[#16365C] truncate">
                                                AI/Slide · {attachedDeck.title}
                                              </span>
                                              {canEdit && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    navigate(
                                                      `/lms-smartclass?tab=SMART_LESSON&deckId=${attachedDeck.deck_id}`
                                                    )
                                                  }
                                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1677D2] text-white text-[10px] font-bold shrink-0 cursor-pointer !shadow-none"
                                                >
                                                  <Play className="w-2.5 h-2.5" />
                                                  Chiếu
                                                </button>
                                              )}
                                            </div>
                                          );
                                        }
                                        if (canEdit) {
                                          return (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                navigate(
                                                  `/lms-smartclass?tab=SMART_LESSON&slotId=${slot.slot_id}&classId=${slot.class_id}&subject=${slot.subject_code}`
                                                )
                                              }
                                              className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-dashed border-[#C8E0F8] bg-[#F8FAFD] hover:bg-[#EDF5FD] text-[#1677D2] text-[10px] font-semibold cursor-pointer !shadow-none"
                                            >
                                              <Sparkles className="w-2.5 h-2.5" />
                                              + Soạn bài AI
                                            </button>
                                          );
                                        }
                                        return null;
                                      })()}

                                      {canEdit && (
                                        <div className="pt-1 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
                                          {isConfirmDel ? (
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteSlot(slot)}
                                                className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-[11px] font-semibold cursor-pointer"
                                              >
                                                Xác nhận
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteSlotId(null)}
                                                className="px-1.5 py-0.5 rounded border border-[#E5EAF1] bg-white text-slate-600 text-[11px] font-semibold cursor-pointer"
                                              >
                                                Hủy
                                              </button>
                                            </div>
                                          ) : (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => openEditSlotForm(slot)}
                                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md border border-[#E5EAF1] bg-[#F5F7FB] hover:bg-[#1677D2] hover:border-[#1677D2] hover:text-white text-[#16365C] text-[11px] font-semibold cursor-pointer !shadow-none"
                                              >
                                                <Pencil className="w-2.5 h-2.5" />
                                                Sửa
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteSlotId(slot.slot_id)}
                                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#DC2626] hover:text-white text-[#B91C1C] text-[11px] font-semibold cursor-pointer !shadow-none"
                                              >
                                                <Trash2 className="w-2.5 h-2.5" />
                                                Xóa
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()
        ) : (
          /* CHẾ ĐỘ 2: DANH SÁCH CHI TIẾT (HOẶC CHẾ ĐỘ LỊCH DẠY CÁ NHÂN CỦA GIÁO VIÊN) */
          <div>
            {filteredSlots.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">
                Chưa có tiết học nào khớp với điều kiện lọc hiện tại.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Thứ &amp; Buổi</th>
                      <th className="py-3 px-4">Tiết &amp; Khung giờ</th>
                      <th className="py-3 px-4">Môn học</th>
                      <th className="py-3 px-4">{onlyMyTeachingSlots ? "Lớp giảng dạy" : "Giáo viên bộ môn"}</th>
                      <th className="py-3 px-4">Phòng học</th>
                      <th className="py-3 px-4">Nội dung bài học / Dặn dò</th>
                      {canEdit && (
                        <th className="py-3 px-4 text-right bg-[#EEF7FF] text-[#0369A1] font-bold border-l border-[#DBEAFE]">
                          Vùng thao tác
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[13px]">
                    {filteredSlots.map((slot: any) => {
                      const dayLabel =
                        DAY_OF_WEEK_LABELS.find((d) => d.day === Number(slot.day_of_week))?.label ||
                        `Thứ ${slot.day_of_week}`;
                      const isMorning = Number(slot.period_no) <= 5;
                      const pillCls =
                        SUBJECT_PILL_STYLES[slot.subject_code] || "bg-[#E0F2FE] text-[#0369A1] border-[#3898EC]";
                      const isConfirmDel = confirmDeleteSlotId === slot.slot_id;

                      return (
                        <tr key={slot.slot_id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{dayLabel}</div>
                            <div className="text-xs text-slate-500">{isMorning ? "Buổi sáng" : "Buổi chiều"}</div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-bold text-[#0369A1]">Tiết {slot.period_no}</div>
                            <div className="font-mono text-xs text-slate-500">
                              {getPeriodTimeLabel(slot.period_no)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold border ${pillCls}`}
                            >
                              <BookOpen className="w-3 h-3" />
                              {TIMETABLE_SUBJECT_NAMES[slot.subject_code] || slot.subject_code}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {onlyMyTeachingSlots ? (
                              <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] text-xs font-bold">
                                Lớp {slot.class_name}
                              </span>
                            ) : (
                              <span className="font-semibold text-slate-800">{slot.teacher_name}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-semibold text-slate-700">
                              <MapPin className="w-3 h-3 text-[#0284C7]" />
                              {slot.room_code}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            {slot.lesson_note ? (
                              <span className="inline-block bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] px-2.5 py-1 rounded-md font-medium">
                                {slot.lesson_note}
                              </span>
                            ) : (
                              <span className="text-slate-400">Theo phân phối chương trình chuẩn</span>
                            )}
                          </td>
                          {canEdit && (
                            <td className="py-3.5 px-4 text-right whitespace-nowrap bg-[#F8FBFF]/60 border-l border-slate-100">
                              {isConfirmDel ? (
                                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5]">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSlot(slot)}
                                    className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Xác nhận xóa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSlotId(null)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                                  <button
                                    type="button"
                                    onClick={() => openEditSlotForm(slot)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Sửa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSlotId(slot.slot_id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Xóa
                                  </button>
                                </div>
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
          </div>
        )}
      </SectionCard>
    </div>
  );
}
