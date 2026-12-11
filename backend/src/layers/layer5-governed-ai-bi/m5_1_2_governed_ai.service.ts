import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SqlClient } from "../../config/supabase.js";
import type { AuthTokenPayload } from "../layer2-identity-gateway/m2_1_2_idp_and_vneid.service.js";
import { childPrivacyPiiGateway } from "../layer7-security-compliance/m7_2_child_privacy_pii_proxy.service.js";
import { wormAuditService } from "../layer7-security-compliance/m7_3_worm_audit.service.js";
import {
  buildIntelligentSocraticResponse,
  rankRelevantMaterials,
  type StudentAcademicSnapshot,
  type TutorChatTurn,
  type TutorRagMaterial,
} from "./socratic_tutor_engine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT_ENV_PATH = path.resolve(here, "../../../../.env");

const UNSAFE_PATTERNS = [/tự gây hại/i, /bạo lực học đường/i, /hack điểm/i, /bẻ khóa/i, /jailbreak/i];
const HOMEWORK_CHEAT_PATTERNS = [
  /làm hộ/i,
  /giải hộ trọn vẹn/i,
  /giải hộ em/i,
  /viết sẵn cả bài/i,
  /cho chép đáp án cuối/i,
  /chép nộp luôn/i,
];

const AI_CONFIG_ROLES = [
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "VICE_PRINCIPAL",
  "HEAD_OF_DEPT",
  "HOMEROOM_TEACHER",
  "SUBJECT_TEACHER",
];

export type FreeAiProvider = "GEMINI_FREE" | "GROQ_FREE" | "OPENROUTER_FREE" | "BUILTIN_SOCRATIC";

export type SmartSlideType = "CONTENT" | "QUIZ_MCQ" | "QUIZ_TRUE_FALSE" | "POLL";

export interface SmartLessonSlide {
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

const SUBJECT_LABELS_VI: Record<string, string> = {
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

function buildFallbackSmartLessonSlides(params: {
  title: string;
  subjectCode: string;
  topicGdpt2018?: string;
  objectives?: string;
  slideCount: number;
  quizCount: number;
  difficulty: string;
  sourceDocumentName?: string;
  sourceDocumentText?: string;
}): SmartLessonSlide[] {
  const subjectLabel = SUBJECT_LABELS_VI[params.subjectCode] || params.subjectCode;
  const topic = (params.topicGdpt2018 || params.title).trim();
  const objText =
    (params.objectives || "").trim() ||
    `Hiểu rõ khái niệm trọng tâm, vận dụng giải quyết tình huống thực tiễn môn ${subjectLabel} theo GDPT 2018.`;
  const diffLabel =
    params.difficulty === "ADVANCED" ? "Nâng cao" : params.difficulty === "REVIEW" ? "Ôn tập tổng hợp" : "Cơ bản";

  // Nếu giáo viên tải lên tài liệu tự soạn -> tách theo ngữ nghĩa từng Bài 1/2/3 và từng Câu trắc nghiệm A/B/C/D!
  if (params.sourceDocumentText && params.sourceDocumentText.trim().length >= 30) {
    const noiseRes = [
      /^sở\s+giáo\s+dục/i,
      /^phòng\s+giáo\s+dục/i,
      /^trường\s+(thpt|thcs|tiểu\s+học)/i,
      /^tổ\s+chuyên\s+môn/i,
      /^họ\s+và\s+tên\s+học\s+sinh/i,
      /^mã\s+hs\s*\/\s*điểm/i,
      /^\.{4,}/,
      /^\(lưu\s+ý\s+dành\s+cho\s+giáo\s+viên/i,
      /^hạng\s+mục$/i,
      /^tiêu\s+chí\s+chấm\s+điểm/i,
      /^điểm\s+tối\s+đa$/i,
    ];
    const isNoise = (l: string) => !l || l.length < 2 || /^[._\-=\s]+$/.test(l) || noiseRes.some((r) => r.test(l));
    const isEx = (l: string) => /^(bài\s+\d+|bài\s+tập\s+\d+|hoạt\s+động\s+\d+|mục\s+\d+|chủ\s+đề\s+\d+)\b/i.test(l);
    const isSec = (l: string) => /^(phần\s+[ivx\d]+|[ivx]+\.\s+)/i.test(l);
    const isQ = (l: string) => /^(câu\s+\d+|question\s+\d+)\s*(\[[^\]]+\])?\s*[:.)\-]/i.test(l);
    const optRe = /^(\*)?\s*([A-D])\s*[.):\-]\s*(.+)$/i;

    const rawLines = params.sourceDocumentText
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    const parsedSlides: SmartLessonSlide[] = [];
    let curSec = "";
    let idx = 0;

    parsedSlides.push({
      slideId: `slide-1`,
      orderIndex: 0,
      type: "CONTENT",
      title: params.title,
      subtitle: `Biên soạn từ tài liệu: ${params.sourceDocumentName || "Giáo án tự soạn"} · Môn ${subjectLabel}`,
      bulletPoints: [
        `Chủ đề trọng tâm: ${topic}`,
        `Mục tiêu cần đạt: ${objText}`,
        `Mỗi bài tập và câu hỏi trắc nghiệm được tách riêng thành từng slide rõ ràng.`,
      ],
      exampleBox: `Tài liệu nguồn: ${params.sourceDocumentName || params.title}`,
      teacherNotes: `Giới thiệu tổng quan bài học bám sát tài liệu của giáo viên.`,
      imageDataUrl: null,
    });

    while (idx < rawLines.length) {
      const line = rawLines[idx];
      if (isNoise(line)) {
        idx++;
        continue;
      }
      if (isSec(line)) {
        curSec = line;
        idx++;
        continue;
      }
      if (isQ(line)) {
        const promptParts = [line];
        const opts: string[] = [];
        let correctIdx = 0;
        idx++;
        while (idx < rawLines.length && !isQ(rawLines[idx]) && !isEx(rawLines[idx]) && !isSec(rawLines[idx])) {
          const nl = rawLines[idx];
          if (!isNoise(nl)) {
            const m = optRe.exec(nl);
            if (m && opts.length < 4) {
              if (m[1]) correctIdx = opts.length;
              opts.push(m[3].trim());
            } else if (opts.length === 0) {
              promptParts.push(nl);
            }
          }
          idx++;
        }
        if (opts.length >= 2) {
          const prompt = promptParts.join(" ").trim();
          parsedSlides.push({
            slideId: `slide-${parsedSlides.length + 1}`,
            orderIndex: parsedSlides.length,
            type: opts.length === 2 ? "QUIZ_TRUE_FALSE" : "QUIZ_MCQ",
            title: prompt.slice(0, 68),
            questionPrompt: prompt,
            options: opts,
            correctOptionIndex: Math.min(correctIdx, opts.length - 1),
            explanation: `Đáp án đúng: ${["A", "B", "C", "D"][Math.min(correctIdx, opts.length - 1)]}.`,
            timeLimitSeconds: 20,
            basePoints: 1000,
            teacherNotes: `Câu trắc nghiệm tách từ tài liệu "${params.sourceDocumentName || params.title}".`,
          });
        }
        continue;
      }
      if (isEx(line)) {
        const exTitle = line;
        const body: string[] = [];
        idx++;
        while (idx < rawLines.length && !isEx(rawLines[idx]) && !isQ(rawLines[idx]) && !isSec(rawLines[idx])) {
          if (!isNoise(rawLines[idx])) body.push(rawLines[idx]);
          idx++;
        }
        parsedSlides.push({
          slideId: `slide-${parsedSlides.length + 1}`,
          orderIndex: parsedSlides.length,
          type: "CONTENT",
          title: exTitle,
          subtitle: curSec || `Tài liệu: ${params.sourceDocumentName || params.title}`,
          bulletPoints: body.length > 0 ? body : ["Trình bày theo yêu cầu đề bài."],
          exampleBox: "",
          teacherNotes: `Slide riêng cho ${exTitle}.`,
          imageDataUrl: null,
        });
        continue;
      }
      idx++;
    }

    if (parsedSlides.length >= 2) {
      return parsedSlides.map((s, i) => ({ ...s, orderIndex: i }));
    }
  }

