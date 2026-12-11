import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  Eye,
  Fan,
  GraduationCap,
  Lightbulb,
  Package,
  Pencil,
  Plus,
  Presentation,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Tv,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { FilterBar, matchesVietnameseSearch, SectionCard, SegmentedTabs, StatCard, StatusBadge } from "./ui/SharedUi";
import { StudentLifecycleModal, type LifecycleTabMode } from "./StudentLifecycleModal";
import { StudentMovementsPanel } from "./StudentMovementsPanel";

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
};

const ASSET_CATEGORY_META: Record<
  string,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
  }
> = {
  TV_DISPLAY: {
    label: "Tivi & Màn hình",
    shortLabel: "Tivi",
    icon: Tv,
    badgeClass: "bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]",
  },
  FAN_AC: {
    label: "Quạt & Điều hòa",
    shortLabel: "Quạt / ĐH",
    icon: Fan,
    badgeClass: "bg-[#ECFEFF] text-[#0E7490] border-[#67E8F9]",
  },
  DESK_CHAIR: {
    label: "Bàn ghế lớp học",
    shortLabel: "Bàn ghế",
    icon: Armchair,
    badgeClass: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  },
  BOARD_PROJECTOR: {
    label: "Bảng & Máy chiếu",
    shortLabel: "Bảng / Chiếu",
    icon: Presentation,
    badgeClass: "bg-[#EEF2FF] text-[#3730A3] border-[#A5B4FC]",
  },
  LIGHTING_ELECTRICAL: {
    label: "Đèn & Hệ thống điện",
    shortLabel: "Đèn / Điện",
    icon: Lightbulb,
    badgeClass: "bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]",
  },
  OTHER: {
    label: "Tài sản phòng học khác",
    shortLabel: "Khác",
    icon: Package,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

const ASSET_QUICK_PRESETS: Array<{
  label: string;
  assetName: string;
  assetCategory: string;
  unit: string;
  quantity: string;
  note: string;
}> = [
  {
    label: "+ Tivi 65\"",
    assetName: "Tivi thông minh 65 inch 4K",
    assetCategory: "TV_DISPLAY",
    unit: "Chiếc",
    quantity: "1",
    note: "Treo tường chính diện, kết nối HDMI & Wifi bài giảng số",
  },
  {
    label: "+ Quạt trần",
    assetName: "Quạt trần 5 cánh phòng học",
    assetCategory: "FAN_AC",
    unit: "Chiếc",
    quantity: "4",
    note: "Bảo dưỡng định kỳ đầu học kỳ",
  },
  {
    label: "+ Quạt treo tường",
    assetName: "Quạt treo tường công nghiệp",
    assetCategory: "FAN_AC",
    unit: "Chiếc",
    quantity: "2",
    note: "Lắp dọc 2 bên hành lang cửa sổ",
  },
  {
    label: "+ Điều hòa",
    assetName: "Điều hòa không khí 2 chiều 18.000 BTU",
    assetCategory: "FAN_AC",
    unit: "Chiếc",
    quantity: "2",
    note: "Vệ sinh lưới lọc định kỳ theo quý",
  },
  {
    label: "+ Bộ bàn ghế HS",
    assetName: "Bộ bàn ghế học sinh 2 chỗ chuẩn Bộ GDĐT",
    assetCategory: "DESK_CHAIR",
    unit: "Bộ",
    quantity: "20",
    note: "Gỗ chống lóa, khung sắt sơn tĩnh điện",
  },
  {
    label: "+ Bàn ghế GV",
    assetName: "Bàn ghế giáo viên & bục giảng",
    assetCategory: "DESK_CHAIR",
    unit: "Bộ",
    quantity: "1",
    note: "Có ngăn kéo khóa & ghế tựa lưng",
  },
  {
    label: "+ Bảng chống lóa",
    assetName: "Bảng từ xanh chống lóa Hàn Quốc",
    assetCategory: "BOARD_PROJECTOR",
    unit: "Chiếc",
    quantity: "1",
    note: "Mặt bảng kẻ ô chống chói mắt",
  },
  {
    label: "+ Đèn LED",
    assetName: "Đèn LED chống cận lớp học 40W",
    assetCategory: "LIGHTING_ELECTRICAL",
    unit: "Bóng",
    quantity: "8",
    note: "Độ rọi đạt chuẩn phòng học >= 300 lux",
  },
];

function formatRatingVi(code?: string | null) {
  switch (code) {
    case "TOT":
      return "Tốt";
    case "KHA":
      return "Khá";
    case "DAT":
      return "Đạt";
    case "CHUA_DAT":
      return "Chưa đạt";
    default:
      return code || "—";
  }
}

type ClassDetailSubTab = "STUDENTS" | "ASSETS";

export function ClassManagementPanel({
  sisData,
  gradebookData,
  onRefresh,
  notify,
}: {
  sisData: any;
  gradebookData?: any;
  onRefresh: () => Promise<void>;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const { profile } = useAuth();
  const role = profile?.primary_role || "";
  const isHomeroomScoped = role === "HOMEROOM_TEACHER";
  const isFullSchoolAuthority = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  const canManageAssetsRole = [
    "PRINCIPAL",
    "VICE_PRINCIPAL",
    "REGISTRAR",
    "ASSET_MANAGER",
    "SCHOOL_ADMIN",
    "HOMEROOM_TEACHER",
    "HEAD_OF_DEPT",
    "SUBJECT_TEACHER",
  ].includes(role);

  const canManageLifecycle = [
    "SCHOOL_ADMIN",
    "PRINCIPAL",
    "VICE_PRINCIPAL",
    "REGISTRAR",
    "HOMEROOM_TEACHER",
  ].includes(role);
  const terminalGradeLevel = Number(sisData?.terminalGradeLevel || 12);
  const inactiveStudentsCount = (sisData?.inactiveStudents || []).length;
  const studentMovementsCount = (sisData?.studentMovements || []).length;

  const [topViewTab, setTopViewTab] = useState<"CLASSES" | "MOVEMENTS">("CLASSES");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [detailTab, setDetailTab] = useState<ClassDetailSubTab>("STUDENTS");
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);
  const [lifecycleModal, setLifecycleModal] = useState<{
    open: boolean;
    initialTab: LifecycleTabMode;
    students: any[];
    sourceClass?: any | null;
  }>({ open: false, initialTab: "TRANSFER", students: [], sourceClass: null });

  // Bộ lọc danh sách lớp học
  const [classSearch, setClassSearch] = useState("");
  const [classGradeFilter, setClassGradeFilter] = useState("ALL");
  const [classHealthFilter, setClassHealthFilter] = useState("ALL");

  // Bộ lọc học sinh bên trong lớp đang mở
  const [stuSearch, setStuSearch] = useState("");
  const [stuGenderFilter, setStuGenderFilter] = useState("ALL");
  const [stuExemptFilter, setStuExemptFilter] = useState("ALL");
  const [showAddStudentInClass, setShowAddStudentInClass] = useState(false);
  const [addingStudentBusy, setAddingStudentBusy] = useState(false);
  const [newClassStuName, setNewClassStuName] = useState("");
  const [newClassStuCode, setNewClassStuCode] = useState(() => `MOET-HS-${Math.floor(261100 + Math.random() * 880)}`);
  const [newClassStuDob, setNewClassStuDob] = useState("2010-08-15");
  const [newClassStuGender, setNewClassStuGender] = useState<"Nam" | "Nữ">("Nam");
  const [newClassStuParentName, setNewClassStuParentName] = useState("");
  const [newClassStuParentPhone, setNewClassStuParentPhone] = useState("");

  // Bộ lọc & CRUD tài sản bên trong lớp đang mở (0ms Optimistic UI)
  const [assetSearch, setAssetSearch] = useState("");
  const [assetCatFilter, setAssetCatFilter] = useState("ALL");
  const [assetStatusFilter, setAssetStatusFilter] = useState("ALL");
  const [showAddAssetForm, setShowAddAssetForm] = useState(false);
  const [newAssetName, setNewAssetName] = useState("");
  const [newAssetCategory, setNewAssetCategory] = useState("TV_DISPLAY");
  const [newAssetUnit, setNewAssetUnit] = useState("Chiếc");
  const [newAssetQty, setNewAssetQty] = useState("1");
  const [newAssetMaintQty, setNewAssetMaintQty] = useState("0");
  const [newAssetBrokenQty, setNewAssetBrokenQty] = useState("0");
  const [newAssetStatus, setNewAssetStatus] = useState<"GOOD" | "MAINTENANCE_NEEDED" | "BROKEN">("GOOD");
  const [newAssetNote, setNewAssetNote] = useState("");

  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  const [editAssetDraft, setEditAssetDraft] = useState({
    assetName: "",
    assetCategory: "OTHER",
    unit: "Chiếc",
    quantity: "1",
    maintenanceQuantity: "0",
    brokenQuantity: "0",
    conditionStatus: "GOOD" as "GOOD" | "MAINTENANCE_NEEDED" | "BROKEN",
    note: "",
  });

  const [optimisticCreatedAssets, setOptimisticCreatedAssets] = useState<any[]>([]);
  const [optimisticAssetEdits, setOptimisticAssetEdits] = useState<Record<string, any>>({});
  const [optimisticDeletedAssetIds, setOptimisticDeletedAssetIds] = useState<Record<string, boolean>>({});

  const rawClasses: any[] = sisData?.classes || [];
  const classes = useMemo(() => {
    if (isHomeroomScoped && profile?.sub) {
      return rawClasses.filter((c) => c.homeroom_teacher_id === profile.sub);
    }
    return rawClasses;
  }, [rawClasses, isHomeroomScoped, profile?.sub]);

  const allowedClassIdSet = useMemo(() => new Set(classes.map((c) => c.class_id)), [classes]);

  const allStudents = useMemo(() => {
    const base: any[] = sisData?.students || [];
    if (isHomeroomScoped) {
      return base.filter((s) => s.current_class_id && allowedClassIdSet.has(s.current_class_id));
    }
    return base;
  }, [sisData?.students, isHomeroomScoped, allowedClassIdSet]);

  const allClassAssets = useMemo(() => {
    const base: any[] = sisData?.classAssets || [];
    const existingIds = new Set(base.map((a) => a.asset_item_id));
    const pending = optimisticCreatedAssets.filter((a) => !existingIds.has(a.asset_item_id));
    return [...pending, ...base]
      .filter((a) => !optimisticDeletedAssetIds[a.asset_item_id])
      .filter((a) => (!isHomeroomScoped ? true : Boolean(a.class_id && allowedClassIdSet.has(a.class_id))))
      .map((a) => (optimisticAssetEdits[a.asset_item_id] ? { ...a, ...optimisticAssetEdits[a.asset_item_id] } : a));
  }, [
    sisData?.classAssets,
    optimisticCreatedAssets,
    optimisticAssetEdits,
    optimisticDeletedAssetIds,
    isHomeroomScoped,
    allowedClassIdSet,
  ]);

  // Nếu GVCN chỉ phụ trách đúng 1 lớp chủ nhiệm -> tự động mở thẳng lớp của mình, tránh lẫn lộn
  useEffect(() => {
    if (isHomeroomScoped) {
      if (classes.length === 1 && selectedClassId !== classes[0].class_id) {
        setSelectedClassId(classes[0].class_id);
      } else if (selectedClassId && !allowedClassIdSet.has(selectedClassId)) {
        setSelectedClassId(classes[0]?.class_id || "");
      }
    } else if (selectedClassId && classes.length > 0 && !allowedClassIdSet.has(selectedClassId)) {
      setSelectedClassId("");
    }
  }, [isHomeroomScoped, classes, selectedClassId, allowedClassIdSet]);

  const studentsByClass = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const s of allStudents) {
      if (!s.current_class_id) continue;
      const list = map.get(s.current_class_id) || [];
      list.push(s);
      map.set(s.current_class_id, list);
    }
    return map;
  }, [allStudents]);

  const assetsByClass = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const a of allClassAssets) {
      if (!a.class_id) continue;
      const list = map.get(a.class_id) || [];
      list.push(a);
      map.set(a.class_id, list);
    }
    return map;
  }, [allClassAssets]);

  const avgScoreByStudent = useMemo(() => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const g of gradebookData?.entries || []) {
      const val = Number(g.semester_avg);
      if (!Number.isNaN(val) && g.semester_avg !== null && g.semester_avg !== undefined) {
        const cur = sums.get(g.student_id) || { total: 0, count: 0 };
        cur.total += val;
        cur.count += 1;
        sums.set(g.student_id, cur);
      }
    }
    const out = new Map<string, string>();
    for (const [sid, { total, count }] of sums.entries()) {
      if (count > 0) out.set(sid, (total / count).toFixed(2));
    }
    return out;
  }, [gradebookData?.entries]);

  const gradeLevels = useMemo(() => {
    const set = new Set<number>();
    for (const c of classes) {
      if (c.grade_level) set.add(Number(c.grade_level));
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [classes]);

  const filteredClasses = useMemo(() => {
    return classes.filter((c) => {
      if (classGradeFilter !== "ALL" && String(c.grade_level) !== classGradeFilter) return false;
      const cAssets = assetsByClass.get(c.class_id) || [];
      const hasIssue = cAssets.some((a) => a.condition_status !== "GOOD");
      if (classHealthFilter === "ISSUES" && !hasIssue) return false;
      if (classHealthFilter === "GOOD" && hasIssue) return false;
      const cStudents = studentsByClass.get(c.class_id) || [];
      return matchesVietnameseSearch(
        [
          c.class_name,
          `Khối ${c.grade_level}`,
          c.room_code,
          c.homeroom_teacher_name,
          ...cAssets.map((a) => a.asset_name),
          ...cStudents.map((s) => s.full_name),
        ],
        classSearch
      );
    });
  }, [classes, classGradeFilter, classHealthFilter, classSearch, assetsByClass, studentsByClass]);

  const selectedClass = useMemo(
    () => (selectedClassId ? classes.find((c) => c.class_id === selectedClassId) || null : null),
    [classes, selectedClassId]
  );

  const canManageAssets =
    canManageAssetsRole &&
    (!isHomeroomScoped || Boolean(selectedClass && selectedClass.homeroom_teacher_id === profile?.sub));

  const selectedClassStudents = useMemo(() => {
    if (!selectedClass) return [];
    const list = studentsByClass.get(selectedClass.class_id) || [];
    return list.filter((st) => {
      if (stuGenderFilter !== "ALL" && st.gender !== stuGenderFilter) return false;
      if (stuExemptFilter === "EXEMPT" && Number(st.policy_exemption_pct || 0) <= 0) return false;
      if (stuExemptFilter === "NONE" && Number(st.policy_exemption_pct || 0) > 0) return false;
      return matchesVietnameseSearch(
        [
          st.full_name,
          st.moet_student_code,
          st.father_full_name,
          st.father_phone,
          st.mother_full_name,
          st.mother_phone,
          st.guardian_name,
          st.family_address,
        ],
        stuSearch
      );
    });
  }, [selectedClass, studentsByClass, stuGenderFilter, stuExemptFilter, stuSearch]);

  const selectedClassAssets = useMemo(() => {
    if (!selectedClass) return [];
    const list = assetsByClass.get(selectedClass.class_id) || [];
    return list.filter((a) => {
      if (assetCatFilter !== "ALL" && a.asset_category !== assetCatFilter) return false;
      if (assetStatusFilter !== "ALL" && a.condition_status !== assetStatusFilter) return false;
      return matchesVietnameseSearch(
        [a.asset_name, a.asset_code, a.note, ASSET_CATEGORY_META[a.asset_category]?.label],
        assetSearch
      );
    });
  }, [selectedClass, assetsByClass, assetCatFilter, assetStatusFilter, assetSearch]);

  const viewingStudent = useMemo(
    () => (viewingStudentId ? allStudents.find((s) => s.student_id === viewingStudentId) || null : null),
    [allStudents, viewingStudentId]
  );

  const viewingStudentScores = useMemo(() => {
    if (!viewingStudent) return [];
    return (gradebookData?.entries || []).filter((g: any) => g.student_id === viewingStudent.student_id);
  }, [gradebookData?.entries, viewingStudent]);

  // Thống kê tổng quan tài sản toàn trường
  const totalAssetUnits = allClassAssets.reduce((sum, a) => sum + Number(a.quantity || 0), 0);
  const totalIssueItems = allClassAssets.filter((a) => a.condition_status !== "GOOD").length;

  const handleAddClassAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;
    const name = newAssetName.trim();
    if (!name) {
      notify("Vui lòng nhập tên tài sản phòng học.", true);
      return;
    }

    const totalQty = Math.max(1, Number(newAssetQty) || 1);
    const maintQty = Math.max(0, Math.min(totalQty, Number(newAssetMaintQty) || 0));
    const brokenQty = Math.max(0, Math.min(totalQty - maintQty, Number(newAssetBrokenQty) || 0));
    const goodQty = Math.max(0, totalQty - maintQty - brokenQty);
    const derivedStatus: "GOOD" | "MAINTENANCE_NEEDED" | "BROKEN" =
      brokenQty > 0 ? "BROKEN" : maintQty > 0 ? "MAINTENANCE_NEEDED" : newAssetStatus;

    const tempId = `temp-asset-${Date.now()}`;
    const optimisticRow = {
      asset_item_id: tempId,
      class_id: selectedClass.class_id,
      class_name: selectedClass.class_name,
      asset_code: `TS-${selectedClass.class_name.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}-NEW`,
      asset_name: name,
      asset_category: newAssetCategory,
      unit: newAssetUnit.trim() || "Chiếc",
      quantity: totalQty,
      good_quantity: goodQty,
      maintenance_quantity: maintQty,
      broken_quantity: brokenQty,
      condition_status: derivedStatus,
      note: newAssetNote.trim() || null,
      updated_by_name: profile?.full_name || "Cán bộ trường",
      updated_at: new Date().toISOString(),
    };

    setOptimisticCreatedAssets((prev) => [optimisticRow, ...prev]);
    setShowAddAssetForm(false);
    setNewAssetName("");
    setNewAssetQty("1");
    setNewAssetMaintQty("0");
    setNewAssetBrokenQty("0");
    setNewAssetStatus("GOOD");
    setNewAssetNote("");
    notify(`Đã thêm tài sản "${name}" (${totalQty} ${optimisticRow.unit}) cho Lớp ${selectedClass.class_name}.`);

    try {
      await api.request(`/sis/classes/${selectedClass.class_id}/assets`, {
        method: "POST",
        body: JSON.stringify({
          assetName: name,
          assetCategory: newAssetCategory,
          unit: optimisticRow.unit,
          quantity: totalQty,
          goodQuantity: goodQty,
          maintenanceQuantity: maintQty,
          brokenQuantity: brokenQty,
          conditionStatus: derivedStatus,
          note: optimisticRow.note || undefined,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticCreatedAssets((prev) => prev.filter((x) => x.asset_item_id !== tempId));
      });
    } catch (err: any) {
      setOptimisticCreatedAssets((prev) => prev.filter((x) => x.asset_item_id !== tempId));
      notify(err.message, true);
    }
  };

  const handleQuickAssetStatus = async (
    asset: any,
    nextStatus: "GOOD" | "MAINTENANCE_NEEDED" | "BROKEN"
  ) => {
    const id = asset.asset_item_id;
    const total = Math.max(1, Number(asset.quantity || 1));
    const patch =
      nextStatus === "GOOD"
        ? {
            condition_status: "GOOD",
            good_quantity: total,
            maintenance_quantity: 0,
            broken_quantity: 0,
            updated_at: new Date().toISOString(),
          }
        : nextStatus === "MAINTENANCE_NEEDED"
          ? {
              condition_status: "MAINTENANCE_NEEDED",
              good_quantity: Math.max(0, total - 1),
              maintenance_quantity: 1,
              broken_quantity: 0,
              updated_at: new Date().toISOString(),
            }
          : {
              condition_status: "BROKEN",
              good_quantity: Math.max(0, total - 1),
              maintenance_quantity: 0,
              broken_quantity: 1,
              updated_at: new Date().toISOString(),
            };

    setOptimisticAssetEdits((prev) => ({ ...prev, [id]: patch }));
    notify(
      nextStatus === "GOOD"
        ? `Đã nghiệm thu "${asset.asset_name}" đạt trạng thái Hoạt động tốt.`
        : nextStatus === "MAINTENANCE_NEEDED"
          ? `Đã ghi nhận "${asset.asset_name}" cần bảo trì / kiểm tra.`
          : `Đã đánh dấu "${asset.asset_name}" hư hỏng cần thay thế.`
    );

    try {
      await api.request(`/sis/class-assets/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          quantity: total,
          goodQuantity: patch.good_quantity,
          maintenanceQuantity: patch.maintenance_quantity,
          brokenQuantity: patch.broken_quantity,
          conditionStatus: nextStatus,
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticAssetEdits((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAssetEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleSaveAssetEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssetId) return;
    const id = editingAssetId;
    const total = Math.max(1, Number(editAssetDraft.quantity) || 1);
    const maint = Math.max(0, Math.min(total, Number(editAssetDraft.maintenanceQuantity) || 0));
    const broken = Math.max(0, Math.min(total - maint, Number(editAssetDraft.brokenQuantity) || 0));
    const good = Math.max(0, total - maint - broken);
    const status: "GOOD" | "MAINTENANCE_NEEDED" | "BROKEN" =
      broken > 0 ? "BROKEN" : maint > 0 ? "MAINTENANCE_NEEDED" : editAssetDraft.conditionStatus;

    const patch = {
      asset_name: editAssetDraft.assetName.trim(),
      asset_category: editAssetDraft.assetCategory,
      unit: editAssetDraft.unit.trim() || "Chiếc",
      quantity: total,
      good_quantity: good,
      maintenance_quantity: maint,
      broken_quantity: broken,
      condition_status: status,
      note: editAssetDraft.note.trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (!patch.asset_name) {
      notify("Tên tài sản không được để trống.", true);
      return;
    }

    setOptimisticAssetEdits((prev) => ({ ...prev, [id]: patch }));
    setEditingAssetId(null);
    notify(`Đã cập nhật thông tin tài sản "${patch.asset_name}".`);

    try {
      await api.request(`/sis/class-assets/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          assetName: patch.asset_name,
          assetCategory: patch.asset_category,
          unit: patch.unit,
          quantity: total,
          goodQuantity: good,
          maintenanceQuantity: maint,
          brokenQuantity: broken,
          conditionStatus: status,
          note: patch.note || "",
        }),
      });
      void onRefresh().finally(() => {
        setOptimisticAssetEdits((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticAssetEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(err.message, true);
    }
  };

  const handleDeleteAsset = async (asset: any) => {
    const id = asset.asset_item_id;
    setConfirmDeleteAssetId(null);
    setOptimisticDeletedAssetIds((prev) => ({ ...prev, [id]: true }));
    notify(`Đã xóa tài sản "${asset.asset_name}" khỏi danh mục lớp.`);

    try {
      await api.request(`/sis/class-assets/${id}`, { method: "DELETE" });
      void onRefresh().finally(() => {
        setOptimisticDeletedAssetIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      });
    } catch (err: any) {
      setOptimisticDeletedAssetIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      notify(err.message, true);
    }
  };

  const openClassDetail = (classId: string, initialSubTab: ClassDetailSubTab = "STUDENTS") => {
    setSelectedClassId(classId);
    setDetailTab(initialSubTab);
    setShowAddAssetForm(false);
    setShowAddStudentInClass(false);
    setEditingAssetId(null);
    setConfirmDeleteAssetId(null);
    setStuSearch("");
    setAssetSearch("");
    setAssetCatFilter("ALL");
    setAssetStatusFilter("ALL");
  };

  const handleAddStudentToSelectedClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || addingStudentBusy) return;
    const fullName = newClassStuName.trim();
    const code = newClassStuCode.trim();
    if (!fullName || !code) {
      notify("Vui lòng nhập đầy đủ Họ tên học sinh và Mã Bộ GDĐT.", true);
      return;
    }
    setAddingStudentBusy(true);
    try {
      await api.request("/sis/students", {
        method: "POST",
        body: JSON.stringify({
          moetStudentCode: code,
          fullName,
          dateOfBirth: newClassStuDob,
          gender: newClassStuGender,
          classId: selectedClass.class_id,
          guardianName: newClassStuParentName.trim() || undefined,
          guardianPhone: newClassStuParentPhone.trim() || undefined,
        }),
      });
      notify(`Đã thêm học sinh "${fullName}" vào Lớp ${selectedClass.class_name} và đồng bộ toàn hệ thống (Danh sách HS · Sổ điểm).`);
      setNewClassStuName("");
      setNewClassStuCode(`MOET-HS-${Math.floor(261100 + Math.random() * 880)}`);
      setNewClassStuParentName("");
      setNewClassStuParentPhone("");
      setShowAddStudentInClass(false);
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || "Không thể thêm học sinh vào lớp.", true);
    } finally {
      setAddingStudentBusy(false);
    }
  };

  return (
    <div key={`class-mgr-${selectedClass?.class_id || "list"}`} className="space-y-4 ths-view-enter">
      {!selectedClass ? (
        /* ==================== CHẾ ĐỘ 1: DANH SÁCH CÁC LỚP HỌC TRONG TRƯỜNG ==================== */
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs<"CLASSES" | "MOVEMENTS">
              active={topViewTab}
              onChange={setTopViewTab}
              tabs={[
                { id: "CLASSES", label: `Danh sách lớp học (${classes.length})` },
                {
                  id: "MOVEMENTS",
                  label: `Biến động, Lên lớp & Tốt nghiệp (${inactiveStudentsCount})`,
                  badge: studentMovementsCount > 0 ? studentMovementsCount : undefined,
                },
              ]}
            />
          </div>

          {topViewTab === "MOVEMENTS" ? (
            <StudentMovementsPanel sisData={sisData} onRefresh={onRefresh} notify={notify} />
          ) : (
            <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={DoorOpen}
              tone="primary"
              label="Tổng số lớp học"
              value={classes.length}
              description="Bấm vào từng lớp để xem học sinh & tài sản"
              trendLabel="Đang hoạt động"
              trendDirection="up"
            />
            <StatCard
              icon={Users}
              tone="navy"
              label="Tổng sĩ số học sinh"
              value={allStudents.length}
              description="Đồng bộ hồ sơ Bố · Mẹ & bảng điểm từng lớp"
              trendLabel="Chính khóa"
              trendDirection="neutral"
            />
            <StatCard
              icon={Package}
              tone="emerald"
              label="Tài sản phòng học"
              value={totalAssetUnits}
              description={`${allClassAssets.length} hạng mục · Tivi, Quạt, Bàn ghế`}
              trendLabel="Đồng bộ sổ tài sản"
              trendDirection="up"
            />
            <StatCard
              icon={totalIssueItems > 0 ? AlertTriangle : CheckCircle2}
              tone={totalIssueItems > 0 ? "amber" : "emerald"}
              label="Cơ sở vật chất lớp"
              value={totalIssueItems}
              description={
                totalIssueItems > 0
                  ? "Chọn lớp có cảnh báo để kiểm tra ngay"
                  : "100% thiết bị lớp đang hoạt động tốt"
              }
              trendLabel={totalIssueItems > 0 ? "Cần theo dõi" : "Ổn định"}
              trendDirection={totalIssueItems > 0 ? "down" : "up"}
            />
          </div>

          <SectionCard
            title={
              isHomeroomScoped
                ? "Lớp chủ nhiệm của bạn · Học sinh & Tài sản phòng học"
                : "Quản lý Lớp học, Học sinh & Tài sản phòng học"
            }
            subtitle={
              isHomeroomScoped
                ? "Bạn chỉ nhìn thấy và quản lý đúng lớp mình làm chủ nhiệm (học sinh & tài sản lớp đó), không lẫn lộn với các lớp khác."
                : "Bấm trực tiếp vào bất kỳ lớp học nào bên dưới để xem danh sách học sinh, hồ sơ chi tiết học sinh và kiểm kê tài sản lớp (Tivi, Quạt, Điều hòa, Bàn ghế, Bảng, Đèn...)"
            }
            moduleTag={isFullSchoolAuthority ? "Toàn quyền Admin / Hiệu trưởng" : isHomeroomScoped ? "Phạm vi GVCN" : "M3.1 · M3.4"}
          >
            {isFullSchoolAuthority && (
              <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Toàn quyền Quản trị &amp; Hiệu trưởng:</strong> Bạn có quyền xem và quản lý toàn bộ{" "}
                  <strong>{classes.length} lớp học</strong>, toàn bộ hồ sơ học sinh và tài sản phòng học trong trường.
                </span>
              </div>
            )}
            <FilterBar
              searchValue={classSearch}
              onSearchChange={setClassSearch}
              searchPlaceholder="Tìm tên lớp, phòng học, giáo viên chủ nhiệm, tên học sinh hoặc tài sản (Tivi, Quạt, Bàn ghế)..."
              selects={[
                {
                  id: "class-grade-filter",
                  ariaLabel: "Lọc theo khối lớp",
                  value: classGradeFilter,
                  onChange: setClassGradeFilter,
                  options: [
                    { value: "ALL", label: "Tất cả khối lớp" },
                    ...gradeLevels.map((g) => ({ value: String(g), label: `Khối ${g}` })),
                  ],
                },
                {
                  id: "class-health-filter",
                  ariaLabel: "Lọc theo tình trạng tài sản lớp",
                  value: classHealthFilter,
                  onChange: setClassHealthFilter,
                  options: [
                    { value: "ALL", label: "Tất cả tình trạng CSVC" },
                    { value: "ISSUES", label: "Có tài sản cần bảo trì / hư hỏng" },
                    { value: "GOOD", label: "100% tài sản hoạt động tốt" },
                  ],
                },
              ]}
              resultCount={filteredClasses.length}
              totalCount={classes.length}
              onReset={() => {
                setClassSearch("");
                setClassGradeFilter("ALL");
                setClassHealthFilter("ALL");
              }}
            />

            {filteredClasses.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {isHomeroomScoped && classes.length === 0
                  ? "Tài khoản của bạn hiện chưa được phân công chủ nhiệm lớp học nào. Vui lòng liên hệ Ban Giám hiệu hoặc Admin trường."
                  : "Không tìm thấy lớp học nào khớp điều kiện lọc hiện tại."}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredClasses.map((cls) => {
                  const cStudents = studentsByClass.get(cls.class_id) || [];
                  const cAssets = assetsByClass.get(cls.class_id) || [];
                  const cAssetUnits = cAssets.reduce((sum, a) => sum + Number(a.quantity || 0), 0);
                  const maintCount = cAssets.filter((a) => a.condition_status === "MAINTENANCE_NEEDED").length;
                  const brokenCount = cAssets.filter((a) => a.condition_status === "BROKEN").length;
                  const hasIssues = maintCount > 0 || brokenCount > 0;

                  return (
                    <div
                      key={cls.class_id}
                      onClick={() => openClassDetail(cls.class_id, "STUDENTS")}
                      className="group p-4 rounded-xl border border-slate-200 bg-white hover:border-[#2584DB] hover:bg-[#F8FBFF] transition-all cursor-pointer flex flex-col justify-between gap-3.5 shadow-2xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] flex items-center justify-center font-extrabold text-sm shrink-0">
                              {cls.class_name}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-slate-900 group-hover:text-[#0369A1] transition-colors">
                                Lớp {cls.class_name}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                                <span>Khối {cls.grade_level}</span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-0.5 font-mono text-[#0284C7] font-semibold">
                                  <DoorOpen className="w-3 h-3" />
                                  {cls.room_code || "Phòng chính khóa"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {brokenCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-[11px] font-bold">
                              {brokenCount} hỏng
                            </span>
                          ) : maintCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-[11px] font-bold">
                              {maintCount} cần sửa
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] text-[11px] font-bold">
                              CSVC tốt
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                          GV chủ nhiệm:{" "}
                          <strong className="text-slate-900">{cls.homeroom_teacher_name || "Chưa phân công"}</strong>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openClassDetail(cls.class_id, "STUDENTS");
                            }}
                            className="p-2.5 rounded-lg bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] text-left cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-1 text-[#0369A1] font-bold">
                              <Users className="w-3.5 h-3.5" />
                              {cStudents.length} học sinh
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">Xem danh sách &amp; hồ sơ</div>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openClassDetail(cls.class_id, "ASSETS");
                            }}
                            className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                              hasIssues
                                ? "bg-[#FFFBEB] hover:bg-[#FEF3C7] border-[#FDE68A]"
                                : "bg-[#ECFDF5]/70 hover:bg-[#D1FAE5]/70 border-[#A7F3D0]"
                            }`}
                          >
                            <div
                              className={`flex items-center gap-1 font-bold ${
                                hasIssues ? "text-[#92400E]" : "text-[#065F46]"
                              }`}
                            >
                              <Tv className="w-3.5 h-3.5" />
                              {cAssetUnits} thiết bị
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              {cAssets.length} mục (Tivi, Quạt, Bàn ghế...)
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[#E5EAF1] space-y-2">
                        {canManageLifecycle && cStudents.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            {Number(cls.grade_level) >= terminalGradeLevel ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLifecycleModal({
                                    open: true,
                                    initialTab: "GRADUATE",
                                    students: cStudents,
                                    sourceClass: cls,
                                  });
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                <GraduationCap className="w-3.5 h-3.5" />
                                Xét tốt nghiệp cuối cấp ({cStudents.length} HS)
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLifecycleModal({
                                    open: true,
                                    initialTab: "PROMOTE",
                                    students: cStudents,
                                    sourceClass: cls,
                                  });
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#C8E0F8] bg-[#EDF5FD] hover:bg-[#1677D2] hover:text-white text-[#1677D2] text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                <TrendingUp className="w-3.5 h-3.5" />
                                Xét lên Khối {Number(cls.grade_level) + 1} ({cStudents.length} HS)
                              </button>
                            )}
                          </div>
                        )}
                        <div className="flex items-center justify-between text-xs font-bold text-[#1677D2]">
                          <span>Mở không gian Lớp {cls.class_name}</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
            </>
          )}
        </>
      ) : (
        /* ==================== CHẾ ĐỘ 2: CHI TIẾT 1 LỚP HỌC (HỌC SINH + HỒ SƠ + TÀI SẢN LỚP) ==================== */
        (() => {
          const allStudentsOfThisClass = studentsByClass.get(selectedClass.class_id) || [];
          const allAssetsOfThisClass = assetsByClass.get(selectedClass.class_id) || [];
          const classTotalUnits = allAssetsOfThisClass.reduce((s, a) => s + Number(a.quantity || 0), 0);
          const classGoodUnits = allAssetsOfThisClass.reduce((s, a) => s + Number(a.good_quantity || 0), 0);
          const classMaintUnits = allAssetsOfThisClass.reduce((s, a) => s + Number(a.maintenance_quantity || 0), 0);
          const classBrokenUnits = allAssetsOfThisClass.reduce((s, a) => s + Number(a.broken_quantity || 0), 0);
          const classIssueItemCount = allAssetsOfThisClass.filter((a) => a.condition_status !== "GOOD").length;

          return (
            <div className="space-y-4">
              {/* Thanh điều hướng quay lại danh sách lớp + chuyển nhanh sang lớp khác */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#EEF7FF] border border-[#93C5FD]">
                <div className="flex flex-wrap items-center gap-2.5">
                  {(!isHomeroomScoped || classes.length > 1) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassId("");
                        setViewingStudentId(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#3898EC] text-[#0369A1] text-xs font-bold cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Quay lại danh sách lớp học ({classes.length})
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#0369A1] text-white font-bold">
                      Lớp {selectedClass.class_name}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-[#BAE6FD] text-[#0369A1] font-semibold">
                      Khối {selectedClass.grade_level} · Phòng {selectedClass.room_code || "Chính khóa"}
                    </span>
                    <span className="text-slate-700 font-medium">
                      GVCN: <strong className="text-slate-900">{selectedClass.homeroom_teacher_name || "Chưa phân công"}</strong>
                    </span>
                    {isHomeroomScoped && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Lớp bạn chủ nhiệm (quản lý độc lập)
                      </span>
                    )}
                    {isFullSchoolAuthority && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] text-[11px] font-bold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Toàn quyền Admin / Hiệu trưởng
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManageLifecycle && allStudentsOfThisClass.length > 0 && (
                    Number(selectedClass.grade_level) >= terminalGradeLevel ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLifecycleModal({
                            open: true,
                            initialTab: "GRADUATE",
                            students: allStudentsOfThisClass,
                            sourceClass: selectedClass,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                        Xét tốt nghiệp cả lớp ({allStudentsOfThisClass.length} HS)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setLifecycleModal({
                            open: true,
                            initialTab: "PROMOTE",
                            students: allStudentsOfThisClass,
                            sourceClass: selectedClass,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        Xét lên lớp Khối {Number(selectedClass.grade_level) + 1}
                      </button>
                    )
                  )}

                  {(!isHomeroomScoped || classes.length > 1) && (
                    <div className="flex items-center gap-2">
                      <label htmlFor="class-quick-switch" className="text-xs font-bold text-[#16365C]">
                        Đổi lớp xem:
                      </label>
                      <select
                        id="class-quick-switch"
                        value={selectedClass.class_id}
                        onChange={(e) => openClassDetail(e.target.value, detailTab)}
                        className="px-2.5 py-1.5 rounded-[10px] border border-[#E5EAF1] bg-white text-xs font-bold text-[#16365C] cursor-pointer"
                      >
                        {classes.map((c) => (
                          <option key={c.class_id} value={c.class_id}>
                            Lớp {c.class_name} ({(studentsByClass.get(c.class_id) || []).length} HS)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <SegmentedTabs<ClassDetailSubTab>
                active={detailTab}
                onChange={setDetailTab}
                tabs={[
                  {
                    id: "STUDENTS",
                    label: `Học sinh lớp ${selectedClass.class_name} (${allStudentsOfThisClass.length})`,
                  },
                  {
                    id: "ASSETS",
                    label: `Tài sản lớp: Tivi, Quạt, Bàn ghế (${allAssetsOfThisClass.length} mục)`,
                    badge: classIssueItemCount,
                  },
                ]}
              />

              {/* ==================== TAB A: DANH SÁCH HỌC SINH CỦA RIÊNG LỚP ĐANG CHỌN ==================== */}
              {detailTab === "STUDENTS" && (
                <SectionCard
                  title={`Danh sách Học sinh Lớp ${selectedClass.class_name} (${selectedClassStudents.length} học sinh)`}
                  subtitle="Đồng bộ trực tiếp với Danh sách Học sinh toàn trường & Sổ điểm · Bấm vào học sinh để xem hồ sơ hoặc Chuyển / Lên lớp"
                  moduleTag="M3.1 · SIS"
                  noPadding
                  headerRight={
                    canManageLifecycle ? (
                      <button
                        type="button"
                        onClick={() => setShowAddStudentInClass((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {showAddStudentInClass ? "Đóng biểu mẫu" : `Thêm HS vào Lớp ${selectedClass.class_name}`}
                      </button>
                    ) : undefined
                  }
                >
                  {canManageLifecycle && showAddStudentInClass && (
                    <form
                      onSubmit={handleAddStudentToSelectedClass}
                      className="p-4 bg-[#F8FAFD] border-b border-[#E5EAF1] space-y-3"
                    >
                      <div className="text-xs font-bold text-[#16365C]">
                        Tiếp nhận học sinh mới trực tiếp vào Lớp {selectedClass.class_name} (Tự đồng bộ Danh sách HS &amp; Sổ điểm)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          required
                          value={newClassStuName}
                          onChange={(e) => setNewClassStuName(e.target.value)}
                          placeholder="Họ và tên học sinh *"
                          className="px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                        <input
                          type="text"
                          required
                          value={newClassStuCode}
                          onChange={(e) => setNewClassStuCode(e.target.value)}
                          placeholder="Mã HS Bộ GDĐT *"
                          className="px-3 py-2 text-xs font-mono bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                        <div className="flex gap-2">
                          <input
                            type="date"
                            value={newClassStuDob}
                            onChange={(e) => setNewClassStuDob(e.target.value)}
                            className="flex-1 px-2.5 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                          />
                          <select
                            value={newClassStuGender}
                            onChange={(e) => setNewClassStuGender(e.target.value as "Nam" | "Nữ")}
                            className="px-2.5 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                          >
                            <option value="Nam">Nam</option>
                            <option value="Nữ">Nữ</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={newClassStuParentName}
                          onChange={(e) => setNewClassStuParentName(e.target.value)}
                          placeholder="Họ tên phụ huynh (tùy chọn)"
                          className="px-3 py-2 text-xs bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                        <input
                          type="text"
                          value={newClassStuParentPhone}
                          onChange={(e) => setNewClassStuParentPhone(e.target.value)}
                          placeholder="SĐT phụ huynh (tùy chọn)"
                          className="px-3 py-2 text-xs font-mono bg-white border border-[#E5EAF1] rounded-[10px]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddStudentInClass(false)}
                            className="px-3 py-2 rounded-[10px] border border-[#E5EAF1] bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            disabled={addingStudentBusy}
                            className="px-4 py-2 rounded-[10px] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {addingStudentBusy ? "Đang lưu..." : "Lưu & Đồng bộ"}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                  <div className="p-4 border-b border-slate-100">
                    <FilterBar
                      className=""
                      searchValue={stuSearch}
                      onSearchChange={setStuSearch}
                      searchPlaceholder="Tìm họ tên học sinh, mã Bộ GDĐT, tên Bố/Mẹ, số điện thoại..."
                      selects={[
                        {
                          id: "cls-stu-gender",
                          ariaLabel: "Lọc theo giới tính",
                          value: stuGenderFilter,
                          onChange: setStuGenderFilter,
                          options: [
                            { value: "ALL", label: "Tất cả giới tính" },
                            { value: "Nam", label: "Nam" },
                            { value: "Nữ", label: "Nữ" },
                          ],
                        },
                        {
                          id: "cls-stu-exempt",
                          ariaLabel: "Lọc theo miễn giảm chính sách",
                          value: stuExemptFilter,
                          onChange: setStuExemptFilter,
                          options: [
                            { value: "ALL", label: "Tất cả diện thu" },
                            { value: "EXEMPT", label: "Có miễn giảm chính sách" },
                            { value: "NONE", label: "Mức thu chuẩn" },
                          ],
                        },
                      ]}
                      resultCount={selectedClassStudents.length}
                      totalCount={allStudentsOfThisClass.length}
                      onReset={() => {
                        setStuSearch("");
                        setStuGenderFilter("ALL");
                        setStuExemptFilter("ALL");
                      }}
                    />
                  </div>

                  {selectedClassStudents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      {allStudentsOfThisClass.length === 0
                        ? `Chưa có học sinh nào được xếp vào Lớp ${selectedClass.class_name}.`
                        : "Không tìm thấy học sinh nào khớp với từ khóa lọc."}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#EEF7FF] border-b border-[#BAE6FD] text-xs font-bold text-[#0369A1]">
                          <tr>
                            <th className="py-3 px-4">STT</th>
                            <th className="py-3 px-4">Học sinh &amp; Mã Bộ GDĐT</th>
                            <th className="py-3 px-4">Ngày sinh · Giới tính</th>
                            <th className="py-3 px-4">Thông tin Bố · Mẹ &amp; Phụ huynh</th>
                            <th className="py-3 px-4">Học lực &amp; Rèn luyện</th>
                            <th className="py-3 px-4 text-right">Hồ sơ chi tiết</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedClassStudents.map((st, idx) => {
                            const avgScore = avgScoreByStudent.get(st.student_id);
                            return (
                              <tr
                                key={st.student_id}
                                onClick={() => setViewingStudentId(st.student_id)}
                                className="hover:bg-[#F0F9FF]/80 transition-colors cursor-pointer"
                              >
                                <td className="py-3 px-4 font-mono text-xs text-slate-500">{idx + 1}</td>
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900">{st.full_name}</div>
                                  <div className="text-xs font-mono text-slate-500 mt-0.5">{st.moet_student_code}</div>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                                  <div className="font-mono font-medium">{String(st.date_of_birth || "").slice(0, 10)}</div>
                                  <div className="text-slate-500 mt-0.5">{st.gender}</div>
                                </td>
                                <td className="py-3 px-4 text-xs space-y-1">
                                  {st.father_full_name && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="px-1.5 py-0.2 rounded bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] font-bold text-[10px]">
                                        Bố
                                      </span>
                                      <span className="font-semibold text-slate-800">{st.father_full_name}</span>
                                      {st.father_phone && (
                                        <span className="font-mono text-slate-500">({st.father_phone})</span>
                                      )}
                                    </div>
                                  )}
                                  {st.mother_full_name && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="px-1.5 py-0.2 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] font-bold text-[10px]">
                                        Mẹ
                                      </span>
                                      <span className="font-semibold text-slate-800">{st.mother_full_name}</span>
                                      {st.mother_phone && (
                                        <span className="font-mono text-slate-500">({st.mother_phone})</span>
                                      )}
                                    </div>
                                  )}
                                  {!st.father_full_name && !st.mother_full_name && (
                                    <span className="text-slate-600">
                                      {st.guardian_name || "Chưa cập nhật thông tin phụ huynh"}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  <div>
                                    {avgScore ? (
                                      <>
                                        ĐTB môn: <strong className="font-mono text-[#0284C7]">{avgScore}</strong>
                                      </>
                                    ) : (
                                      <span>Học tập: {formatRatingVi(st.academic_rating)}</span>
                                    )}
                                  </div>
                                  <div className="text-slate-500 mt-0.5">
                                    Rèn luyện: <strong>{formatRatingVi(st.conduct_rating) || "Tốt"}</strong>
                                  </div>
                                </td>
                                <td
                                  onClick={(e) => e.stopPropagation()}
                                  className="py-3 px-4 text-right whitespace-nowrap"
                                >
                                  <div className="inline-flex items-center gap-1.5">
                                    {canManageLifecycle && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLifecycleModal({
                                            open: true,
                                            initialTab: "TRANSFER",
                                            students: [st],
                                            sourceClass: selectedClass,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#C8E0F8] bg-[#EDF5FD] hover:bg-[#1677D2] hover:text-white text-[#1677D2] text-xs font-bold transition-colors cursor-pointer"
                                      >
                                        <ArrowRightLeft className="w-3.5 h-3.5" />
                                        Chuyển / Lên lớp
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setViewingStudentId(st.student_id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] border border-[#1677D2] bg-[#1677D2] hover:bg-[#1261AD] text-white text-xs font-bold cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      Xem thông tin HS
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SectionCard>
              )}

              {/* ==================== TAB B: QUẢN LÝ TÀI SẢN PHÒNG HỌC (TIVI, QUẠT, BÀN GHẾ...) ==================== */}
              {detailTab === "ASSETS" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#E0F2FE] border border-[#7DD3FC]">
                      <div className="text-xs font-bold text-[#0369A1]">Tổng thiết bị phòng {selectedClass.room_code || selectedClass.class_name}</div>
                      <div className="text-xl font-extrabold font-mono text-[#0C4A6E] mt-1">
                        {classTotalUnits}{" "}
                        <span className="text-xs font-semibold">({allAssetsOfThisClass.length} hạng mục)</span>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#6EE7B7]">
                      <div className="text-xs font-bold text-[#065F46]">Đang hoạt động tốt</div>
                      <div className="text-xl font-extrabold font-mono text-[#064E3B] mt-1">{classGoodUnits}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D]">
                      <div className="text-xs font-bold text-[#92400E]">Cần bảo trì / kiểm tra</div>
                      <div className="text-xl font-extrabold font-mono text-[#78350F] mt-1">{classMaintUnits}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5]">
                      <div className="text-xs font-bold text-[#B91C1C]">Hư hỏng cần thay thế</div>
                      <div className="text-xl font-extrabold font-mono text-[#991B1B] mt-1">{classBrokenUnits}</div>
                    </div>
                  </div>

                  <SectionCard
                    title={`Danh mục Tài sản Lớp ${selectedClass.class_name} (Phòng ${selectedClass.room_code || "Chính khóa"})`}
                    subtitle="Quản lý số lượng và tình trạng sử dụng Tivi, Quạt, Điều hòa, Bàn ghế học sinh/GV, Bảng, Đèn chiếu sáng của riêng lớp này"
                    moduleTag="M3.4 · CSVC LỚP"
                    noPadding
                    headerRight={
                      canManageAssets ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssetId(null);
                            setShowAddAssetForm((v) => !v);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {showAddAssetForm ? "Đóng biểu mẫu" : "Thêm tài sản lớp"}
                        </button>
                      ) : undefined
                    }
                  >
                    {canManageAssets && showAddAssetForm && (
                      <form
                        onSubmit={handleAddClassAsset}
                        className="p-4 bg-[#F0F9FF] border-b border-[#BAE6FD] space-y-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-[#0369A1]">
                            Thêm tài sản mới cho Lớp {selectedClass.class_name} (Bấm chọn nhanh mẫu bên dưới để đỡ nhập tay)
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {ASSET_QUICK_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setNewAssetName(preset.assetName);
                                setNewAssetCategory(preset.assetCategory);
                                setNewAssetUnit(preset.unit);
                                setNewAssetQty(preset.quantity);
                                setNewAssetMaintQty("0");
                                setNewAssetBrokenQty("0");
                                setNewAssetStatus("GOOD");
                                setNewAssetNote(preset.note);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] text-xs font-bold cursor-pointer transition-colors"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                          <div className="lg:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tên tài sản *</label>
                            <input
                              required
                              value={newAssetName}
                              onChange={(e) => setNewAssetName(e.target.value)}
                              placeholder="VD: Tivi thông minh 65 inch, Quạt trần, Bộ bàn ghế..."
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Nhóm tài sản</label>
                            <select
                              value={newAssetCategory}
                              onChange={(e) => setNewAssetCategory(e.target.value)}
                              className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                              {Object.entries(ASSET_CATEGORY_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tổng số lượng &amp; ĐVT</label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min="1"
                                max="500"
                                value={newAssetQty}
                                onChange={(e) => setNewAssetQty(e.target.value)}
                                className="w-20 px-2.5 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                              />
                              <input
                                value={newAssetUnit}
                                onChange={(e) => setNewAssetUnit(e.target.value)}
                                placeholder="Chiếc / Bộ"
                                className="flex-1 min-w-0 px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">SL Cần sửa / Hỏng</label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min="0"
                                value={newAssetMaintQty}
                                onChange={(e) => setNewAssetMaintQty(e.target.value)}
                                title="Số lượng cần bảo trì"
                                placeholder="Sửa"
                                className="w-1/2 px-2 py-2 text-xs font-mono border border-[#FCD34D] rounded-lg bg-white"
                              />
                              <input
                                type="number"
                                min="0"
                                value={newAssetBrokenQty}
                                onChange={(e) => setNewAssetBrokenQty(e.target.value)}
                                title="Số lượng hư hỏng"
                                placeholder="Hỏng"
                                className="w-1/2 px-2 py-2 text-xs font-mono border border-[#FCA5A5] rounded-lg bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tình trạng chung</label>
                            <select
                              value={newAssetStatus}
                              onChange={(e) => setNewAssetStatus(e.target.value as any)}
                              className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="GOOD">Hoạt động tốt</option>
                              <option value="MAINTENANCE_NEEDED">Cần bảo trì</option>
                              <option value="BROKEN">Hư hỏng</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2 lg:col-span-6">
                            <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú kiểm kê / Bảo trì</label>
                            <input
                              value={newAssetNote}
                              onChange={(e) => setNewAssetNote(e.target.value)}
                              placeholder="VD: Vị trí lắp đặt, tình trạng cụ thể, ngày bảo dưỡng gần nhất..."
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddAssetForm(false)}
                            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border border-[#1B70C0] text-white text-xs font-bold cursor-pointer"
                          >
                            Lưu tài sản vào Lớp {selectedClass.class_name}
                          </button>
                        </div>
                      </form>
                    )}

                    {canManageAssets && editingAssetId && (
                      <form
                        onSubmit={handleSaveAssetEdit}
                        className="p-4 bg-[#FFFBEB] border-b border-[#FDE68A] space-y-3"
                      >
                        <div className="text-xs font-bold text-[#92400E]">Chỉnh sửa số lượng &amp; tình trạng tài sản lớp</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                          <div className="lg:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tên tài sản *</label>
                            <input
                              required
                              value={editAssetDraft.assetName}
                              onChange={(e) => setEditAssetDraft((p) => ({ ...p, assetName: e.target.value }))}
                              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Nhóm</label>
                            <select
                              value={editAssetDraft.assetCategory}
                              onChange={(e) => setEditAssetDraft((p) => ({ ...p, assetCategory: e.target.value }))}
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                              {Object.entries(ASSET_CATEGORY_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tổng SL &amp; ĐVT</label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min="1"
                                max="500"
                                value={editAssetDraft.quantity}
                                onChange={(e) => setEditAssetDraft((p) => ({ ...p, quantity: e.target.value }))}
                                className="w-18 px-2 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                              />
                              <input
                                value={editAssetDraft.unit}
                                onChange={(e) => setEditAssetDraft((p) => ({ ...p, unit: e.target.value }))}
                                className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">SL Cần sửa / Hỏng</label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min="0"
                                value={editAssetDraft.maintenanceQuantity}
                                onChange={(e) =>
                                  setEditAssetDraft((p) => ({ ...p, maintenanceQuantity: e.target.value }))
                                }
                                className="w-1/2 px-2 py-1.5 text-xs font-mono border border-[#FCD34D] rounded-lg bg-white"
                              />
                              <input
                                type="number"
                                min="0"
                                value={editAssetDraft.brokenQuantity}
                                onChange={(e) => setEditAssetDraft((p) => ({ ...p, brokenQuantity: e.target.value }))}
                                className="w-1/2 px-2 py-1.5 text-xs font-mono border border-[#FCA5A5] rounded-lg bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Tình trạng</label>
                            <select
                              value={editAssetDraft.conditionStatus}
                              onChange={(e) =>
                                setEditAssetDraft((p) => ({ ...p, conditionStatus: e.target.value as any }))
                              }
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="GOOD">Hoạt động tốt</option>
                              <option value="MAINTENANCE_NEEDED">Cần bảo trì</option>
                              <option value="BROKEN">Hư hỏng</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2 lg:col-span-6">
                            <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
                            <input
                              value={editAssetDraft.note}
                              onChange={(e) => setEditAssetDraft((p) => ({ ...p, note: e.target.value }))}
                              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingAssetId(null)}
                            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] border border-[#92400E] text-white text-xs font-bold cursor-pointer"
                          >
                            Lưu cập nhật tài sản
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="p-4 border-b border-slate-100">
                      <FilterBar
                        className=""
                        searchValue={assetSearch}
                        onSearchChange={setAssetSearch}
                        searchPlaceholder="Tìm Tivi, Quạt, Điều hòa, Bàn ghế, Bảng, Đèn..."
                        selects={[
                          {
                            id: "cls-asset-cat",
                            ariaLabel: "Lọc theo nhóm tài sản",
                            value: assetCatFilter,
                            onChange: setAssetCatFilter,
                            options: [
                              { value: "ALL", label: "Tất cả nhóm tài sản" },
                              ...Object.entries(ASSET_CATEGORY_META).map(([k, v]) => ({ value: k, label: v.label })),
                            ],
                          },
                          {
                            id: "cls-asset-status",
                            ariaLabel: "Lọc theo tình trạng tài sản",
                            value: assetStatusFilter,
                            onChange: setAssetStatusFilter,
                            options: [
                              { value: "ALL", label: "Tất cả tình trạng" },
                              { value: "GOOD", label: "Hoạt động tốt" },
                              { value: "MAINTENANCE_NEEDED", label: "Cần bảo trì" },
                              { value: "BROKEN", label: "Hư hỏng" },
                            ],
                          },
                        ]}
                        resultCount={selectedClassAssets.length}
                        totalCount={allAssetsOfThisClass.length}
                        onReset={() => {
                          setAssetSearch("");
                          setAssetCatFilter("ALL");
                          setAssetStatusFilter("ALL");
                        }}
                      />
                    </div>

                    {selectedClassAssets.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        Chưa có tài sản nào khớp bộ lọc. Bấm <strong>"Thêm tài sản lớp"</strong> ở góc phải để bổ sung Tivi, Quạt, Bàn ghế...
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#EEF7FF] border-b border-[#BAE6FD] text-xs font-bold text-[#0369A1]">
                            <tr>
                              <th className="py-3 px-4">Tài sản &amp; Mã kiểm kê</th>
                              <th className="py-3 px-4">Nhóm</th>
                              <th className="py-3 px-4">Số lượng &amp; Hiện trạng</th>
                              <th className="py-3 px-4">Tình trạng</th>
                              {canManageAssets && <th className="py-3 px-4 text-right">Thao tác</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedClassAssets.map((a) => {
                              const meta = ASSET_CATEGORY_META[a.asset_category] || ASSET_CATEGORY_META.OTHER;
                              const CatIcon = meta.icon;
                              const total = Math.max(1, Number(a.quantity || 1));
                              const goodPct = Math.round((Number(a.good_quantity || 0) / total) * 100);
                              const isConfirmDel = confirmDeleteAssetId === a.asset_item_id;

                              return (
                                <tr key={a.asset_item_id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="py-3.5 px-4">
                                    <div className="font-bold text-slate-900">{a.asset_name}</div>
                                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                                      {a.asset_code && <span className="font-mono text-[#0284C7]">{a.asset_code}</span>}
                                      {a.note && <span>· {a.note}</span>}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-bold ${meta.badgeClass}`}
                                    >
                                      <CatIcon className="w-3.5 h-3.5" />
                                      {meta.shortLabel}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="text-xs font-bold text-slate-900">
                                      Tổng: <span className="font-mono">{a.quantity}</span> {a.unit || "Chiếc"}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] mt-0.5">
                                      <span className="text-[#065F46] font-semibold">Tốt: {a.good_quantity}</span>
                                      {Number(a.maintenance_quantity || 0) > 0 && (
                                        <span className="text-[#92400E] font-bold">
                                          · Bảo trì: {a.maintenance_quantity}
                                        </span>
                                      )}
                                      {Number(a.broken_quantity || 0) > 0 && (
                                        <span className="text-[#B91C1C] font-bold">· Hỏng: {a.broken_quantity}</span>
                                      )}
                                    </div>
                                    <div className="w-32 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1">
                                      <div
                                        className={`h-full rounded-full ${
                                          a.condition_status === "BROKEN"
                                            ? "bg-[#DC2626]"
                                            : a.condition_status === "MAINTENANCE_NEEDED"
                                              ? "bg-[#F59E0B]"
                                              : "bg-[#10B981]"
                                        }`}
                                        style={{ width: `${goodPct}%` }}
                                      />
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 whitespace-nowrap">
                                    {a.condition_status === "GOOD" ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] text-xs font-bold">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Hoạt động tốt
                                      </span>
                                    ) : a.condition_status === "MAINTENANCE_NEEDED" ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold">
                                        <Wrench className="w-3.5 h-3.5" />
                                        Cần bảo trì
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] text-xs font-bold">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Hư hỏng
                                      </span>
                                    )}
                                  </td>
                                  {canManageAssets && (
                                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                      {isConfirmDel ? (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteAsset(a)}
                                            className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#991B1B] border border-[#991B1B] text-white text-xs font-bold cursor-pointer"
                                          >
                                            Xác nhận xóa
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteAssetId(null)}
                                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                          >
                                            Hủy
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="inline-flex items-center gap-1.5">
                                          {a.condition_status === "GOOD" ? (
                                            <button
                                              type="button"
                                              onClick={() => handleQuickAssetStatus(a, "MAINTENANCE_NEEDED")}
                                              className="px-2.5 py-1 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] hover:bg-[#D97706] hover:text-white text-[#92400E] text-xs font-bold cursor-pointer"
                                            >
                                              Báo bảo trì
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => handleQuickAssetStatus(a, "GOOD")}
                                              className="px-2.5 py-1 rounded-lg border border-[#10B981] bg-[#ECFDF5] hover:bg-[#059669] hover:text-white text-[#065F46] text-xs font-bold cursor-pointer"
                                            >
                                              Đã sửa tốt
                                            </button>
                                          )}

                                          <button
                                            type="button"
                                            onClick={() => {
                                              setShowAddAssetForm(false);
                                              setConfirmDeleteAssetId(null);
                                              setEditingAssetId(a.asset_item_id);
                                              setEditAssetDraft({
                                                assetName: a.asset_name || "",
                                                assetCategory: a.asset_category || "OTHER",
                                                unit: a.unit || "Chiếc",
                                                quantity: String(a.quantity ?? 1),
                                                maintenanceQuantity: String(a.maintenance_quantity ?? 0),
                                                brokenQuantity: String(a.broken_quantity ?? 0),
                                                conditionStatus: a.condition_status || "GOOD",
                                                note: a.note || "",
                                              });
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#3898EC] bg-[#E0F2FE] hover:bg-[#2584DB] hover:text-white text-[#0369A1] text-xs font-bold cursor-pointer"
                                          >
                                            <Pencil className="w-3 h-3" />
                                            Sửa
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteAssetId(a.asset_item_id)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#F87171] bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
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
                  </SectionCard>
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* ==================== MODAL XEM HỒ SƠ CHI TIẾT HỌC SINH (BỐ, MẸ, PHỤ HUYNH & BẢNG ĐIỂM) ==================== */}
      {viewingStudent && (() => {
        const vAvgScore = avgScoreByStudent.get(viewingStudent.student_id);
        const vExemptPct = Number(viewingStudent.policy_exemption_pct || 0);
        const vTeacherName =
          viewingStudent.homeroom_teacher_name || selectedClass?.homeroom_teacher_name || "Đang cập nhật";
        const vRoomCode = viewingStudent.room_code || selectedClass?.room_code || "Phòng chính khóa";

        return (
          <div
            onClick={() => setViewingStudentId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label={`Hồ sơ chi tiết học sinh ${viewingStudent.full_name}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-[#7DD3FC] shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 bg-[#EEF7FF] border-b border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#2584DB] text-white flex items-center justify-center font-bold shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{viewingStudent.full_name}</h3>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0284C7] border border-[#7DD3FC] text-xs font-bold">
                        Lớp {viewingStudent.class_name || selectedClass?.class_name || "—"}
                      </span>
                      <StatusBadge code="ACTIVE" customLabel="Đang theo học" />
                    </div>
                    <p className="text-xs text-slate-600 font-mono mt-0.5">
                      Mã định danh Bộ GDĐT: <strong>{viewingStudent.moet_student_code}</strong> · Phòng học: {vRoomCode}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setViewingStudentId(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Đóng
                </button>
              </div>

              <div className="overflow-y-auto p-5 space-y-5 flex-1">
                {/* 1. Thông tin cá nhân học sinh */}
                <div>
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                    1. Thông tin Học sinh &amp; Kết quả rèn luyện
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Họ và tên học sinh</div>
                      <div className="font-bold text-slate-900 mt-0.5">{viewingStudent.full_name}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Ngày sinh &amp; Giới tính</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        <span className="font-mono">{String(viewingStudent.date_of_birth || "").slice(0, 10)}</span> ·{" "}
                        {viewingStudent.gender}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Giáo viên chủ nhiệm</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{vTeacherName}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Kết quả học tập &amp; Rèn luyện</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {vAvgScore ? `ĐTB: ${vAvgScore}` : formatRatingVi(viewingStudent.academic_rating)} · RL:{" "}
                        {formatRatingVi(viewingStudent.conduct_rating) || "Tốt"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Chính sách miễn giảm</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {vExemptPct > 0 ? `Miễn giảm ${vExemptPct}% học phí` : "Mức thu chuẩn"}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs text-slate-500">Địa chỉ thường trú gia đình</div>
                      <div className="font-semibold text-slate-900 mt-0.5 text-xs">
                        {viewingStudent.family_address || "Chưa cập nhật địa chỉ"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Thông tin Bố & Mẹ */}
                <div>
                  <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                    2. Thông tin Gia đình (Bố · Mẹ &amp; Phụ huynh)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] space-y-1.5">
                      <div className="font-bold text-[#0369A1] text-sm">Thông tin Bố</div>
                      <div>
                        Họ và tên:{" "}
                        <strong className="text-slate-900">{viewingStudent.father_full_name || "Chưa cập nhật"}</strong>
                      </div>
                      <div>
                        Nghề nghiệp:{" "}
                        <strong className="text-slate-800">{viewingStudent.father_occupation || "—"}</strong>
                      </div>
                      <div>
                        Điện thoại:{" "}
                        <strong className="font-mono text-slate-900">{viewingStudent.father_phone || "—"}</strong>
                      </div>
                      <div>
                        Email:{" "}
                        <strong className="font-mono text-slate-700">{viewingStudent.father_email || "—"}</strong>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-1.5">
                      <div className="font-bold text-[#065F46] text-sm">Thông tin Mẹ</div>
                      <div>
                        Họ và tên:{" "}
                        <strong className="text-slate-900">{viewingStudent.mother_full_name || "Chưa cập nhật"}</strong>
                      </div>
                      <div>
                        Nghề nghiệp:{" "}
                        <strong className="text-slate-800">{viewingStudent.mother_occupation || "—"}</strong>
                      </div>
                      <div>
                        Điện thoại:{" "}
                        <strong className="font-mono text-slate-900">{viewingStudent.mother_phone || "—"}</strong>
                      </div>
                      <div>
                        Email:{" "}
                        <strong className="font-mono text-slate-700">{viewingStudent.mother_email || "—"}</strong>
                      </div>
                    </div>
                  </div>

                  {viewingStudent.guardian_name && (
                    <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        Người đại diện Cổng Phụ huynh:{" "}
                        <strong className="text-slate-900">{viewingStudent.guardian_name}</strong>{" "}
                        {viewingStudent.guardian_relationship ? `(${viewingStudent.guardian_relationship})` : ""}
                      </div>
                      <div className="font-mono text-slate-600">
                        {viewingStudent.guardian_phone || ""} {viewingStudent.guardian_email ? `· ${viewingStudent.guardian_email}` : ""}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Bảng điểm chi tiết các môn của học sinh */}
                {viewingStudentScores.length > 0 && (
                  <div>
                    <div className="text-xs font-bold text-[#0369A1] uppercase tracking-wide mb-2.5">
                      3. Kết quả Sổ điểm các môn học kỳ hiện tại ({viewingStudentScores.length} môn)
                    </div>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                          <tr>
                            <th className="py-2.5 px-3">Môn học</th>
                            <th className="py-2.5 px-2 text-center">TX1</th>
                            <th className="py-2.5 px-2 text-center">TX2</th>
                            <th className="py-2.5 px-2 text-center">TX3</th>
                            <th className="py-2.5 px-2 text-center">Giữa kỳ</th>
                            <th className="py-2.5 px-2 text-center">Cuối kỳ</th>
                            <th className="py-2.5 px-2.5 text-center">ĐTB kỳ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {viewingStudentScores.map((g: any) => (
                            <tr key={g.entry_id}>
                              <td className="py-2 px-3 font-semibold text-[#0284C7]">
                                {SUBJECT_NAMES[g.subject_code] || g.subject_code}
                              </td>
                              <td className="py-2 px-2 text-center font-mono">{g.tx1 ?? "—"}</td>
                              <td className="py-2 px-2 text-center font-mono">{g.tx2 ?? "—"}</td>
                              <td className="py-2 px-2 text-center font-mono">{g.tx3 ?? "—"}</td>
                              <td className="py-2 px-2 text-center font-mono">{g.midterm_score ?? "—"}</td>
                              <td className="py-2 px-2 text-center font-mono">{g.final_score ?? "—"}</td>
                              <td className="py-2 px-2.5 text-center font-mono font-bold text-[#065F46]">
                                {g.semester_avg ?? "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <StudentLifecycleModal
        open={lifecycleModal.open}
        onClose={() => setLifecycleModal((prev) => ({ ...prev, open: false }))}
        initialTab={lifecycleModal.initialTab}
        targetStudents={lifecycleModal.students}
        sourceClass={lifecycleModal.sourceClass}
        allClasses={rawClasses}
        schoolLevel={sisData?.school?.school_level}
        terminalGradeLevel={terminalGradeLevel}
        onSuccess={onRefresh}
        notify={notify}
      />
    </div>
  );
}
