export interface TutorRagMaterial {
  material_id: string;
  title: string;
  topic_gdpt2018: string;
  subject_code?: string;
  summary_for_rag: string;
}

export interface StudentAcademicSnapshot {
  schoolName?: string;
  className?: string;
  gradeLevel?: number;
  activeAssignments: Array<{
    title: string;
    subjectCode: string;
    pedagogicalStep: string;
    rubricCriteria: string;
    dueAt: string;
    submitted: boolean;
    rubricScore: number | null;
  }>;
  subjectAverages: Array<{
    subjectCode: string;
    semesterAvg: number | null;
    teacherComment: string | null;
  }>;
  openExams: Array<{
    title: string;
    subjectCode: string;
    durationMinutes: number;
  }>;
}

export interface TutorChatTurn {
  role: "user" | "assistant";
  content: string;
}

const SUBJECT_NAMES: Record<string, string> = {
  TOAN: "Toán học",
  NGU_VAN: "Ngữ văn",
  TIN_AI: "Tin học & AI",
  TIENG_ANH: "Tiếng Anh",
  VAT_LY: "Vật lí",
  HOA_HOC: "Hóa học",
  SINH_HOC: "Sinh học",
  LICH_SU: "Lịch sử",
};

function foldVi(input: string): string {
  return input
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/**
 * Xếp hạng học liệu chuẩn LCMS theo mức độ khớp thực sự với câu hỏi (chỉ trích dẫn khi thực sự liên quan!)
 */
export function rankRelevantMaterials(query: string, materials: TutorRagMaterial[]): TutorRagMaterial[] {
  const qFold = foldVi(query);
  const STOPWORDS = new Set([
    "cho",
    "em",
    "hoi",
    "cua",
    "nhu",
    "the",
    "nao",
    "voi",
    "trong",
    "nay",
    "bai",
    "tap",
    "toi",
    "ban",
    "minh",
    "lam",
    "sao",
    "nhung",
    "hien",
    "tai",
    "gom",
    "can",
    "giup",
    "huong",
    "dan",
    "cach",
    "giai",
    "thich",
    "hieu",
  ]);
  const tokens = qFold.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));

  if (tokens.length === 0) return [];

  const scored = materials
    .map((m) => {
      const hayTitle = foldVi(`${m.title} ${m.topic_gdpt2018}`);
      const hayBody = foldVi(m.summary_for_rag || "");
      let score = 0;
      for (const tk of tokens) {
        if (hayTitle.includes(tk)) score += 3;
        if (hayBody.includes(tk)) score += 1.5;
      }
      if (/parabol|bac hai|dinh|ham so|delta|tam thuc/.test(qFold) && m.subject_code === "TOAN") score += 5;
      if (/nghi luan|doc hieu|van ban|mo bai|than bai|tu tu/.test(qFold) && m.subject_code === "NGU_VAN") score += 5;
      if (/dao duc ai|thien kien|qd 3439|thuat toan|nhi phan|sap xep|python/.test(qFold) && m.subject_code === "TIN_AI")
        score += 5;
      return { material: m, score };
    })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((s) => s.material);
}

/**
 * Phân tích biểu thức hàm số / phương trình / bất phương trình bậc hai thực tế trong câu hỏi của học sinh
 * Ví dụ: "y = 2x² - 8x + 5", "x^2 - 4x + 3 = 0", "-x^2 + 6x - 5 > 0"
 */