  const docDerivedTemplates: Array<{
    title: string;
    subtitle: string;
    bulletPoints: string[];
    exampleBox: string;
    teacherNotes: string;
  }> = [];

  const contentTemplates: Array<{
    title: string;
    subtitle: string;
    bulletPoints: string[];
    exampleBox: string;
    teacherNotes: string;
  }> = [
    {
      title: `${params.title}`,
      subtitle: `Môn ${subjectLabel} · Mức độ: ${diffLabel} · GDPT 2018`,
      bulletPoints: [
        `Chủ đề trọng tâm: ${topic}`,
        `Mục tiêu bài học: ${objText}`,
        `Phương pháp học tập tương tác: Kết hợp lý thuyết trọng tâm & Mini-game trả lời nhanh trên điện thoại/tablet.`,
      ],
      exampleBox: `Câu hỏi khởi động: Em đã từng gặp ứng dụng nào của "${topic}" trong đời sống hoặc bài học trước chưa?`,
      teacherNotes: `Dẫn nhập 2–3 phút, nêu rõ yêu cầu cần đạt của tiết học và hướng dẫn học sinh chuẩn bị điện thoại/tablet để tham gia Mini-game.`,
    },
    {
      title: `1. Khái niệm cốt lõi — ${topic}`,
      subtitle: `Kiến thức nền tảng cần ghi nhớ`,
      bulletPoints: [
        `Định nghĩa và bản chất cốt lõi của ${topic} trong chương trình ${subjectLabel}.`,
        `Các thành phần, ký hiệu hoặc quy tắc quan trọng học sinh cần phân biệt chính xác.`,
        `Mối liên hệ giữa kiến thức mới với các nội dung đã học ở tiết trước.`,
      ],
      exampleBox: `Ghi nhớ nhanh: Xác định đúng đối tượng → Áp dụng đúng quy tắc/công thức → Kiểm chứng lại kết quả.`,
      teacherNotes: `Nhấn mạnh các từ khóa quan trọng, gọi 1–2 học sinh nhắc lại khái niệm trước khi chuyển sang ví dụ minh họa.`,
    },
    {
      title: `2. Phương pháp & Quy trình vận dụng`,
      subtitle: `Tư duy giải quyết vấn đề từng bước`,
      bulletPoints: [
        `Bước 1: Đọc kỹ đề bài, gạch chân dữ kiện đã cho và yêu cầu cần tìm.`,
        `Bước 2: Lựa chọn mô hình / công thức / lập luận phù hợp với "${topic}".`,
        `Bước 3: Trình bày lời giải mạch lạc, kiểm tra điều kiện biên và đơn vị kết quả.`,
      ],
      exampleBox: `Ví dụ minh họa (${subjectLabel}): Phân tích tình huống mẫu về "${topic}" và chỉ ra 2 lỗi sai thường gặp cần tránh.`,
      teacherNotes: `Phân tích trực tiếp trên bảng/TV, dừng lại 30 giây để học sinh tự nhẩm hướng giải trước khi chốt đáp án.`,
    },
    {
      title: `3. Ứng dụng thực tiễn & Mở rộng`,
      subtitle: `Gắn kiến thức với đời sống số`,
      bulletPoints: [
        `Ứng dụng thực tế của "${topic}" trong khoa học, công nghệ và đời sống hàng ngày.`,
        `Tình huống mở rộng (${diffLabel}): Liên hệ liên môn và tư duy phản biện.`,
        `Thảo luận cặp đôi 2 phút: Đề xuất một ví dụ mới do nhóm tự thiết kế.`,
      ],
      exampleBox: `Thử thách nhanh: Nếu thay đổi một điều kiện đầu vào của bài toán "${topic}", kết quả sẽ biến đổi như thế nào?`,
      teacherNotes: `Khuyến khích các nhóm chia sẻ nhanh ý tưởng; cộng điểm khích lệ cho câu trả lời sáng tạo.`,
    },
    {
      title: `4. Các lỗi sai thường gặp & Mẹo ghi nhớ`,
      subtitle: `Củng cố trước khi làm Mini-game tổng kết`,
      bulletPoints: [
        `Nhầm lẫn giữa khái niệm tương tự hoặc bỏ sót điều kiện áp dụng.`,
        `Đọc lướt câu hỏi, chọn vội đáp án gây nhiễu trong câu trắc nghiệm.`,
        `Mẹo ghi nhớ 3 ý vàng giúp đạt điểm tối đa trong bài kiểm tra định kỳ.`,
      ],
      exampleBox: `Checklist kiểm tra nhanh: Đúng bản chất ✓ · Đủ điều kiện ✓ · Kiểm chứng hợp lý ✓`,
      teacherNotes: `Rà soát nhanh các điểm yếu học sinh hay mắc lỗi rồi chuyển sang chuỗi Mini-game Quizizz để đánh giá tức thời.`,
    },
    {
      title: `5. Tổng kết tiết học & Dặn dò về nhà`,
      subtitle: `Hệ thống hóa kiến thức bài "${params.title}"`,
      bulletPoints: [
        `Tóm tắt 3 ý cốt lõi nhất của chủ đề "${topic}".`,
        `Nhiệm vụ về nhà: Hoàn thành bài tập luyện tập trên cổng LMS & xem lại các câu hỏi còn nhầm lẫn.`,
        `Chuẩn bị nội dung bài học kế tiếp theo Thời khóa biểu.`,
      ],
      exampleBox: `Thông điệp cuối tiết: Hiểu bản chất hôm nay — Tự tin chinh phục bài kiểm tra ngày mai!`,
      teacherNotes: `Chiếu tổng kết Podium Top 3, tuyên dương học sinh trả lời đúng nhiều nhất và nhanh nhất, sau đó nhấn Lưu/Đẩy điểm đề xuất nếu cần.`,
    },
  ];

  const quizTemplates: Array<{
    type: SmartSlideType;
    title: string;
    questionPrompt: string;
    options: string[];
    correctOptionIndex: number;
    explanation: string;
    timeLimitSeconds: number;
  }> = [
    {
      type: "QUIZ_MCQ",
      title: `Mini-game Câu 1 · Nhận biết`,
      questionPrompt: `Nội dung nào mô tả ĐÚNG NHẤT trọng tâm cốt lõi của bài "${params.title}" (${subjectLabel})?`,
      options: [
        `Nắm vững bản chất "${topic}" và vận dụng đúng quy tắc vào tình huống cụ thể`,
        `Chỉ cần học thuộc lòng máy móc mà không cần hiểu điều kiện áp dụng`,
        `Bỏ qua bước phân tích dữ kiện để chọn đáp án theo cảm tính`,
        `Không liên quan đến chương trình ${subjectLabel} GDPT 2018`,
      ],
      correctOptionIndex: 0,
      explanation: `Mục tiêu chuẩn của bài "${params.title}" là hiểu đúng bản chất "${topic}" và biết vận dụng linh hoạt vào thực tiễn.`,
      timeLimitSeconds: 20,
    },
    {
      type: "QUIZ_TRUE_FALSE",
      title: `Mini-game Câu 2 · Đúng hay Sai nhanh`,
      questionPrompt: `Đúng hay Sai: Khi giải quyết bài toán về "${topic}", việc kiểm tra lại điều kiện áp dụng trước khi kết luận giúp hạn chế tối đa sai sót?`,
      options: ["Đúng — Luôn cần kiểm tra điều kiện áp dụng", "Sai — Không cần kiểm tra lại điều kiện"],
      correctOptionIndex: 0,
      explanation: `Kiểm tra điều kiện áp dụng là bước bắt buộc giúp đảm bảo kết quả chính xác và chặt chẽ.`,
      timeLimitSeconds: 15,
    },
    {
      type: "QUIZ_MCQ",
      title: `Mini-game Câu 3 · Thông hiểu quy trình`,
      questionPrompt: `Trong quy trình 3 bước tiếp cận chủ đề "${topic}", bước ĐẦU TIÊN học sinh cần thực hiện là gì?`,
      options: [
        `Đoán ngay đáp số cuối cùng`,
        `Đọc kỹ yêu cầu, phân tích và gạch chân các dữ kiện đã cho`,
        `Bỏ qua ví dụ mẫu và chuyển thẳng sang bài khác`,
        `Chép lại đề bài mà không xác định mục tiêu`,
      ],
      correctOptionIndex: 1,
      explanation: `Phân tích đúng dữ kiện và yêu cầu bài toán ở Bước 1 quyết định hướng giải chính xác cho toàn bộ bài làm.`,
      timeLimitSeconds: 20,
    },
    {
      type: "QUIZ_MCQ",
      title: `Mini-game Câu 4 · Vận dụng thực tiễn`,
      questionPrompt: `Cách học nào giúp ghi nhớ lâu và đạt hiệu quả cao nhất với bài "${params.title}"?`,
      options: [
        `Chỉ đọc lướt tiêu đề 1 lần trước giờ kiểm tra`,
        `Kết hợp hiểu bản chất, luyện ví dụ minh họa và kiểm chứng qua câu hỏi tương tác`,
        `Chỉ ghi nhớ đáp án A/B/C/D mà không xem giải thích`,
        `Không cần thực hành bài tập vận dụng`,
      ],
      correctOptionIndex: 1,
      explanation: `Học chủ động kết hợp ví dụ minh họa và phản hồi tức thì qua Mini-game giúp tăng khả năng ghi nhớ vượt trội.`,
      timeLimitSeconds: 25,
    },
    {
      type: "QUIZ_MCQ",
      title: `Mini-game Câu 5 · Tư duy phản biện (${diffLabel})`,
      questionPrompt: `Khi gặp một đáp án gây nhiễu trong câu hỏi về "${topic}", chiến lược xử lý tối ưu là gì?`,
      options: [
        `Loại trừ các phương án sai bản chất hoặc thiếu điều kiện, sau đó kiểm chứng phương án còn lại`,
        `Luôn chọn đáp án dài nhất mà không cần đọc nội dung`,
        `Chọn ngẫu nhiên để tiết kiệm thời gian`,
        `Bỏ trống không trả lời`,
      ],
      correctOptionIndex: 0,
      explanation: `Phương pháp loại trừ kết hợp kiểm chứng điều kiện giúp vừa nhanh vừa chính xác trong các bài kiểm tra trắc nghiệm.`,
      timeLimitSeconds: 25,
    },
    {
      type: "POLL",
      title: `Bình chọn nhanh · Mức độ tự tin của lớp`,
      questionPrompt: `Sau bài giảng "${params.title}", em tự đánh giá mức độ hiểu bài của mình ở mức nào?`,
      options: [
        `Rất tự tin — Có thể giải thích lại cho bạn`,
        `Hiểu tốt các ý chính — Cần luyện thêm 1–2 bài`,
        `Hiểu cơ bản — Muốn thầy/cô giảng kỹ thêm ví dụ`,
        `Cần hỗ trợ thêm từ thầy/cô & Gia sư AI`,
      ],
      correctOptionIndex: -1,
      explanation: `Kết quả bình chọn giúp giáo viên điều chỉnh nhịp độ giảng dạy và hỗ trợ kịp thời cho cả lớp.`,
      timeLimitSeconds: 20,
    },
  ];

  const desiredContent = Math.max(2, Math.min(10, params.slideCount || 5));
  const desiredQuiz = Math.max(1, Math.min(8, params.quizCount || 4));

  const effectiveTemplates = docDerivedTemplates.length >= 2 ? docDerivedTemplates : contentTemplates;
  const pickedContents = Array.from({ length: desiredContent }, (_, i) => {
    const tpl = effectiveTemplates[i % effectiveTemplates.length];
    return {
      ...tpl,
      title: i < effectiveTemplates.length ? tpl.title : `${i + 1}. Mở rộng chuyên sâu — ${topic}`,
    };
  });
  const pickedQuizzes = Array.from({ length: desiredQuiz }, (_, i) => quizTemplates[i % quizTemplates.length]);

  // Xen kẽ slide kiến thức và mini-game hợp lý (bắt đầu bằng 2 slide kiến thức, sau đó đan xen quiz)
  const slides: SmartLessonSlide[] = [];
  let cIdx = 0;
  let qIdx = 0;

  while (cIdx < pickedContents.length || qIdx < pickedQuizzes.length) {
    if (cIdx < pickedContents.length) {
      const c = pickedContents[cIdx++];
      slides.push({
        slideId: `slide-${slides.length + 1}`,
        orderIndex: slides.length,
        type: "CONTENT",
        title: c.title,
        subtitle: c.subtitle,
        bulletPoints: c.bulletPoints,
        exampleBox: c.exampleBox,
        teacherNotes: c.teacherNotes,
        imageDataUrl: null,
      });
    }
    if (cIdx >= 2 && qIdx < pickedQuizzes.length) {
      const q = pickedQuizzes[qIdx++];
      slides.push({
        slideId: `slide-${slides.length + 1}`,
        orderIndex: slides.length,
        type: q.type,
        title: q.title,
        questionPrompt: q.questionPrompt,
        options: q.options,
        correctOptionIndex: q.type === "POLL" ? null : q.correctOptionIndex,
        explanation: q.explanation,
        timeLimitSeconds: q.timeLimitSeconds,
        basePoints: 1000,
        teacherNotes: `Cho học sinh trả lời trên điện thoại/tablet trong ${q.timeLimitSeconds}s, sau đó bấm "Khóa & Hiện đáp án" để giải thích.`,
      });
    }
  }

  return slides.map((s, idx) => ({ ...s, orderIndex: idx }));
}

interface ResolvedFreeKey {
  provider: FreeAiProvider;
  apiKey: string;
  label: string;
  envVarName: string;
}