function tryAnalyzeQuadratic(rawText: string): string | null {
  const normalized = rawText
    .replace(/²/g, "^2")
    .replace(/−/g, "-")
    .replace(/\s+/g, "");

  const quadRegex = /([+-]?\d*(?:\.\d+)?)x\^2([+-]\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?(?:([=<>≤≥]+)(-?\d+(?:\.\d+)?))?/i;
  const match = normalized.match(quadRegex);
  if (!match) {
    // Dạng khuyết b hoặc khuyết c: ax^2 + c hoặc ax^2 + bx
    const shortB = normalized.match(/([+-]?\d*(?:\.\d+)?)x\^2([+-]\d+(?:\.\d+)?)(?![x\d])/i);
    const shortC = normalized.match(/([+-]?\d*(?:\.\d+)?)x\^2([+-]\d*(?:\.\d+)?)x(?![\d])/i);
    if (!shortB && !shortC) return null;

    const parseCoeff = (s: string | undefined, emptyVal: number) => {
      if (!s || s === "+") return emptyVal;
      if (s === "-") return -emptyVal;
      return Number(s);
    };

    const a = parseCoeff(shortB ? shortB[1] : shortC![1], 1);
    const b = shortC ? parseCoeff(shortC[2], 1) : 0;
    const c = shortB ? Number(shortB[2]) : 0;
    if (!Number.isFinite(a) || a === 0) return null;
    return formatQuadraticSocraticGuide(a, b, c, null);
  }

  const parseLead = (s: string | undefined) => {
    if (!s || s === "+") return 1;
    if (s === "-") return -1;
    return Number(s);
  };

  const a = parseLead(match[1]);
  const b = parseLead(match[2]);
  let c = match[3] ? Number(match[3]) : 0;
  const op = match[4] || null;
  const rhs = match[5] ? Number(match[5]) : 0;
  if (op && Number.isFinite(rhs)) {
    c = c - rhs;
  }

  if (!Number.isFinite(a) || a === 0 || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  return formatQuadraticSocraticGuide(a, b, c, op);
}

function fmtNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatQuadraticSocraticGuide(a: number, b: number, c: number, operator: string | null): string {
  const delta = b * b - 4 * a * c;
  const xVertex = -b / (2 * a);
  const yVertex = -delta / (4 * a);
  const exprStr = `${a === 1 ? "" : a === -1 ? "-" : fmtNum(a)}x² ${b >= 0 ? `+ ${fmtNum(b)}x` : `- ${fmtNum(Math.abs(b))}x`} ${
    c >= 0 ? `+ ${fmtNum(c)}` : `- ${fmtNum(Math.abs(c))}`
  }`;

  const lines: string[] = [
    `Chào em! Gia sư AI đã nhận diện được biểu thức bậc hai **f(x) = ${exprStr}** trong câu hỏi của em. Thay vì chép sẵn kết quả cuối, thầy/cô AI gợi mở từng bước để em tự làm chủ bài toán nhé:`,
    "",
    `**Bước 1 — Xác định các hệ số:**`,
    `• Hệ số **a = ${fmtNum(a)}** (${a > 0 ? "a > 0 nên bề lõm Parabol hướng lên trên" : "a < 0 nên bề lõm Parabol hướng xuống dưới"}), **b = ${fmtNum(b)}**, **c = ${fmtNum(c)}**.`,
  ];

  if (!operator) {
    lines.push(
      "",
      `**Bước 2 — Tìm tọa độ đỉnh I và trục đối xứng của Parabol:**`,
      `• Áp dụng công thức hoành độ đỉnh: **x_I = -b / (2a) = -(${fmtNum(b)}) / (2 · ${fmtNum(a)}) = ${fmtNum(xVertex)}**.`,
      `• Thay x = ${fmtNum(xVertex)} vào hàm số để tính tung độ đỉnh **y_I**: em thử nhẩm lại xem có ra **y_I = ${fmtNum(yVertex)}** không nhé!`,
      `• Trục đối xứng là đường thẳng **x = ${fmtNum(xVertex)}**.`,
      "",
      `**Bước 3 — Kết luận chiều biến thiên & Cực trị:**`,
      a > 0
        ? `• Vì **a = ${fmtNum(a)} > 0**, hàm số **nghịch biến** trên khoảng **(-∞; ${fmtNum(xVertex)})**, **đồng biến** trên khoảng **(${fmtNum(xVertex)}; +∞)** và đạt **giá trị nhỏ nhất bằng ${fmtNum(yVertex)}** tại x = ${fmtNum(xVertex)}.`
        : `• Vì **a = ${fmtNum(a)} < 0**, hàm số **đồng biến** trên khoảng **(-∞; ${fmtNum(xVertex)})**, **nghịch biến** trên khoảng **(${fmtNum(xVertex)}; +∞)** và đạt **giá trị lớn nhất bằng ${fmtNum(yVertex)}** tại x = ${fmtNum(xVertex)}.`
    );
  } else {
    lines.push(
      "",
      `**Bước 2 — Xét biệt thức Δ = b² - 4ac:**`,
      `• Thay số: **Δ = (${fmtNum(b)})² - 4 · (${fmtNum(a)}) · (${fmtNum(c)}) = ${fmtNum(delta)}**.`
    );
    if (delta > 0) {
      const sqrtD = Math.sqrt(delta);
      const r1 = (-b - sqrtD) / (2 * a);
      const r2 = (-b + sqrtD) / (2 * a);
      const x1 = Math.min(r1, r2);
      const x2 = Math.max(r1, r2);
      lines.push(
        `• Vì **Δ > 0**, tam thức có 2 nghiệm phân biệt: **x₁ ≈ ${fmtNum(x1)}** và **x₂ ≈ ${fmtNum(x2)}**.`,
        "",
        `**Bước 3 — Quy tắc xét dấu ("Trong trái, ngoài cùng"):**`,
        operator === "="
          ? `• Em hãy thay ngược lại x₁ và x₂ vào phương trình ban đầu để kiểm chứng nghiệm nhé!`
          : `• Trong khoảng hai nghiệm **(${fmtNum(x1)}; ${fmtNum(x2)})**, f(x) mang dấu **trái với dấu của a (${a > 0 ? "âm" : "dương"})**; ngoài khoảng hai nghiệm, f(x) **cùng dấu với a (${a > 0 ? "dương" : "âm"})**. Từ dấu bất đẳng thức **"${operator} 0"**, em chọn khoảng nghiệm phù hợp nhé!`
      );
    } else if (delta === 0) {
      lines.push(
        `• Vì **Δ = 0**, biểu thức có nghiệm kép **x₀ = -b / (2a) = ${fmtNum(xVertex)}** và luôn cùng dấu với **a = ${fmtNum(a)}** với mọi x ≠ ${fmtNum(xVertex)}.`
      );
    } else {
      lines.push(
        `• Vì **Δ = ${fmtNum(delta)} < 0**, phương trình vô nghiệm thực và biểu thức **f(x) luôn cùng dấu với a (${a > 0 ? "> 0" : "< 0"})** trên toàn bộ tập ℝ.`
      );
    }
  }

  lines.push("", `💡 *Câu hỏi gợi mở tiếp theo:* Em có muốn tự thử tìm giao điểm của đồ thị với trục tung Oy (x = 0) và trục hoành Ox (y = 0) rồi gửi kết quả để thầy/cô AI kiểm tra giúp không?`);
  return lines.join("\n");
}

/**
 * Phân tích phương trình bậc nhất ax + b = c hoặc phép tính số học trực tiếp
 */
function tryAnalyzeLinearOrArithmetic(rawText: string): string | null {
  const clean = rawText.replace(/−/g, "-").trim();

  // Phương trình bậc nhất ax + b = c
  const linMatch = clean.replace(/\s+/g, "").match(/^([+-]?\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?=([+-]?\d+(?:\.\d+)?)$/i);
  if (linMatch) {
    const aStr = linMatch[1];
    const a = !aStr || aStr === "+" ? 1 : aStr === "-" ? -1 : Number(aStr);
    const b = linMatch[2] ? Number(linMatch[2]) : 0;
    const c = Number(linMatch[3]);
    if (Number.isFinite(a) && a !== 0 && Number.isFinite(b) && Number.isFinite(c)) {
      const rhs = c - b;
      const x = rhs / a;
      return [
        `Ta cùng giải từng bước phương trình bậc nhất **${clean}** nhé:`,
        `• **Bước 1 (Chuyển vế đổi dấu):** Giữ hạng tử chứa ẩn x ở vế trái, chuyển ${fmtNum(b)} sang vế phải: **${fmtNum(a)}x = ${fmtNum(c)} - (${fmtNum(b)}) = ${fmtNum(rhs)}**.`,
        `• **Bước 2 (Chia hai vế cho hệ số a = ${fmtNum(a)}):** **x = ${fmtNum(rhs)} / ${fmtNum(a)} = ${fmtNum(x)}**.`,
        `• **Bước 3 (Thử lại):** Em thay x = ${fmtNum(x)} vào vế trái xem có đúng bằng ${fmtNum(c)} không nhé!`,
      ].join("\n");
    }
  }

  // Phép tính số học thuần túy (VD: "125 * 8 + 40 bằng mấy", "2^10 là bao nhiêu")
  const mathCandidate = clean
    .replace(/bằng bao nhiêu|bang bao nhieu|bằng mấy|bang may|là bao nhiêu|tính giúp|tinh giup|tính|tinh|\?|=/gi, "")
    .replace(/×|x(?=\s*\d)/gi, "*")
    .replace(/÷|:/g, "/")
    .replace(/\^/g, "**")
    .trim();

  if (/^[\d\s()+\-*/.**]+$/.test(mathCandidate) && /[\d]/.test(mathCandidate) && /[+\-*/]/.test(mathCandidate)) {
    try {
      const result = Function(`"use strict"; return (${mathCandidate});`)();
      if (typeof result === "number" && Number.isFinite(result)) {
        const displayExpr = mathCandidate.replace(/\*\*/g, "^");
        return [
          `Kết quả phép tính **${displayExpr}** bằng **${fmtNum(result)}**.`,
          "",
          `📌 **Lưu ý quy tắc thứ tự thực hiện phép tính:**`,
          `1. Thực hiện biểu thức trong ngoặc \`(...)\` trước.`,
          `2. Tính lũy thừa (\`^\`), sau đó đến nhân chia (\`*\`, \`/\`), cuối cùng là cộng trừ (\`+\`, \`-\`) từ trái sang phải.`,
        ].join("\n");
      }
    } catch {
      // Không phải biểu thức số học đơn giản
    }
  }

  return null;
}

/**
 * Bộ máy Gia sư Socratic & Trợ lý Sư phạm thông minh (hoạt động tức thì ngay cả khi chưa cấu hình API key ngoài)
 */
export function buildIntelligentSocraticResponse(params: {
  mode: "SANDBOX_QD3439" | "TEACHER_COPILOT" | "STUDENT_SOCRATIC_TUTOR";
  gradeBand: "PRIMARY" | "LOWER_SECONDARY" | "UPPER_SECONDARY";
  actorRole: string;
  sanitizedPrompt: string;
  piiRedactedCount: number;
  relevantMaterials: TutorRagMaterial[];
  academicSnapshot: StudentAcademicSnapshot;
  history?: TutorChatTurn[];
}): string {
  const { mode, gradeBand, actorRole, sanitizedPrompt, piiRedactedCount, relevantMaterials, academicSnapshot, history } =
    params;
  const q = sanitizedPrompt.trim();
  const qFold = foldVi(q);
  const lastAssistantMsg = [...(history || [])].reverse().find((m) => m.role === "assistant")?.content || "";

  // 1. CHẾ ĐỘ TRỢ LÝ SOẠN GIẢNG GIÁO VIÊN (TEACHER_COPILOT)
  if (mode === "TEACHER_COPILOT") {
    const isQuizAsk = /trac nghiem|cau hoi|de kiem tra|ma tran|danh gia/.test(qFold);
    if (isQuizAsk) {
      return [
        "【BẢN NHÁP MA TRẬN CÂU HỎI ĐÁNH GIÁ — CHỜ GIÁO VIÊN KIỂM DUYỆT (M5.2)】",
        `Chủ đề yêu cầu: **"${q}"**`,
        "",
        "**Câu 1 (Mức Nhận biết — 3.0đ):** Kiểm tra khái niệm cốt lõi và điều kiện xác định của chủ đề bài học.",
        "**Câu 2 (Mức Thông hiểu — 3.5đ):** Dạng thức Đúng/Sai 4 ý theo cấu trúc đánh giá mới của Bộ GDĐT (kiểm tra khả năng phân tích tính chất / biến đổi).",
        "**Câu 3 (Mức Vận dụng thực tiễn — 3.5đ):** Bài toán gắn với tình huống đời sống yêu cầu học sinh lập mô hình và giải thích ý nghĩa kết quả.",
        "",
        "👉 *Gợi ý triển khai:* Thầy/cô có thể chuyển trực tiếp bộ câu hỏi này sang tab **Đề thi & Kết quả nộp bài (M4.3)** để giao kiểm tra 15 phút và tự động đẩy Điểm đề xuất về Sổ điểm.",
        ...(relevantMaterials.length > 0
          ? [`📚 *Căn cứ học liệu chuẩn LCMS:* ${relevantMaterials.map((m) => `"${m.title}"`).join(" · ")}`]
          : []),
      ].join("\n");
    }

    return [
      "【BẢN NHÁP KẾ HOẠCH BÀI DẠY GỢI Ý THEO CÔNG VĂN 5512 — CHỜ GIÁO VIÊN DUYỆT】",
      `Yêu cầu chuyên môn: **"${q}"**`,
      "",
      "**1. Hoạt động 1 — Khởi động (5–7 phút):**",
      "• Nêu tình huống thực tiễn gắn với chủ đề trên Bảng tương tác lớp thông minh (M4.4), đặt câu hỏi kích thích tò mò để học sinh dự đoán trước khi vào bài mới.",
      "**2. Hoạt động 2 — Hình thành kiến thức mới (18 phút):**",
      "• Tổ chức thảo luận nhóm đôi (Think-Pair-Share), dẫn dắt học sinh rút ra định nghĩa, công thức/luận điểm trọng tâm và lưu ý các sai lầm thường gặp.",
      "**3. Hoạt động 3 — Luyện tập phân hóa (12 phút):**",
      "• Giao 2 mức nhiệm vụ (Cơ bản & Nâng cao) trên phân hệ **Bài tập & Giao bài LMS (M4.1)** kèm tiêu chí chấm điểm Rubric công khai.",
      "**4. Hoạt động 4 — Vận dụng mở rộng (8 phút):**",
      "• Học sinh liên hệ giải quyết một bài toán thực tế và tự kiểm chứng qua Gia sư AI Socratic (không giải hộ).",
      ...(relevantMaterials.length > 0
        ? ["", `📚 *Nguồn học liệu chuẩn nhà trường:* ${relevantMaterials.map((m) => `"${m.title}" (${m.topic_gdpt2018})`).join("; ")}.`]
        : []),
    ].join("\n");
  }

  // 2. CHẾ ĐỘ PHÒNG THỰC HÀNH KỸ NĂNG AI (SANDBOX_QD3439)
  if (mode === "SANDBOX_QD3439") {
    return [
      `【Phòng Thực hành Kỹ năng & Đạo đức AI Học đường — QĐ 3439/QĐ-BGDĐT (${gradeBand})】`,
      `• Câu lệnh thực hành (đã qua Cổng bảo vệ dữ liệu cá nhân M7.2, ẩn ${piiRedactedCount} thông tin định danh): **"${q}"**`,
      "",
      "**Phân tích kỹ năng sử dụng AI an toàn & hiệu quả cho học sinh:**",
      "1. **Cách đặt câu lệnh (Prompting tốt hơn):** Em nên nêu rõ *(Môn học + Kiến thức đang học + Bước em đang vướng mắc)* để AI gợi mở chính xác thay vì hỏi quá chung chung.",
      "2. **Bảo vệ dữ liệu cá nhân (Luật 91/2025):** Không bao giờ nhập số CCCD, số điện thoại, địa chỉ nhà hoặc thông tin riêng tư của bản thân và bạn bè lên các công cụ AI công cộng.",
      "3. **Tư duy phản biện & chống ảo giác AI (Hallucination):** Mọi con số, công thức hay mốc lịch sử do AI sinh ra đều cần đối chiếu lại với Sách giáo khoa và Kho học liệu chuẩn của nhà trường.",
    ].join("\n");
  }

  // 3. CHẾ ĐỘ GIA SƯ AI SOCRATIC CHO HỌC SINH (STUDENT_SOCRATIC_TUTOR)

  // 3a. Câu hỏi về danh tính / "tôi là ai" / "bạn là ai" / chào hỏi
  if (/^(toi la ai|em la ai|minh la ai|em ten gi|toi ten gi)\b/.test(qFold) || qFold === "toi la ai?" || qFold === "em la ai?") {
    const roleDesc =
      actorRole === "STUDENT"
        ? `một **Học sinh**${academicSnapshot.className ? ` lớp **${academicSnapshot.className}**` : ""} của **${academicSnapshot.schoolName || "Trường học số"}**`
        : `cán bộ/giáo viên đang trải nghiệm chế độ **Gia sư AI cho Học sinh** tại **${academicSnapshot.schoolName || "Trường học số"}**`;
    const activeHwCount = academicSnapshot.activeAssignments.filter((a) => !a.submitted).length;

    return [
      `Chào em! Trong không gian học tập số này, em là ${roleDesc}.`,
      "",
      `🔒 **Vì sao Gia sư AI không hiển thị tên thật hay số CCCD của em?**`,
      `Theo **Luật Bảo vệ dữ liệu cá nhân 91/2025** và quy chế an toàn trẻ em trên môi trường mạng, Cổng bảo mật **M7.2** của nhà trường luôn tự động ẩn danh tên thật, mã định danh và số điện thoại của em trước khi chuyển câu hỏi tới mô hình AI.`,
      "",
      `📚 **Tình hình học tập hiện tại của lớp em:**`,
      academicSnapshot.activeAssignments.length > 0
        ? `• Lớp em hiện có **${academicSnapshot.activeAssignments.length} nhiệm vụ/bài tập** trên hệ thống LMS${
            actorRole === "STUDENT" ? ` (trong đó em còn **${activeHwCount} bài chưa nộp**)` : ""
          }.`
        : `• Hiện tại lớp chưa có bài tập tồn đọng nào chưa hoàn thành.`,
      `• Em có thể hỏi thầy/cô AI bất kỳ câu hỏi nào về **Toán học, Ngữ văn, Tin học & AI, Tiếng Anh, Vật lí, Hóa học...** hoặc hỏi *"Bài tập về nhà của em gồm những gì?"* để bắt đầu ôn bài nhé!`,
    ].join("\n");
  }

  if (/^(ban la ai|gia su ai la ai|ai la gi|ban lam duoc gi|giup gi duoc|xin chao|chao gia su|hello|hi)\b/.test(qFold)) {
    return [
      `Xin chào em! Mình là **Gia sư AI Socratic** của hệ thống **${academicSnapshot.schoolName || "Trường học số & Lớp học thông minh"}** 👋`,
      "",
      `Mình có thể đồng hành cùng em trong các việc sau:`,
      `1. **Giải thích khái niệm & gợi mở từng bước bài tập** các môn Toán, Ngữ văn, Tin học & AI (Python, thuật toán), Tiếng Anh, Vật lí, Hóa học... *(nguyên tắc sư phạm: hướng dẫn cách tư duy để em tự giải được chứ không làm bài hộ để chép nộp)*.`,
      `2. **Nhắc lịch & hướng dẫn cách làm các bài tập thầy cô đang giao** trên lớp của em dựa theo tiêu chí chấm điểm Rubric.`,
      `3. **Gợi ý lộ trình ôn tập cá nhân hóa** từ kết quả các môn học và kho học liệu chuẩn của nhà trường.`,
      "",
      `Em đang muốn ôn tập môn nào hay đang vướng ở bước nào của bài học hôm nay? Hãy gửi câu hỏi hoặc đề bài vào khung chat nhé!`,
    ].join("\n");
  }

  if (/^(cam on|thank|thanks|ok cam on|em hieu roi)/.test(qFold)) {
    return `Rất vui vì em đã nắm được bài! 🌟 Khi nào gặp khái niệm mới hay bài tập khó cần gợi ý hướng đi tiếp theo, em cứ nhắn cho Gia sư AI nhé. Chúc em học thật tốt!`;
  }

  // 3b. Học sinh hỏi về bài tập về nhà / kỳ kiểm tra / điểm số hiện tại của mình trên hệ thống
  if (/bai tap ve nha|bai tap nao|nhiem vu nao|han nop|rubric|thay co giao|bai tap hien tai/.test(qFold)) {
    if (academicSnapshot.activeAssignments.length === 0) {
      return `Hiện tại trên phân hệ **Bài tập & Giao bài (LMS)** lớp em chưa có bài tập nào đang mở. Em có thể xem thêm bài giảng trong tab **Bài giảng & Học liệu** hoặc gửi một bài toán/chủ đề bất kỳ để mình cùng luyện tập trước nhé!`;
    }
    const listLines = academicSnapshot.activeAssignments.slice(0, 5).map((a, idx) => {
      const subName = SUBJECT_NAMES[a.subjectCode] || a.subjectCode;
      const statusText =
        a.rubricScore !== null
          ? `Đã chấm: **${a.rubricScore}/10 điểm**`
          : a.submitted
            ? `Đã nộp · Chờ thầy/cô chấm`
            : `**Chưa nộp** (Hạn: ${new Date(a.dueAt).toLocaleString("vi-VN")})`;
      return `${idx + 1}. **[${subName}] ${a.title}** — ${statusText}\n   • *Tiêu chí Rubric:* ${a.rubricCriteria}`;
    });

    return [
      `Dưới đây là các **bài tập trên lớp** đang có trên hệ thống LMS của em:`,
      "",
      ...listLines,
      "",
      `💡 Em muốn thầy/cô AI **gợi mở phương pháp làm từng bước** cho bài tập nào ở trên? Hãy nhắn tên bài đó nhé!`,
    ].join("\n");
  }

  if (/diem cua em|ket qua hoc tap|mon nao em can on|hoc luc|diem trung binh/.test(qFold)) {
    if (academicSnapshot.subjectAverages.length === 0) {
      return `Hiện sổ điểm học kỳ này của em chưa cập nhật điểm tổng hợp. Em có thể mở tab **Kết quả học tập của em** để theo dõi các cột điểm thường xuyên ngay khi thầy cô bộ môn duyệt điểm nhé!`;
    }
    const sorted = [...academicSnapshot.subjectAverages].sort(
      (a, b) => Number(a.semesterAvg ?? 10) - Number(b.semesterAvg ?? 10)
    );
    const lines = academicSnapshot.subjectAverages.map(
      (s) =>
        `• **${SUBJECT_NAMES[s.subjectCode] || s.subjectCode}**: ĐTB hiện tại **${s.semesterAvg ?? "Chưa tính"}**${
          s.teacherComment ? ` — *Nhận xét GV:* "${s.teacherComment}"` : ""
        }`
    );
    const lowest = sorted[0];
    return [
      `Tổng hợp nhanh kết quả học tập hiện tại của em (chỉ hiển thị riêng cho mình em xem để định hướng ôn tập):`,
      "",
      ...lines,
      "",
      lowest && lowest.semesterAvg !== null
        ? `🎯 **Gợi ý ưu tiên ôn tập:** Môn **${SUBJECT_NAMES[lowest.subjectCode] || lowest.subjectCode}** đang có dư địa cải thiện tốt nhất. Em có muốn mình ôn lại các dạng bài trọng tâm của môn này ngay bây giờ không?`
        : `🎯 Em đang duy trì nhịp độ học tập rất tích cực! Hãy chọn môn học em muốn đào sâu thêm nhé.`,
    ].join("\n");
  }

  // 3c. Phân tích Toán học thực tế (Hàm bậc hai / Phương trình / Bất phương trình / Phép tính)
  const quadGuide = tryAnalyzeQuadratic(q);
  if (quadGuide) {
    return appendCitationsIfAny(quadGuide, relevantMaterials);
  }

  const linearOrCalc = tryAnalyzeLinearOrArithmetic(q);
  if (linearOrCalc) {
    return linearOrCalc;
  }

  // 3d. Câu hỏi nối tiếp hội thoại (follow-up: "giải thích rõ hơn bước 2", "cho ví dụ", "vì sao...")
  if (/giai thich ro hon|cho vi du|vi du minh hoa|buoc 2|buoc 3|neu a am|neu delta/.test(qFold) && lastAssistantMsg) {
    if (/parabol|dinh|tam thuc|delta|x_i/i.test(lastAssistantMsg)) {
      return [
        `Mình cùng làm rõ thêm bằng một **ví dụ cụ thể** nhé!`,
        `Giả sử xét hàm số **y = -x² + 4x - 1**:`,
        `1. Ở đây **a = -1 < 0**, **b = 4**, **c = -1** (vì a < 0 nên đồ thị là Parabol quay bề lõm xuống dưới, đỉnh là điểm cao nhất).`,
        `2. Hoành độ đỉnh: **x_I = -b / (2a) = -4 / (2 · (-1)) = 2**.`,
        `3. Tung độ đỉnh: thay x = 2 vào hàm số → **y_I = -(2)² + 4·2 - 1 = -4 + 8 - 1 = 3**.`,
        `4. Suy ra hàm số **đồng biến** trên **(-∞; 2)**, **nghịch biến** trên **(2; +∞)** và đạt **giá trị lớn nhất bằng 3** tại x = 2.`,
        "",
        `Em thử áp dụng tương tự với hàm số **y = x² - 6x + 5** rồi cho mình biết tọa độ đỉnh I bằng bao nhiêu nhé!`,
      ].join("\n");
    }
  }

  // 3e. Kiến thức chuyên đề các môn học phổ thông (GDPT 2018)
  // --- TOÁN HỌC ---
  if (/parabol|ham so bac hai|tam thuc bac hai|bat phuong trinh bac hai|xet dau|delta|toa do dinh/.test(qFold)) {
    const resp = [
      `Chủ đề **Hàm số bậc hai & Tam thức bậc hai (Toán 10 — GDPT 2018)** có 3 kiến thức cốt lõi em cần nắm chắc:`,
      "",
      `**1. Đỉnh và chiều biến thiên của Parabol y = ax² + bx + c (a ≠ 0):**`,
      `• Tọa độ đỉnh **I(-b / 2a ; -Δ / 4a)** với **Δ = b² - 4ac**; trục đối xứng **x = -b / (2a)**.`,
      `• Nếu **a > 0**: hàm nghịch biến trên **(-∞; -b/2a)**, đồng biến trên **(-b/2a; +∞)** (cực tiểu tại đỉnh I).`,
      `• Nếu **a < 0**: hàm đồng biến trên **(-∞; -b/2a)**, nghịch biến trên **(-b/2a; +∞)** (cực đại tại đỉnh I).`,
      "",
      `**2. Định lý về dấu của tam thức bậc hai f(x) = ax² + bx + c:**`,
      `• **Δ < 0:** f(x) luôn **cùng dấu với a** với mọi x ∈ ℝ.`,
      `• **Δ = 0:** f(x) cùng dấu với a với mọi **x ≠ -b/(2a)**.`,
      `• **Δ > 0 (có 2 nghiệm x₁ < x₂):** *"Trong trái, ngoài cùng"* — trong khoảng **(x₁; x₂)** thì f(x) trái dấu với a; ngoài hai khoảng **(-∞; x₁)** và **(x₂; +∞)** thì f(x) cùng dấu với a.`,
      "",
      `✍️ *Thực hành ngay:* Em hãy nhập cụ thể hàm số hoặc bất phương trình em đang giải (ví dụ: \`y = 2x^2 - 8x + 5\` hoặc \`x^2 - 5x + 6 < 0\`), thầy/cô AI sẽ phân tích từng bước trên đúng con số của bài đó!`,
    ].join("\n");
    return appendCitationsIfAny(resp, relevantMaterials);
  }

  if (/vecto|tich vo huong|dinh ly sin|dinh ly cosin|he thuc luong|tam giac/.test(qFold)) {
    return [
      `Hướng dẫn nhanh chuyên đề **Hệ thức lượng trong tam giác & Vectơ (Hình học 10)**:`,
      "",
      `• **Định lý Cosin:** Trong tam giác ABC có BC = a, CA = b, AB = c:\n  **a² = b² + c² - 2bc · cos A** *(dùng khi biết 2 cạnh và góc xen giữa, hoặc biết cả 3 cạnh để tính góc)*.`,
      `• **Định lý Sin:** **a / sin A = b / sin B = c / sin C = 2R** *(R là bán kính đường tròn ngoại tiếp)*.`,
      `• **Công thức diện tích tam giác:** **S = ½ bc · sin A = abc / (4R) = p · r = √[p(p-a)(p-b)(p-c)]** (Heron).`,
      `• **Tích vô hướng hai vectơ:** **u⃗ · v⃗ = |u⃗| · |v⃗| · cos(u⃗, v⃗) = x₁x₂ + y₁y₂** *(hai vectơ vuông góc khi và chỉ khi u⃗ · v⃗ = 0)*.`,
      "",
      `💡 Trong đề bài của em đã cho sẵn những cạnh hay góc nào rồi? Em gửi dữ kiện để mình chọn công thức ngắn nhất nhé!`,
    ].join("\n");
  }

  if (/dao ham|nguyen ham|tich phan|cuc tri|tiep tuyen|logarit|mu|xac suat|to hop|chinh hop/.test(qFold)) {
    return [
      `Gợi mở phương pháp giải Toán THPT theo đúng dạng bài em hỏi:`,
      "",
      `• **Nếu là Tổ hợp – Xác suất:** Hãy tự hỏi *"Thứ tự các phần tử có tạo ra kết quả mới không?"* — Nếu **KHÔNG** phân biệt thứ tự dùng **Tổ hợp C(n, k) = n! / [k!(n-k)!]**; nếu **CÓ** phân biệt thứ tự dùng **Chỉnh hợp A(n, k) = n! / (n-k)!**.`,
      `• **Nếu là Đạo hàm & Khảo sát hàm số:** (1) Tìm tập xác định D → (2) Tính y' và giải y' = 0 → (3) Lập bảng xét dấu y' để suy ra khoảng đồng biến (y' > 0), nghịch biến (y' < 0) và điểm cực trị.`,
      "",
      `Em gửi biểu thức cụ thể đang làm để mình cùng kiểm tra từng bước biến đổi nhé!`,
    ].join("\n");
  }

  // --- NGỮ VĂN ---
  if (/nghi luan|mo bai|than bai|ket bai|doc hieu|bien phap tu tu|phuong thuc bieu dat|van ban|tho|truyen/.test(qFold)) {
    const resp = [
      `Hướng dẫn phương pháp làm bài **Ngữ văn (Chương trình GDPT 2018)**:`,
      "",
      `**1. Với câu hỏi Đọc hiểu văn bản:**`,
      `• *Xác định phương thức biểu đạt / thể loại / ngôi kể:* Đọc kỹ nhan đề và hình thức câu văn.`,
      `• *Phân tích tác dụng biện pháp tu từ (ẩn dụ, hoán dụ, điệp ngữ, so sánh, nhân hóa):* Luôn trả lời đủ **3 ý ăn điểm**: **(1) Chỉ rõ từ ngữ chứa phép tu từ** → **(2) Tác dụng nghệ thuật** (gợi hình, gợi cảm, tạo nhịp điệu) → **(3) Tác dụng nội dung & thái độ tác giả**.`,
      "",
      `**2. Dàn ý chuẩn bài/đoạn văn Nghị luận xã hội:**`,
      `• **Mở bài / Mở đoạn:** Dẫn dắt ngắn gọn và nêu trực diện vấn đề nghị luận.`,
      `• **Giải thích & Phân tích:** Giải thích từ khóa → Phân tích *Vì sao vấn đề đó quan trọng / biểu hiện cụ thể*.`,
      `• **Chứng minh:** Đưa **1–2 dẫn chứng thực tế tiêu biểu, xác thực** (tránh kể lể chung chung).`,
      `• **Bàn bạc mở rộng (Phản đề) & Bài học nhận thức – hành động** của bản thân học sinh.`,
      "",
      `✍️ Em đang cần lập dàn ý cho đề văn hay chủ đề cụ thể nào? Nhắn tên đề bài để thầy/cô AI gợi ý hệ thống luận điểm giúp em nhé!`,
    ].join("\n");
    return appendCitationsIfAny(resp, relevantMaterials);
  }

  // --- TIN HỌC & AI ---
  if (/python|thuat toan|nhi phan|sap xep|binary search|quick sort|vong lap|lap trinh|code|dao duc ai|hallucination|ao giac/.test(qFold)) {
    if (/nhi phan|binary search/.test(qFold)) {
      const resp = [
        `Giải thích dễ hiểu **Thuật toán Tìm kiếm nhị phân (Binary Search — Tin học THPT)**:`,
        "",
        `🔑 **Điều kiện bắt buộc:** Dãy dữ liệu **phải được sắp xếp tăng dần (hoặc giảm dần)** trước khi tìm!`,
        "",
        `**Ý tưởng 3 bước (Chia để trị):**`,
        `1. Đặt hai mốc \`left = 0\` và \`right = n - 1\`, lấy phần tử chính giữa \`mid = (left + right) // 2\`.`,
        `2. So sánh \`a[mid]\` với giá trị cần tìm \`x\`:`,
        `   • Nếu \`a[mid] == x\`: Tìm thấy ngay tại vị trí \`mid\`!`,
        `   • Nếu \`a[mid] < x\`: Bỏ nửa bên trái, dịch \`left = mid + 1\`.`,
        `   • Nếu \`a[mid] > x\`: Bỏ nửa bên phải, dịch \`right = mid - 1\`.`,
        `3. Lặp lại khi \`left <= right\`. Mỗi bước loại bỏ được **50% dãy**, nên độ phức tạp chỉ là **O(log₂ n)** (với 1 triệu phần tử chỉ cần tối đa ~20 lần so sánh!).`,
        "",
        `💡 *Câu hỏi kiểm tra nhanh:* Với dãy \`[2, 5, 8, 12, 16, 23, 38]\` và cần tìm \`x = 23\`, ở bước đầu tiên \`mid\` trỏ vào số nào và ta dịch \`left\` hay \`right\`?`,
      ].join("\n");
      return appendCitationsIfAny(resp, relevantMaterials);
    }

    const resp = [
      `Hướng dẫn môn **Tin học & Giáo dục AI (GDPT 2018 & QĐ 3439)**:`,
      "",
      `• **Khi thiết kế thuật toán / viết chương trình Python:** Em hãy tách thành 3 phần rõ ràng: **Input** (dữ liệu vào, kiểu dữ liệu) → **Xử lý** (điều kiện rẽ nhánh \`if/elif/else\`, vòng lặp \`for/while\`) → **Output** (kết quả cần in ra) và thử tay với **1 bộ test biên** (ví dụ n = 0, n = 1, danh sách rỗng).`,
      `• **Nguyên tắc Đạo đức & An toàn AI (QĐ 3439 & Luật AI 134/2025):** Kiểm chứng hiện tượng *ảo giác AI (hallucination)*, nhận diện thiên kiến dữ liệu (data bias), bảo mật thông tin cá nhân và giữ quyền quyết định của con người.`,
      "",
      `Em hãy dán yêu cầu bài toán lập trình hoặc đoạn ý tưởng thuật toán của em vào đây để mình cùng gỡ lỗi từng dòng nhé!`,
    ].join("\n");
    return appendCitationsIfAny(resp, relevantMaterials);
  }

  // --- VẬT LÍ / HÓA HỌC / TIẾNG ANH ---
  if (/vat li|vat ly|newton|gia toc|van toc|dong nang|the nang|co nang|dien tro|dinh luat/.test(qFold)) {
    return [
      `Gợi mở phương pháp giải **Vật lí THPT**:`,
      `1. **Tóm tắt & Đổi đơn vị chuẩn SI:** Đổi quãng đường ra mét (\`m\`), thời gian ra giây (\`s\`), vận tốc ra \`m/s\` (\`km/h ÷ 3.6 = m/s\`), khối lượng ra \`kg\`.`,
      `2. **Chọn hệ quy chiếu / chiều dương:** Xác định rõ gốc tọa độ, gốc thời gian và dấu của vận tốc đầu \`v₀\`, gia tốc \`a\`.`,
      `3. **Các công thức nền tảng:**`,
      `   • Động học biến đổi đều: **v = v₀ + at**; **s = v₀t + ½at²**; **v² - v₀² = 2as**.`,
      `   • Định luật II Newton: **F⃗_hl = m · a⃗**.`,
      `   • Bảo toàn cơ năng: **W = W_đ + W_t = ½mv² + mgh = hằng số** (khi bỏ qua ma sát).`,
      "",
      `Em gửi đề bài Vật lí cụ thể để mình hướng dẫn phân tích lực và chọn công thức áp dụng nhé!`,
    ].join("\n");
  }

  if (/hoa hoc|nguyen tu|phan ung|oxi hoa|khu|so mol|nong do|bang tuan hoan|lien ket/.test(qFold)) {
    return [
      `Gợi mở phương pháp giải **Hóa học THPT**:`,
      `• **Bước 1 — Quy đổi dữ kiện về số mol (n):** \`n = m / M\` (chất rắn/lỏng), \`n = V / 24.79\` (khí ở đkc 25°C, 1 bar), hoặc \`n = C_M · V\`.`,
      `• **Bước 2 — Bảo toàn nguyên tố / Bảo toàn electron (với phản ứng Oxi hóa - Khử):** Tổng số mol electron chất khử nhường luôn bằng tổng số mol electron chất oxi hóa nhận (**∑n_e nhường = ∑n_e nhận**).`,
      "",
      `Em đang làm bài tập phản ứng nào? Gửi phương trình hoặc dữ kiện số liệu để mình cùng cân bằng và lập tỉ lệ mol nhé!`,
    ].join("\n");
  }

  if (/tieng anh|english|grammar|thi hien tai|thi qua khu|cau dieu kien|cau bi dong|passive voice|conditional|relative clause|ielts/.test(qFold)) {
    return [
      `Hướng dẫn học & làm bài **Tiếng Anh THPT**:`,
      `• **Xác định Thì (Tenses) & Câu bị động (Passive Voice):** Tìm trạng từ chỉ thời gian trước → xác định chủ ngữ thực hiện hay chịu tác động của hành động (*Cấu trúc bị động tổng quát:* **be + V₃/ed**, trong đó \`be\` chia theo đúng thì của câu chủ động).`,
      `• **3 loại Câu điều kiện cốt lõi:**`,
      `  - **Loại 1 (Có thể xảy ra ở hiện tại/tương lai):** \`If + S + V(s/es), S + will/can + V\``,
      `  - **Loại 2 (Trái với hiện tại):** \`If + S + V₂/ed (were), S + would/could + V\``,
      `  - **Loại 3 (Trái với quá khứ):** \`If + S + had + V₃/ed, S + would/could + have + V₃/ed\``,
      "",
      `Em hãy gửi câu Tiếng Anh hoặc đoạn văn em đang phân vân, mình sẽ giải thích cấu trúc ngữ pháp và từ vựng từng phần giúp em!`,
    ].join("\n");
  }

  // 3f. Phản hồi thông minh cho mọi câu hỏi mở khác (kết hợp học liệu RAG nếu có khớp, hoặc hướng dẫn tư duy 3 bước theo đúng câu hỏi của học sinh)
  if (relevantMaterials.length > 0) {
    const top = relevantMaterials[0];
    return [
      `Về câu hỏi **"${q}"**, dựa trên kho học liệu chuẩn đã thẩm định của nhà trường, thầy/cô AI tóm lược và gợi mở cho em như sau:`,
      "",
      `📖 **Kiến thức trọng tâm (${top.topic_gdpt2018}):**`,
      `${top.summary_for_rag}`,
      "",
      `🧭 **Câu hỏi gợi mở để em tự vận dụng:**`,
      `• Từ kiến thức trên, em hãy thử xác định đâu là dữ kiện đã biết và đâu là yêu cầu cần tìm trong bài của mình?`,
      `• Nếu em gửi cụ thể đề bài hoặc đoạn bài làm em đang nháp, mình sẽ kiểm tra và gợi ý bước tiếp theo ngay!`,
      "",
      `📚 *Nguồn trích dẫn học liệu trường:* **"${top.title}"** (${top.topic_gdpt2018}).`,
    ].join("\n");
  }

  return [
    `Cảm ơn câu hỏi rất hay của em: **"${q}"**!`,
    "",
    `Để giúp em hiểu sâu bản chất và tự giải quyết vấn đề theo phương pháp **Gia sư Socratic**, mình cùng đi qua 3 bước nhé:`,
    `1. **Làm rõ khái niệm & dữ kiện gốc:** Chủ đề này thuộc môn học nào và những dữ kiện/định nghĩa nào sách giáo khoa đã cho sẵn?`,
    `2. **Chia nhỏ yêu cầu:** Thay vì tìm đáp án cuối ngay, bước biến đổi hoặc luận điểm đầu tiên cần chứng minh là gì?`,
    `3. **Kiểm chứng kết quả:** Đối chiếu lại điều kiện xác định hoặc dẫn chứng thực tế.`,
    "",
    `💬 **Em có thể gửi chi tiết hơn** (ví dụ: *gửi kèm biểu thức Toán, đề bài Ngữ văn/Vật lí/Hóa/Tiếng Anh/Python, hoặc phần bài làm em đang viết dở*) để thầy/cô AI phân tích và hướng dẫn trực tiếp trên từng chi tiết của bài đó nhé!`,
  ].join("\n");
}

function appendCitationsIfAny(baseText: string, relevantMaterials: TutorRagMaterial[]): string {
  if (!relevantMaterials || relevantMaterials.length === 0) return baseText;
  const citeLine = relevantMaterials.map((m) => `"${m.title}" (${m.topic_gdpt2018})`).join("; ");
  return `${baseText}\n\n📚 *Học liệu chuẩn LCMS của trường để em xem thêm:* ${citeLine}.`;
}