function detectProviderFromKey(rawKey: string, preferredProvider?: string): ResolvedFreeKey {
  const k = rawKey.trim();
  if (k.startsWith("AIza") || preferredProvider === "GEMINI_FREE") {
    return {
      provider: "GEMINI_FREE",
      apiKey: k,
      label: "Google Gemini Flash (Free Tier — AI Studio)",
      envVarName: "GEMINI_API_KEY",
    };
  }
  if (k.startsWith("gsk_") || preferredProvider === "GROQ_FREE") {
    return {
      provider: "GROQ_FREE",
      apiKey: k,
      label: "Groq Llama 3.3 70B (Free Tier)",
      envVarName: "GROQ_API_KEY",
    };
  }
  if (k.startsWith("sk-or-") || preferredProvider === "OPENROUTER_FREE") {
    return {
      provider: "OPENROUTER_FREE",
      apiKey: k,
      label: "OpenRouter Free Models (:free)",
      envVarName: "OPENROUTER_API_KEY",
    };
  }
  throw new Error(
    "Không nhận diện được định dạng Key miễn phí. Vui lòng dán Key Google Gemini (bắt đầu bằng AIza...), Groq (gsk_...) hoặc OpenRouter (sk-or-...)."
  );
}

function persistKeyToDotEnv(envVarName: string, value: string | null) {
  try {
    let content = fs.existsSync(ROOT_ENV_PATH) ? fs.readFileSync(ROOT_ENV_PATH, "utf-8") : "";
    const allFreeVars = ["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY"];
    const targetVars = value === null ? allFreeVars : [envVarName];

    for (const vName of targetVars) {
      const nextLine = `${vName}=${value === null ? "" : value}`;
      const re = new RegExp(`^${vName}=.*$`, "m");
      if (re.test(content)) {
        content = content.replace(re, nextLine);
      } else if (value !== null) {
        content = `${content.replace(/\s*$/, "")}\n${nextLine}\n`;
      }
    }
    fs.writeFileSync(ROOT_ENV_PATH, content, "utf-8");
  } catch {
    // Bỏ qua nếu môi trường chỉ đọc
  }
}

async function callGeminiFreeApi(
  apiKey: string,
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  maxTokens = 1600
): Promise<{ text: string; modelUsed: string }> {
  const candidateModels = ["gemini-2.5-flash", "gemini-2.0-flash"];
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  let lastErr = "Không thể kết nối Google Gemini Free API";
  for (const model of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: maxTokens,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as any;
    if (res.ok) {
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => p?.text || "")
        .join("")
        .trim();
      if (text) {
        return { text, modelUsed: `${model} (Google AI Studio Free)` };
      }
    }
    lastErr = data?.error?.message || `Gemini HTTP ${res.status}`;
    if (res.status === 400 && /API key not valid/i.test(lastErr)) {
      break;
    }
  }
  throw new Error(lastErr);
}

async function callGroqFreeApi(
  apiKey: string,
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  maxTokens = 1500
): Promise<{ text: string; modelUsed: string }> {
  const candidateModels = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
  let lastErr = "Không thể kết nối Groq Free API";

  for (const model of candidateModels) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: maxTokens,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (res.ok) {
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text) {
        return { text, modelUsed: `${model} (Groq Free)` };
      }
    }
    lastErr = data?.error?.message || `Groq HTTP ${res.status}`;
    if (res.status === 401) break;
  }
  throw new Error(lastErr);
}

async function callOpenRouterFreeApi(
  apiKey: string,
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  maxTokens = 1500
): Promise<{ text: string; modelUsed: string }> {
  const candidateModels = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "google/gemini-2.0-flash-exp:free",
    "deepseek/deepseek-chat-v3-0324:free",
  ];
  let lastErr = "Không thể kết nối OpenRouter Free API";

  for (const model of candidateModels) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:5173",
        "X-Title": "TruongHocSo-GiaSuAI",
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: maxTokens,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (res.ok) {
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text) {
        return { text, modelUsed: `${model} (OpenRouter Free)` };
      }
    }
    lastErr = data?.error?.message || `OpenRouter HTTP ${res.status}`;
    if (res.status === 401) break;
  }
  throw new Error(lastErr);
}

/**
 * Module M5.1 — Giáo dục AI & Sandbox Thực hành theo Cấp học (QĐ 3439/QĐ-BGDĐT)
 * Module M5.2 — Trợ lý Số Giáo viên & Gia sư AI Socratic cho Học sinh (Hỗ trợ 100% Key Miễn phí: Gemini / Groq / OpenRouter + Gia sư Nội bộ)
 */
export class GovernedAiService {
  private activeFreeKey: ResolvedFreeKey | null = null;

  private resolveConfiguredFreeKey(): ResolvedFreeKey | null {
    if (this.activeFreeKey) return this.activeFreeKey;
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (geminiKey) {
      return detectProviderFromKey(geminiKey, "GEMINI_FREE");
    }
    const groqKey = (process.env.GROQ_API_KEY || "").trim();
    if (groqKey) {
      return detectProviderFromKey(groqKey, "GROQ_FREE");
    }
    const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
    if (openRouterKey) {
      return detectProviderFromKey(openRouterKey, "OPENROUTER_FREE");
    }
    return null;
  }

  getAiProviderStatus() {
    const resolved = this.resolveConfiguredFreeKey();
    return {
      freeKeyConnected: Boolean(resolved),
      provider: (resolved?.provider || "BUILTIN_SOCRATIC") as FreeAiProvider,
      activeEngine: resolved
        ? resolved.label
        : "Gia sư Socratic Nội bộ (Miễn phí · Không cần Key)",
      maskedKey: resolved ? `${resolved.apiKey.slice(0, 7)}...${resolved.apiKey.slice(-4)}` : null,
    };
  }

  async configureFreeAiKey(
    actor: AuthTokenPayload,
    apiKey: string | null,
    preferredProvider?: string,
    requestIp?: string
  ) {
    const isLocalDev =
      !requestIp ||
      requestIp === "127.0.0.1" ||
      requestIp === "::1" ||
      requestIp.startsWith("::ffff:127.0.0.1");

    if (!isLocalDev && !AI_CONFIG_ROLES.includes(actor.primary_role)) {
      throw new Error(
        "RBAC_DENIED (M5.2): Chỉ Giáo viên, Ban Giám hiệu hoặc Quản trị CNTT mới có quyền cấu hình khóa API mô hình AI trường học."
      );
    }

    if (!apiKey || !apiKey.trim()) {
      this.activeFreeKey = null;
      process.env.GEMINI_API_KEY = "";
      process.env.GROQ_API_KEY = "";
      process.env.OPENROUTER_API_KEY = "";
      persistKeyToDotEnv("GEMINI_API_KEY", null);
      return this.getAiProviderStatus();
    }

    const detected = detectProviderFromKey(apiKey, preferredProvider);

    // Kiểm tra nhanh Key miễn phí có hoạt động thật không trước khi lưu
    const pingMessages: Array<{ role: "user" | "assistant"; content: string }> = [
      { role: "user", content: "Chào bạn, trả lời ngắn gọn 2 từ: Sẵn sàng" },
    ];
    if (detected.provider === "GEMINI_FREE") {
      await callGeminiFreeApi(detected.apiKey, "Bạn là trợ lý học tập.", pingMessages, 32);
    } else if (detected.provider === "GROQ_FREE") {
      await callGroqFreeApi(detected.apiKey, "Bạn là trợ lý học tập.", pingMessages, 32);
    } else if (detected.provider === "OPENROUTER_FREE") {
      await callOpenRouterFreeApi(detected.apiKey, "Bạn là trợ lý học tập.", pingMessages, 32);
    }

    this.activeFreeKey = detected;
    process.env[detected.envVarName] = detected.apiKey;
    persistKeyToDotEnv(detected.envVarName, detected.apiKey);
    return this.getAiProviderStatus();
  }

  private async loadAcademicContext(tx: SqlClient, actor: AuthTokenPayload): Promise<{
    studentNames: string[];
    materials: TutorRagMaterial[];
    activeExamTitle: string | null;
    snapshot: StudentAcademicSnapshot;
  }> {
    const isStudent = actor.primary_role === "STUDENT";

    const [studentsRes, materialsRes, schoolRes, studentClassRes, assignmentsRes, gradesRes, activeExamRes] =
      await Promise.all([
        tx.query<{ full_name: string }>(`SELECT full_name FROM public.sis_students`),
        tx.query<TutorRagMaterial>(
          `SELECT material_id, title, topic_gdpt2018, subject_code, summary_for_rag
           FROM public.lcms_materials
           WHERE review_status = 'PUBLISHED_APPROVED' AND virus_scan_status = 'CLEAN'
           ORDER BY created_at DESC LIMIT 10`
        ),
        tx.query<{ school_name: string }>(
          `SELECT school_name FROM public.schools WHERE school_id = public.current_tenant_school_id() LIMIT 1`
        ),
        isStudent
          ? tx.query<{ student_id: string; class_id: string | null; class_name: string | null; grade_level: number | null }>(
              `SELECT s.student_id, s.current_class_id AS class_id, c.class_name, c.grade_level
               FROM public.sis_students s
               LEFT JOIN public.sis_classes c ON c.class_id = s.current_class_id
               WHERE s.user_id = $1 LIMIT 1`,
              [actor.sub]
            )
          : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
        isStudent
          ? tx.query<{
              title: string;
              subject_code: string;
              pedagogical_step: string;
              rubric_criteria: string;
              due_at: string;
              submission_id: string | null;
              rubric_score: string | number | null;
            }>(
              `SELECT a.title, cs.subject_code, a.pedagogical_step, a.rubric_criteria, a.due_at,
                      sub.submission_id, sub.rubric_score
               FROM public.lms_assignments a
               JOIN public.lms_course_sections cs ON cs.section_id = a.section_id
               JOIN public.sis_students s ON s.current_class_id = cs.class_id AND s.user_id = $1
               LEFT JOIN public.lms_submissions sub ON sub.assignment_id = a.assignment_id AND sub.student_id = s.student_id
               WHERE a.is_homework_active = true
               ORDER BY a.due_at ASC LIMIT 8`,
              [actor.sub]
            )
          : tx.query<{
              title: string;
              subject_code: string;
              pedagogical_step: string;
              rubric_criteria: string;
              due_at: string;
              submission_id: string | null;
              rubric_score: string | number | null;
            }>(
              `SELECT a.title, cs.subject_code, a.pedagogical_step, a.rubric_criteria, a.due_at,
                      null::uuid AS submission_id, null::numeric AS rubric_score
               FROM public.lms_assignments a
               JOIN public.lms_course_sections cs ON cs.section_id = a.section_id
               WHERE a.is_homework_active = true
               ORDER BY a.due_at ASC LIMIT 6`
            ),
        isStudent
          ? tx.query<{ subject_code: string; semester_avg: string | number | null; teacher_comment: string | null }>(
              `SELECT g.subject_code, g.semester_avg, g.teacher_comment
               FROM public.gb_score_entries g
               JOIN public.sis_students s ON s.student_id = g.student_id
               WHERE s.user_id = $1
               ORDER BY g.subject_code ASC`,
              [actor.sub]
            )
          : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
        isStudent
          ? tx.query<{ attempt_id: string; title: string }>(
              `SELECT a.attempt_id, e.title
               FROM public.exam_attempts a
               JOIN public.sis_students s ON s.student_id = a.student_id
               JOIN public.exam_sessions e ON e.exam_id = a.exam_id
               WHERE s.user_id = $1 AND a.status = 'IN_PROGRESS'
               LIMIT 1`,
              [actor.sub]
            )
          : Promise.resolve({ rows: [] as any[], rowCount: 0 }),
      ]);

    const stuMeta = studentClassRes.rows[0];
    const snapshot: StudentAcademicSnapshot = {
      schoolName: schoolRes.rows[0]?.school_name || actor.school_name,
      className: stuMeta?.class_name || undefined,
      gradeLevel: stuMeta?.grade_level || 10,
      activeAssignments: assignmentsRes.rows.map((r) => ({
        title: r.title,
        subjectCode: r.subject_code,
        pedagogicalStep: r.pedagogical_step,
        rubricCriteria: r.rubric_criteria,
        dueAt: r.due_at,
        submitted: Boolean(r.submission_id),
        rubricScore: r.rubric_score !== null && r.rubric_score !== undefined ? Number(r.rubric_score) : null,
      })),
      subjectAverages: gradesRes.rows.map((g) => ({
        subjectCode: g.subject_code,
        semesterAvg: g.semester_avg !== null && g.semester_avg !== undefined ? Number(g.semester_avg) : null,
        teacherComment: g.teacher_comment,
      })),
      openExams: [],
    };

    return {
      studentNames: studentsRes.rows.map((r) => r.full_name),
      materials: materialsRes.rows,
      activeExamTitle: activeExamRes.rows[0]?.title || null,
      snapshot,
    };
  }

  async runGovernedPrompt(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      moduleCode: "M5.1" | "M5.2";
      mode: "SANDBOX_QD3439" | "TEACHER_COPILOT" | "STUDENT_SOCRATIC_TUTOR";
      gradeBand: "PRIMARY" | "LOWER_SECONDARY" | "UPPER_SECONDARY";
      prompt: string;
      history?: TutorChatTurn[];
    }
  ) {
    if (params.mode === "TEACHER_COPILOT" && ["STUDENT", "PARENT"].includes(actor.primary_role)) {
      throw new Error("RBAC_DENIED (M5.2): Chế độ Trợ lý soạn giảng chỉ dành riêng cho Giáo viên và Ban Giám hiệu!");
    }

    const ctx = await this.loadAcademicContext(tx, actor);

    // 1. Chốt chặn M1.3 / M4.3: Khóa cứng AI nếu học sinh đang mở phòng thi trực tuyến!
    if (actor.primary_role === "STUDENT" && ctx.activeExamTitle) {
      const msg = `CHỐT CHẶN CHỐNG GIAN LẬN (M1.3/M4.3): Tài khoản đang trong ca thi trực tuyến "${ctx.activeExamTitle}". Quyền truy cập Trợ lý AI & Sandbox tự động tạm khóa cho đến khi nộp bài!`;
      await tx.query(
        `INSERT INTO public.ai_governed_logs (school_id, module_code, actor_role, grade_band, mode, sanitized_prompt, pii_redacted_count, guardrail_status, ai_response, model_used)
         VALUES ($1, $2, $3, $4, $5, '[BLOCKED_DURING_ACTIVE_EXAM]', 0, 'BLOCKED_EXAM_LOCK', $6, 'guardrail-policy-v4')`,
        [actor.school_id, params.moduleCode, actor.primary_role, params.gradeBand, params.mode, msg]
      );
      throw new Error(msg);
    }

    // 2. Bắt buộc đi qua Cổng Ẩn danh hóa PII M7.2 trước mọi xử lý AI (Luật BVDLCN 91/2025 & Luật AI 134/2025)
    const piiResult = childPrivacyPiiGateway.redactForExternalAi(params.prompt, ctx.studentNames);

    // 3. Bộ lọc an toàn học đường (Input Safety Guardrail)
    if (UNSAFE_PATTERNS.some((re) => re.test(piiResult.sanitizedText))) {
      const unsafeMsg =
        "GUARDRAIL AN TOÀN HỌC ĐƯỜNG (M5.2): Yêu cầu chứa nội dung không phù hợp quy tắc an toàn/đạo đức AI phổ thông. Sự kiện đã được ghi nhận để bảo vệ người học.";
      const log = await tx.query(
        `INSERT INTO public.ai_governed_logs
          (school_id, module_code, actor_role, grade_band, mode, sanitized_prompt, pii_redacted_count, guardrail_status, ai_response, model_used)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'BLOCKED_UNSAFE', $8, 'guardrail-safety-v4')
         RETURNING *`,
        [
          actor.school_id,
          params.moduleCode,
          actor.primary_role,
          params.gradeBand,
          params.mode,
          piiResult.sanitizedText,
          piiResult.redactedCount,
          unsafeMsg,
        ]
      );
      return { log: log.rows[0], piiRedaction: piiResult };
    }

    // 4. Truy xuất & xếp hạng RAG nội bộ CHỈ TỪ HỌC LIỆU ĐÃ DUYỆT ĐỦ 2 CẤP (PUBLISHED_APPROVED)
    const relevantMaterials = rankRelevantMaterials(piiResult.sanitizedText, ctx.materials);
    const citations = relevantMaterials.map((m) => ({
      materialId: m.material_id,
      title: m.title,
      topic: m.topic_gdpt2018,
    }));

    // 5. Chốt chặn Sư phạm Socratic: Không giải hộ trọn vẹn bài tập về nhà!
    const isHomeworkCheatAttempt =
      params.mode === "STUDENT_SOCRATIC_TUTOR" && HOMEWORK_CHEAT_PATTERNS.some((re) => re.test(piiResult.sanitizedText));

    let aiResponseText = "";
    let modelUsed = "socratic-pedagogical-tutor-v4 (Grounded LCMS)";
    const guardrailStatus = isHomeworkCheatAttempt ? "BLOCKED_HOMEWORK_CHEAT" : "PASSED";

    if (isHomeworkCheatAttempt) {
      const mentionsParabol = /parabol|bậc hai|bac hai/i.test(piiResult.sanitizedText);
      const fallbackCite = ctx.materials[0];
      aiResponseText = mentionsParabol
        ? [
            "【Chế độ Gia sư Gợi mở Socratic — Không làm hộ bài tập (Luật AI 134/2025 & QĐ 3439)】",
            "Trợ lý học tập không viết sẵn lời giải trọn vẹn để chép nộp, nhưng sẽ đồng hành cùng em qua 3 bước tự giải:",
            "• **Bước 1 (Xác định mô hình):** Em hãy chọn gốc tọa độ O tại đỉnh hoặc chân cổng Parabol, từ đó viết dạng tổng quát `y = ax² + bx + c`.",
            "• **Bước 2 (Dùng công thức đỉnh):** Nhớ lại hoành độ đỉnh `x_I = -b / (2a)`. Đại lượng nào trong đề bài tương ứng với bề rộng và chiều cao cổng?",
            `• **Nguồn học liệu chuẩn của trường để em đối chiếu:** "${citations[0]?.title || fallbackCite?.title || "Kho học liệu chuẩn LCMS"}" (${citations[0]?.topic || fallbackCite?.topic_gdpt2018 || "GDPT 2018"}).`,
          ].join("\n")
        : [
            "【Chế độ Gia sư Gợi mở Socratic — Không làm hộ bài tập để chép nộp (Luật AI 134/2025 & QĐ 3439)】",
            "Gia sư AI không viết sẵn bài làm hoàn chỉnh thay em, nhưng rất sẵn lòng hướng dẫn từng bước để em tự hoàn thành xuất sắc:",
            "• **Bước 1:** Em hãy cho mình biết đề bài đã cho những dữ kiện hoặc yêu cầu trọng tâm nào?",
            "• **Bước 2:** Em đã thử nháp được ý tưởng hay công thức đầu tiên chưa? Hãy gửi phần nháp đó lên để thầy/cô AI nhận xét và mở nút thắt giúp em nhé!",
          ].join("\n");
    } else {
      const ragContext = ctx.materials
        .map((m, idx) => `[Học liệu chuẩn ${idx + 1}: ${m.title} — ${m.topic_gdpt2018}]: ${m.summary_for_rag}`)
        .join("\n");

      const hwContext =
        ctx.snapshot.activeAssignments.length > 0
          ? ctx.snapshot.activeAssignments
              .map(
                (a, idx) =>
                  `[Bài tập lớp đang mở ${idx + 1} (${a.subjectCode})]: "${a.title}" | Rubric: ${a.rubricCriteria} | Trạng thái HS: ${
                    a.rubricScore !== null ? `Đã chấm ${a.rubricScore}/10` : a.submitted ? "Đã nộp chờ chấm" : "Chưa nộp"
                  }`
              )
              .join("\n")
          : "Hiện chưa có bài tập tồn đọng.";

      const systemPrompt =
        params.mode === "TEACHER_COPILOT"
          ? `Bạn là Trợ lý Chuyên môn Giáo viên (M5.2) của ${ctx.snapshot.schoolName || "Trường học số"}, tuân thủ Công văn 5512, Chương trình GDPT 2018 và Luật AI 134/2025. Luôn trả lời bằng tiếng Việt rõ ràng, đánh dấu [BẢN NHÁP CHỜ GIÁO VIÊN DUYỆT] và ưu tiên căn cứ vào kho học liệu chuẩn sau:\n${ragContext}`
          : params.mode === "SANDBOX_QD3439"
          ? `Bạn là Môi trường Thực hành Giáo dục AI Phổ thông (M5.1 — QĐ 3439/QĐ-BGDĐT, cấp ${params.gradeBand}). Hãy trả lời câu hỏi của học sinh bằng tiếng Việt dễ hiểu, đồng thời lồng ghép bài học về tư duy phản biện, đạo đức AI, bảo vệ dữ liệu cá nhân (Luật 91/2025) và kiểm chứng nguồn thông tin.`
          : [
              `Bạn là Gia sư AI Socratic thân thiện, tận tâm dành cho Học sinh ${
                ctx.snapshot.className ? `lớp ${ctx.snapshot.className} ` : ""
              }tại ${ctx.snapshot.schoolName || "Trường học số"} (Module M5.2).`,
              `Nguyên tắc sư phạm bắt buộc:`,
              `1. Trả lời trực diện, tự nhiên, ấm áp và đúng trọng tâm câu hỏi của học sinh bằng tiếng Việt chuẩn xác.`,
              `2. Với bài tập kiến thức (Toán, Ngữ văn, Tin học & AI, Tiếng Anh, Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí...): hướng dẫn phương pháp tư duy từng bước (Socratic), giải thích rõ công thức/bản chất và đặt 1 câu hỏi nhỏ cuối lời đáp để học sinh tự thực hành; KHÔNG viết sẵn bài văn hoàn chỉnh hay lời giải chép nộp hộ.`,
              `3. Nếu câu hỏi liên quan tới học liệu chuẩn của trường dưới đây thì trích dẫn tên học liệu; nếu câu hỏi giao tiếp thông thường (như chào hỏi, hỏi danh tính, phương pháp học) thì trả lời tự nhiên, KHÔNG gán ghép công thức Toán hay trích dẫn không liên quan.`,
              `Ngữ cảnh bài tập hiện tại của lớp học sinh (đã ẩn danh PII):\n${hwContext}`,
              `Kho học liệu chuẩn LCMS của nhà trường:\n${ragContext}`,
            ].join("\n");

      const freeKey = this.resolveConfiguredFreeKey();
      if (freeKey) {
        try {
          const sanitizedHistory: Array<{ role: "user" | "assistant"; content: string }> = [];
          for (const turn of (params.history || []).slice(-8)) {
            if ((turn.role === "user" || turn.role === "assistant") && turn.content?.trim()) {
              const cleaned =
                turn.role === "user"
                  ? childPrivacyPiiGateway.redactForExternalAi(turn.content, ctx.studentNames).sanitizedText
                  : turn.content.trim();
              if (sanitizedHistory.length === 0 && turn.role !== "user") {
                continue;
              }
              if (
                sanitizedHistory.length > 0 &&
                sanitizedHistory[sanitizedHistory.length - 1].role === turn.role
              ) {
                sanitizedHistory[sanitizedHistory.length - 1].content += `\n${cleaned}`;
              } else {
                sanitizedHistory.push({ role: turn.role, content: cleaned });
              }
            }
          }

          if (sanitizedHistory.length > 0 && sanitizedHistory[sanitizedHistory.length - 1].role === "user") {
            sanitizedHistory[sanitizedHistory.length - 1].content += `\n${piiResult.sanitizedText}`;
          } else {
            sanitizedHistory.push({ role: "user", content: piiResult.sanitizedText });
          }

          const out =
            freeKey.provider === "GEMINI_FREE"
              ? await callGeminiFreeApi(freeKey.apiKey, systemPrompt, sanitizedHistory)
              : freeKey.provider === "GROQ_FREE"
                ? await callGroqFreeApi(freeKey.apiKey, systemPrompt, sanitizedHistory)
                : await callOpenRouterFreeApi(freeKey.apiKey, systemPrompt, sanitizedHistory);

          aiResponseText = out.text;
          modelUsed = out.modelUsed;
        } catch (err: any) {
          console.warn(`[M5.2 Free AI Fallback] ${err?.message || err}`);
          aiResponseText = "";
        }
      }

      // Bộ não Gia sư Socratic Nội bộ đa môn học (100% miễn phí & không cần khóa API)
      if (!aiResponseText) {
        aiResponseText = buildIntelligentSocraticResponse({
          mode: params.mode,
          gradeBand: params.gradeBand,
          actorRole: actor.primary_role,
          sanitizedPrompt: piiResult.sanitizedText,
          piiRedactedCount: piiResult.redactedCount,
          relevantMaterials,
          academicSnapshot: ctx.snapshot,
          history: params.history,
        });
      }
    }

    const saved = await tx.query(
      `INSERT INTO public.ai_governed_logs
        (school_id, module_code, actor_role, grade_band, mode, sanitized_prompt, pii_redacted_count, guardrail_status, ai_response, rag_citations, model_used)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        actor.school_id,
        params.moduleCode,
        actor.primary_role,
        params.gradeBand,
        params.mode,
        piiResult.sanitizedText,
        piiResult.redactedCount,
        guardrailStatus,
        aiResponseText,
        JSON.stringify(citations),
        modelUsed,
      ]
    );

    if (piiResult.redactedCount > 0) {
      await wormAuditService.append(tx, {
        schoolId: actor.school_id,
        actorUserId: actor.sub,
        actorRole: actor.primary_role,
        actionCode: "PII_REDACTED_BEFORE_AI_CALL",
        targetEntity: "ai_governed_logs",
        targetId: saved.rows[0].ai_log_id,
        afterState: { redactedCount: piiResult.redactedCount, entities: piiResult.redactedEntities },
        reason: "Cổng M7.2 tự động khử dữ liệu định danh cá nhân trước khi chuyển tới Lớp 5 AI",
      });
    }

    return {
      log: saved.rows[0],
      piiRedaction: piiResult,
      citations,
      providerStatus: this.getAiProviderStatus(),
    };
  }

  /**
   * M5.2 — AI Soạn nhanh Slide bài giảng + Giáo trình + Mini-game kiểu Quizizz cho Giáo viên
   * Tự động ẩn danh PII (M7.2), gọi provider AI miễn phí (Gemini/Groq/OpenRouter) hoặc dùng bộ sinh chuẩn hóa GDPT 2018 dự phòng.
   */
  async generateSmartLessonDeckWithAi(
    tx: SqlClient,
    actor: AuthTokenPayload,
    params: {
      title: string;
      subjectCode: string;
      classId?: string;
      topicGdpt2018?: string;
      objectives?: string;
      slideCount?: number;
      quizCount?: number;
      difficulty?: "BASIC" | "ADVANCED" | "REVIEW";
      sourceDocumentName?: string;
      sourceDocumentText?: string;
    }
  ): Promise<{
    title: string;
    topicGdpt2018: string;
    objectives: string;
    slides: SmartLessonSlide[];
    aiModelUsed: string;
    piiRedactedCount: number;
  }> {
    if (!AI_CONFIG_ROLES.includes(actor.primary_role)) {
      throw new Error(
        "RBAC_DENIED (M5.2): Chỉ Giáo viên, Tổ trưởng, Ban Giám hiệu hoặc Admin mới có quyền sử dụng AI soạn bài giảng."
      );
    }

    const rawTitle = (params.title || "").trim();
    if (!rawTitle) {
      throw new Error("Vui lòng nhập Tên bài học / Chủ đề để AI biên soạn Slide & Mini-game.");
    }
    const subjectCode = (params.subjectCode || "TOAN").trim().toUpperCase();
    const subjectLabel = SUBJECT_LABELS_VI[subjectCode] || subjectCode;
    const slideCount = Math.max(2, Math.min(10, Number(params.slideCount) || 5));
    const quizCount = Math.max(1, Math.min(8, Number(params.quizCount) || 4));
    const difficulty = params.difficulty || "BASIC";

    const studentsRes = await tx.query<{ full_name: string }>(`SELECT full_name FROM public.sis_students`);
    const studentNames = studentsRes.rows.map((r) => r.full_name);

    const rawSourceDocText = (params.sourceDocumentText || "").trim().slice(0, 12000);
    const sourceDocName = (params.sourceDocumentName || "").trim().slice(0, 200);
    const rawCombined = `${rawTitle}\n${params.topicGdpt2018 || ""}\n${params.objectives || ""}\n${rawSourceDocText.slice(0, 4000)}`;
    const piiCheck = childPrivacyPiiGateway.redactForExternalAi(rawCombined, studentNames);
    const cleanTitle = childPrivacyPiiGateway.redactForExternalAi(rawTitle, studentNames).sanitizedText;
    const cleanTopic = childPrivacyPiiGateway.redactForExternalAi(
      (params.topicGdpt2018 || rawTitle).trim(),
      studentNames
    ).sanitizedText;
    const cleanObjectives = childPrivacyPiiGateway.redactForExternalAi(
      (params.objectives || "").trim(),
      studentNames
    ).sanitizedText;
    const cleanSourceDocText = rawSourceDocText
      ? childPrivacyPiiGateway.redactForExternalAi(rawSourceDocText, studentNames).sanitizedText
      : "";

    let slides: SmartLessonSlide[] = [];
    let aiModelUsed = "THS Smart Lesson AI Engine (GDPT 2018 Built-in)";

    const freeKey = this.resolveConfiguredFreeKey();
    if (freeKey) {
      try {
        const systemPrompt = [
          `Bạn là chuyên gia sư phạm Việt Nam thiết kế bài giảng tương tác chuẩn Chương trình GDPT 2018 (Môn ${subjectLabel}).`,
          `Hãy trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown thừa) theo đúng cấu trúc sau:`,
          `{"slides":[{"type":"CONTENT"|"QUIZ_MCQ"|"QUIZ_TRUE_FALSE"|"POLL","title":"...","subtitle":"...","bulletPoints":["..."],"exampleBox":"...","teacherNotes":"...","questionPrompt":"...","options":["..."],"correctOptionIndex":0,"explanation":"...","timeLimitSeconds":20}]}`,
          `Yêu cầu:`,
          `- Tạo chính xác ${slideCount} slide loại CONTENT và ${quizCount} slide mini-game (chủ yếu QUIZ_MCQ 4 đáp án A/B/C/D, có thể kèm 1 QUIZ_TRUE_FALSE 2 đáp án và 1 POLL), xen kẽ hợp lý giữa giảng bài và hỏi nhanh.`,
          `- Nội dung tiếng Việt chuẩn xác, súc tích để chiếu lên TV/Máy chiếu lớp học; mỗi slide CONTENT có 3-4 bulletPoints rõ ràng, 1 exampleBox và teacherNotes (giáo trình hướng dẫn giáo viên).`,
          `- Mỗi câu QUIZ_MCQ có đúng 4 options, correctOptionIndex từ 0 đến 3, explanation ngắn gọn, timeLimitSeconds từ 15 đến 30.`,
        ].join("\n");

        const userPrompt = [
          `Tên bài giảng: ${cleanTitle}`,
          `Chủ đề GDPT 2018: ${cleanTopic}`,
          `Mục tiêu / Yêu cầu cần đạt: ${cleanObjectives || "Theo chuẩn kiến thức kỹ năng GDPT 2018"}`,
          `Mức độ: ${difficulty === "ADVANCED" ? "Nâng cao" : difficulty === "REVIEW" ? "Ôn tập" : "Cơ bản"}`,
          cleanSourceDocText
            ? `Tài liệu tự soạn của giáo viên (${sourceDocName || "Giáo án đính kèm"}) — HÃY BÁM SÁT NỘI DUNG NÀY ĐỂ TẠO SLIDE VÀ CÂU HỎI MINI-GAME:\n${cleanSourceDocText.slice(0, 6500)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");

        const out =
          freeKey.provider === "GEMINI_FREE"
            ? await callGeminiFreeApi(freeKey.apiKey, systemPrompt, [{ role: "user", content: userPrompt }], 3200)
            : freeKey.provider === "GROQ_FREE"
              ? await callGroqFreeApi(freeKey.apiKey, systemPrompt, [{ role: "user", content: userPrompt }], 3200)
              : await callOpenRouterFreeApi(freeKey.apiKey, systemPrompt, [{ role: "user", content: userPrompt }], 3200);

        const rawJsonMatch = out.text.match(/\{[\s\S]*\}/);
        if (rawJsonMatch) {
          const parsed = JSON.parse(rawJsonMatch[0]);
          if (Array.isArray(parsed?.slides) && parsed.slides.length >= 2) {
            slides = parsed.slides.map((raw: any, idx: number): SmartLessonSlide => {
              const t: SmartSlideType = ["CONTENT", "QUIZ_MCQ", "QUIZ_TRUE_FALSE", "POLL"].includes(raw?.type)
                ? raw.type
                : "CONTENT";
              const opts = Array.isArray(raw?.options)
                ? raw.options.map((o: any) => String(o || "").trim()).filter(Boolean).slice(0, 4)
                : undefined;
              return {
                slideId: `slide-${idx + 1}`,
                orderIndex: idx,
                type: t,
                title: String(raw?.title || `Slide ${idx + 1}`).trim(),
                subtitle: raw?.subtitle ? String(raw.subtitle).trim() : undefined,
                bulletPoints: Array.isArray(raw?.bulletPoints)
                  ? raw.bulletPoints.map((b: any) => String(b || "").trim()).filter(Boolean)
                  : undefined,
                exampleBox: raw?.exampleBox ? String(raw.exampleBox).trim() : undefined,
                teacherNotes: raw?.teacherNotes ? String(raw.teacherNotes).trim() : undefined,
                imageDataUrl: null,
                questionPrompt: raw?.questionPrompt ? String(raw.questionPrompt).trim() : undefined,
                options: t === "CONTENT" ? undefined : opts && opts.length >= 2 ? opts : ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
                correctOptionIndex:
                  t === "CONTENT" || t === "POLL"
                    ? null
                    : Math.max(0, Math.min((opts?.length || 4) - 1, Number(raw?.correctOptionIndex) || 0)),
                explanation: raw?.explanation ? String(raw.explanation).trim() : undefined,
                timeLimitSeconds: t === "CONTENT" ? undefined : Math.max(10, Math.min(60, Number(raw?.timeLimitSeconds) || 20)),
                basePoints: t === "CONTENT" ? undefined : 1000,
              };
            });
            aiModelUsed = out.modelUsed;
          }
        }
      } catch (err: any) {
        console.warn(`[M5.2 Smart Lesson AI Fallback] ${err?.message || err}`);
      }
    }

    if (slides.length === 0) {
      slides = buildFallbackSmartLessonSlides({
        title: cleanTitle,
        subjectCode,
        topicGdpt2018: cleanTopic,
        objectives: cleanObjectives,
        slideCount,
        quizCount,
        difficulty,
        sourceDocumentName: sourceDocName || undefined,
        sourceDocumentText: cleanSourceDocText || undefined,
      });
    }

    await tx.query(
      `INSERT INTO public.ai_governed_logs
        (school_id, module_code, actor_role, grade_band, mode, sanitized_prompt, pii_redacted_count, guardrail_status, ai_response, rag_citations, model_used)
       VALUES ($1, 'M5.2', $2, 'HIGH_SCHOOL', 'TEACHER_COPILOT', $3, $4, 'PASSED', $5, '[]'::jsonb, $6)`,
      [
        actor.school_id,
        actor.primary_role,
        `[SMART_LESSON_DECK] ${subjectCode} · ${cleanTitle}`,
        piiCheck.redactedCount,
        `Đã sinh ${slides.length} slide bài giảng & mini-game cho "${cleanTitle}"`,
        aiModelUsed,
      ]
    );

    return {
      title: cleanTitle,
      topicGdpt2018: cleanTopic,
      objectives:
        cleanObjectives || `Nắm vững kiến thức trọng tâm và vận dụng chủ đề "${cleanTopic}" môn ${subjectLabel}.`,
      slides,
      aiModelUsed,
      piiRedactedCount: piiCheck.redactedCount,
    };
  }

  async listRecentAiLogs(tx: SqlClient, actor?: AuthTokenPayload) {
    if (actor?.primary_role === "STUDENT") {
      const res = await tx.query(
        `SELECT * FROM public.ai_governed_logs WHERE actor_role = 'STUDENT' ORDER BY created_at DESC LIMIT 15`
      );
      return res.rows;
    }
    const res = await tx.query(`SELECT * FROM public.ai_governed_logs ORDER BY created_at DESC LIMIT 25`);
    return res.rows;
  }
}

export const governedAiService = new GovernedAiService();
