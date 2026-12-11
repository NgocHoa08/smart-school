export interface ParsedExamQuestion {
  id: string;
  level: "NHAN_BIET" | "THONG_HIEU" | "VAN_DUNG";
  question: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface UploadedFileAttachment {
  name: string;
  mime: string;
  sizeBytes: number;
  dataUrl: string | null;
  headerHexSample: string;
  oversizedForInlineStorage: boolean;
}

export interface ParsedHomeworkUploadResult {
  attachment: UploadedFileAttachment;
  suggestedTitle: string;
  problemStatement: string;
  suggestedRubric: string;
  isTextExtracted: boolean;
}

export interface ParsedExamUploadResult {
  attachment: UploadedFileAttachment;
  suggestedTitle: string;
  suggestedDurationMinutes?: number;
  questions: ParsedExamQuestion[];
  extractedRawText: string;
  isVisualOnlyDocument: boolean;
}

// Giới hạn lưu đính kèm trực tiếp <= 2.8 MB (tương thích 100% giới hạn 4.5 MB request payload của Vercel Serverless)
export const MAX_ATTACHMENT_RAW_BYTES = Math.floor(2.8 * 1024 * 1024);

export function formatFileSize(bytes?: number | null): string {
  const b = Number(bytes || 0);
  if (b <= 0) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function cleanTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  return withoutExt
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferMimeType(file: File): string {
  if (file.type && file.type.trim()) return file.type.trim();
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".pptx")) {
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }
  if (lower.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".tsv")) return "text/tab-separated-values";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".md") || lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

async function readHeaderHexSample(file: File): Promise<string> {
  const slice = await file.slice(0, 16).arrayBuffer();
  const arr = new Uint8Array(slice);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không thể đọc dữ liệu tệp tải lên."));
    reader.readAsDataURL(file);
  });
}

async function buildAttachmentPayload(file: File): Promise<UploadedFileAttachment> {
  const headerHexSample = await readHeaderHexSample(file);
  const mime = inferMimeType(file);
  const oversized = file.size > MAX_ATTACHMENT_RAW_BYTES;
  const dataUrl = oversized ? null : await readFileAsDataUrl(file);
  return {
    name: file.name,
    mime,
    sizeBytes: file.size,
    dataUrl,
    headerHexSample,
    oversizedForInlineStorage: oversized,
  };
}

/**
 * Giải nén & đọc trực tiếp word/document.xml từ tệp .docx ngay trên trình duyệt (0 thư viện ngoài).
 * Đồng thời nhận diện chữ gạch chân / tô sáng / tô đỏ ở ký tự A. B. C. D. để tự động đánh dấu đáp án đúng (*A.).
 */
export async function extractTextFromDocx(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  // 1. Tìm End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  const minEocdSearch = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minEocdSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Tệp .docx không đúng định dạng nén chuẩn Office Open XML.");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder("utf-8");

  let ptr = centralDirOffset;
  let docXmlCompressed: Uint8Array | null = null;
  let compressionMethod = 0;

  for (let entry = 0; entry < totalEntries && ptr + 46 <= bytes.length; entry++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const entryName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    if (entryName === "word/document.xml") {
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error("Không đọc được Local Header của word/document.xml.");
      }
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      docXmlCompressed = bytes.subarray(dataStart, dataStart + compSize);
      compressionMethod = method;
      break;
    }

    ptr += 46 + nameLen + extraLen + commentLen;
  }

  if (!docXmlCompressed) {
    throw new Error("Không tìm thấy nội dung văn bản (word/document.xml) trong tệp Word.");
  }

  let xmlText = "";
  if (compressionMethod === 0) {
    xmlText = decoder.decode(docXmlCompressed);
  } else if (compressionMethod === 8) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Trình duyệt hiện tại chưa hỗ trợ giải nén tệp .docx trực tiếp.");
    }
    const ds = new DecompressionStream("deflate-raw");
    const exactCopy = new Uint8Array(docXmlCompressed.byteLength);
    exactCopy.set(docXmlCompressed);
    const stream = new Blob([exactCopy.buffer]).stream().pipeThrough(ds);
    const decompressedBuf = await new Response(stream).arrayBuffer();
    xmlText = decoder.decode(decompressedBuf);
  } else {
    throw new Error(`Phương thức nén ZIP (${compressionMethod}) trong .docx chưa được hỗ trợ.`);
  }

  const dom = new DOMParser().parseFromString(xmlText, "application/xml");
  const paragraphs: string[] = [];

  function hasRunHighlightOrUnderlineOrRed(rNode: Element): boolean {
    for (let i = 0; i < rNode.children.length; i++) {
      const child = rNode.children[i];
      if (child.localName === "rPr") {
        for (let j = 0; j < child.children.length; j++) {
          const prop = child.children[j];
          if (prop.localName === "u") {
            const val = prop.getAttribute("w:val") || prop.getAttribute("val") || "single";
            if (val !== "none") return true;
          }
          if (prop.localName === "highlight") {
            const val = prop.getAttribute("w:val") || prop.getAttribute("val") || "";
            if (val && val !== "none") return true;
          }
          if (prop.localName === "color") {
            const val = (prop.getAttribute("w:val") || prop.getAttribute("val") || "").toUpperCase();
            if (val === "FF0000" || val === "C00000" || val === "EE0000" || val === "E00000" || val === "DC2626") {
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  function extractRunText(node: Element): string {
    let out = "";
    for (let i = 0; i < node.childNodes.length; i++) {
      const ch = node.childNodes[i];
      if (ch.nodeType === Node.ELEMENT_NODE) {
        const el = ch as Element;
        if (el.localName === "t") {
          out += el.textContent || "";
        } else if (el.localName === "tab") {
          out += "\t";
        } else if (el.localName === "br" || el.localName === "cr") {
          out += "\n";
        } else {
          out += extractRunText(el);
        }
      }
    }
    return out;
  }

  function walkParagraphs(root: Element) {
    for (let i = 0; i < root.children.length; i++) {
      const el = root.children[i];
      if (el.localName === "p") {
        let pText = "";
        for (let j = 0; j < el.children.length; j++) {
          const child = el.children[j];
          if (child.localName === "r") {
            const rTxt = extractRunText(child);
            const trimmedLead = rTxt.trimStart();
            if (/^[ABCD]\s*[.)]/.test(trimmedLead) && hasRunHighlightOrUnderlineOrRed(child)) {
              pText += rTxt.replace(/^(\s*)([ABCD]\s*[.)])/, "$1*$2");
            } else {
              pText += rTxt;
            }
          } else {
            pText += extractRunText(child);
          }
        }
        const cleaned = pText.replace(/\u00A0/g, " ").trimEnd();
        if (cleaned.trim()) {
          paragraphs.push(cleaned);
        }
      } else {
        walkParagraphs(el);
      }
    }
  }

  if (dom.documentElement) {
    walkParagraphs(dom.documentElement);
  }

  return paragraphs.join("\n");
}

function normalizeCognitiveLevel(raw?: string): "NHAN_BIET" | "THONG_HIEU" | "VAN_DUNG" {
  const s = (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (s.includes("NHAN BIET") || s.includes("NHAN_BIET") || s === "NB") return "NHAN_BIET";
  if (s.includes("VAN DUNG") || s.includes("VAN_DUNG") || s === "VD" || s === "VDC") return "VAN_DUNG";
  return "THONG_HIEU";
}

export function distributeTenPoints(questions: ParsedExamQuestion[], explicitFlags?: boolean[]): ParsedExamQuestion[] {
  if (questions.length === 0) return questions;
  const allExplicit = explicitFlags && explicitFlags.length === questions.length && explicitFlags.every(Boolean);
  if (allExplicit) return questions;

  const n = questions.length;
  const base = Math.round((10 / n) * 100) / 100;
  let running = 0;
  return questions.map((q, idx) => {
    const pts = idx === n - 1 ? Math.max(0.25, Math.round((10 - running) * 100) / 100) : Math.max(0.25, base);
    running += pts;
    return { ...q, points: pts };
  });
}

function parseCsvRows(text: string): string[][] {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const first = lines[0];
  const delimiter = first.includes("\t")
    ? "\t"
    : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length
      ? ";"
      : ",";

  return lines.map((line) => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  });
}

function parseQuestionsFromCsv(text: string): ParsedExamQuestion[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) =>
    h
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
  );

  const hasQuestionHeader = header.some((h) => h.includes("cau hoi") || h.includes("question") || h.includes("noi dung"));
  const dataRows = hasQuestionHeader ? rows.slice(1) : rows;

  const parsed: ParsedExamQuestion[] = [];
  const explicitPts: boolean[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    if (r.length < 5 || !r[0]) continue;
    const qText = r[0].trim();
    const opts = [r[1] || "", r[2] || "", r[3] || "", r[4] || ""].map((o) => o.trim()).filter(Boolean);
    if (!qText || opts.length < 2) continue;

    const ansRaw = (r[5] || "A").trim().toUpperCase();
    let correctIndex = 0;
    if (["A", "B", "C", "D"].includes(ansRaw)) {
      correctIndex = ansRaw.charCodeAt(0) - 65;
    } else if (["1", "2", "3", "4"].includes(ansRaw)) {
      correctIndex = Number(ansRaw) - 1;
    }
    if (correctIndex < 0 || correctIndex >= opts.length) correctIndex = 0;

    const level = normalizeCognitiveLevel(r[6]);
    const rawPt = Number(r[7]);
    const hasPt = !Number.isNaN(rawPt) && rawPt > 0;
    explicitPts.push(hasPt);

    parsed.push({
      id: `q${Date.now()}_${i + 1}`,
      level,
      question: /^câu\s+\d+/i.test(qText) ? qText : `Câu ${parsed.length + 1}: ${qText}`,
      options: opts,
      correctIndex,
      points: hasPt ? rawPt : 2,
    });
  }

  return distributeTenPoints(parsed, explicitPts);
}

/**
 * Tách danh sách câu hỏi trắc nghiệm từ văn bản tiếng Việt (.docx / .txt / .md)
 * Hỗ trợ:
 * - "Câu 1:", "Câu 1.", "1.", "1)", "Question 1:", kèm tag "[Nhận biết]", "(Thông hiểu)", "[Vận dụng]", "(2đ)"
 * - Đáp án A. B. C. D. trên từng dòng hoặc nhiều đáp án trên cùng 1 dòng (ngăn bởi tab / >=2 khoảng trắng)
 * - Đánh dấu đáp án đúng bằng dấu * trước đáp án (*B.), chữ "(Đúng)" cuối đáp án, dòng "Đáp án: B" dưới từng câu,
 *   hoặc bảng đáp án cuối đề ("ĐÁP ÁN: 1.A 2.B 3.C 4.D" / "1-A, 2-B...")
 */
export function parseExamQuestionsFromText(rawText: string): {
  inferredTitle: string;
  inferredDurationMinutes?: number;
  questions: ParsedExamQuestion[];
} {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  let lines = normalized.split("\n").map((l) => l.trim());

  // 1. Tách bảng ĐÁP ÁN ở cuối đề (nếu có)
  const answerTableMap = new Map<number, number>();
  const answerSectionIdx = lines.findIndex((line, idx) => {
    if (idx < 3) return false;
    return /^(?:bảng\s+đáp\s+án|đáp\s+án\s+đề|đáp\s+án\s+tham\s+khảo|đáp\s+án|answer\s+key)\s*[:\-]?$/i.test(line);
  });

  if (answerSectionIdx >= 0) {
    const tailText = lines.slice(answerSectionIdx).join(" ");
    const pairRegex = /(?:câu\s*)?(\d{1,3})\s*[.:\-)\s]\s*([ABCD])\b/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(tailText)) !== null) {
      const qNum = Number(m[1]);
      const ansIdx = m[2].toUpperCase().charCodeAt(0) - 65;
      if (qNum > 0 && ansIdx >= 0 && ansIdx <= 3) {
        answerTableMap.set(qNum, ansIdx);
      }
    }
    lines = lines.slice(0, answerSectionIdx);
  } else {
    // Kiểm tra dòng cuối cùng có dạng "Đáp án: 1A 2B 3C..."
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 5); i--) {
      if (/^(?:bảng\s+)?đáp\s*án\s*[:\-]/i.test(lines[i]) && /\d+\s*[.:\-]?\s*[ABCD]\b/i.test(lines[i])) {
        const pairRegex = /(\d{1,3})\s*[.:\-)]?\s*([ABCD])\b/gi;
        let hasMulti = 0;
        let m: RegExpExecArray | null;
        while ((m = pairRegex.exec(lines[i])) !== null) {
          hasMulti++;
          answerTableMap.set(Number(m[1]), m[2].toUpperCase().charCodeAt(0) - 65);
        }
        if (hasMulti >= 2) {
          lines.splice(i, 1);
        }
      }
    }
  }

  let inferredTitle = "";
  let inferredDurationMinutes: number | undefined;

  const questionStartRegex =
    /^(?:(?:câu\s*(?:hỏi)?|bài|question)\s*(\d{1,3})\s*(?:[\[(]([^\])]+)[\])])?\s*[:.)\-]?\s*(.*)|(\d{1,3})\s*[.)]\s+(.+))$/i;
  const answerLineRegex = /^(?:đáp\s*án(?:\s*đúng)?|đa|kq|kết\s*quả|answer|key)\s*[:=\-]\s*\*?([ABCD])\b/i;
  const levelLineRegex = /^(?:mức\s*độ|cấp\s*độ|level)\s*[:=\-]\s*(.+)$/i;

  interface DraftQ {
    qNum: number;
    level: "NHAN_BIET" | "THONG_HIEU" | "VAN_DUNG";
    hasExplicitLevel: boolean;
    points: number;
    hasExplicitPoints: boolean;
    questionLines: string[];
    options: string[];
    correctIndex: number | null;
  }

  const drafts: DraftQ[] = [];
  let current: DraftQ | null = null;

  function splitInlineOptions(line: string): Array<{ letter: string; text: string; starred: boolean }> {
    const inlineRegex = /(?:^|\t|\s{2,})(\*?)\s*([ABCD])\s*[.)]\s+/g;
    const matches: Array<{ start: number; contentStart: number; letter: string; starred: boolean }> = [];
    let m: RegExpExecArray | null;
    while ((m = inlineRegex.exec(line)) !== null) {
      const leadLen = m[0].length - m[0].trimStart().length;
      matches.push({
        start: m.index + leadLen,
        contentStart: m.index + m[0].length,
        letter: m[2].toUpperCase(),
        starred: m[1] === "*",
      });
    }
    if (matches.length === 0 || matches[0].start > 0) return [];
    return matches.map((hit, idx) => {
      const end = idx + 1 < matches.length ? matches[idx + 1].start : line.length;
      return {
        letter: hit.letter,
        text: line.slice(hit.contentStart, end).trim(),
        starred: hit.starred,
      };
    });
  }

  for (const line of lines) {
    if (!line) continue;

    if (!current) {
      const durMatch = line.match(/thời\s*(?:gian|lượng)(?:\s*làm\s*bài)?\s*[:\-]?\s*(\d{1,3})\s*phút/i);
      if (durMatch) {
        const mins = Number(durMatch[1]);
        if (mins >= 5 && mins <= 180) inferredDurationMinutes = mins;
      }
    }

    const qMatch = line.match(questionStartRegex);
    // Tránh nhầm dòng kiểu "1.A 2.B" là câu hỏi
    const looksLikeOptionOrAnswerRow = /^\d+\s*[.)]\s*[ABCD]\s+\d+\s*[.)]\s*[ABCD]/i.test(line);

    if (qMatch && !looksLikeOptionOrAnswerRow) {
      const qNum = Number(qMatch[1] || qMatch[4] || drafts.length + 1);
      const bracketMeta = qMatch[2] || "";
      let body = (qMatch[3] ?? qMatch[5] ?? "").trim();

      let level: "NHAN_BIET" | "THONG_HIEU" | "VAN_DUNG" = "THONG_HIEU";
      let hasExplicitLevel = false;
      let points = 1;
      let hasExplicitPoints = false;

      // Bóc tách tag mức độ & điểm trong ngoặc đầu câu hỏi, VD: "[Nhận biết - 2đ]" hoặc "(Vận dụng)"
      const metaCombined = `${bracketMeta} ${body.match(/^[\[(]([^\])]+)[\])]/)?.[1] || ""}`.trim();
      if (metaCombined) {
        if (/nhận\s*biết|thông\s*hiểu|vận\s*dụng|\b(?:nb|th|vd|vdc)\b/i.test(metaCombined)) {
          level = normalizeCognitiveLevel(metaCombined);
          hasExplicitLevel = true;
        }
        const ptMatch = metaCombined.match(/(\d+(?:[.,]\d+)?)\s*(?:điểm|đ\b|pts?\b)/i);
        if (ptMatch) {
          points = Number(ptMatch[1].replace(",", "."));
          hasExplicitPoints = points > 0;
        }
      }
      body = body.replace(/^[\[(](?:nhận\s*biết|thông\s*hiểu|vận\s*dụng|\d+(?:[.,]\d+)?\s*(?:điểm|đ))[^\])]*[\])]\s*/i, "");

      current = {
        qNum,
        level,
        hasExplicitLevel,
        points: hasExplicitPoints ? points : 1,
        hasExplicitPoints,
        questionLines: body ? [body] : [],
        options: [],
        correctIndex: null,
      };
      drafts.push(current);
      continue;
    }

    if (!current) {
      if (
        !inferredTitle &&
        line.length >= 5 &&
        line.length <= 140 &&
        !/^(?:trường|họ\s*và\s*tên|lớp\s*:|mã\s*đề|thời\s*gian|môn\s*:)/i.test(line)
      ) {
        inferredTitle = line.replace(/^(?:tiêu\s*đề|tên\s*đề|đề\s*kiểm\s*tra)\s*[:\-]\s*/i, "").trim();
      }
      continue;
    }

    const ansMatch = line.match(answerLineRegex);
    if (ansMatch) {
      current.correctIndex = ansMatch[1].toUpperCase().charCodeAt(0) - 65;
      continue;
    }

    const lvlMatch = line.match(levelLineRegex);
    if (lvlMatch) {
      current.level = normalizeCognitiveLevel(lvlMatch[1]);
      current.hasExplicitLevel = true;
      continue;
    }

    const inlineOpts = splitInlineOptions(line);
    if (inlineOpts.length > 0) {
      for (const opt of inlineOpts) {
        let optText = opt.text;
        let isCorrect = opt.starred;
        if (/\((?:đúng|đáp\s*án\s*đúng|correct)\)\s*$/i.test(optText)) {
          isCorrect = true;
          optText = optText.replace(/\s*\((?:đúng|đáp\s*án\s*đúng|correct)\)\s*$/i, "").trim();
        }
        const optIdx = opt.letter.charCodeAt(0) - 65;
        while (current.options.length < optIdx) {
          current.options.push("");
        }
        current.options[optIdx] = optText;
        if (isCorrect) {
          current.correctIndex = optIdx;
        }
      }
      continue;
    }

    // Dòng tiếp nối nội dung câu hỏi hoặc đáp án trước đó
    if (current.options.length === 0) {
      current.questionLines.push(line);
    } else {
      current.options[current.options.length - 1] = `${current.options[current.options.length - 1]} ${line}`.trim();
    }
  }

  const validDrafts = drafts.filter((d) => d.questionLines.join(" ").trim() && d.options.filter(Boolean).length >= 2);
  const explicitPtsFlags = validDrafts.map((d) => d.hasExplicitPoints);

  const built: ParsedExamQuestion[] = validDrafts.map((d, idx) => {
    const cleanOptions = d.options.map((o, oi) => o || `Phương án ${String.fromCharCode(65 + oi)}`);
    while (cleanOptions.length < 4) {
      cleanOptions.push(`Phương án ${String.fromCharCode(65 + cleanOptions.length)}`);
    }
    const tableAns = answerTableMap.get(d.qNum) ?? answerTableMap.get(idx + 1);
    const chosenCorrect =
      d.correctIndex !== null && d.correctIndex >= 0 && d.correctIndex < cleanOptions.length
        ? d.correctIndex
        : tableAns !== undefined && tableAns >= 0 && tableAns < cleanOptions.length
          ? tableAns
          : 0;

    const rawQ = d.questionLines.join(" ").trim();
    const formattedQuestion = /^câu\s+\d+/i.test(rawQ) ? rawQ : `Câu ${idx + 1}: ${rawQ}`;

    const autoLevel: "NHAN_BIET" | "THONG_HIEU" | "VAN_DUNG" = d.hasExplicitLevel
      ? d.level
      : idx < Math.ceil(validDrafts.length * 0.4)
        ? "NHAN_BIET"
        : idx < Math.ceil(validDrafts.length * 0.75)
          ? "THONG_HIEU"
          : "VAN_DUNG";

    return {
      id: `q${Date.now()}_${idx + 1}`,
      level: autoLevel,
      question: formattedQuestion,
      options: cleanOptions.slice(0, 4),
      correctIndex: chosenCorrect,
      points: d.points,
    };
  });

  return {
    inferredTitle,
    inferredDurationMinutes,
    questions: distributeTenPoints(built, explicitPtsFlags),
  };
}

/**
 * Đọc tệp đề bài tập (.docx, .txt, .md, .csv, .json, .pdf, ảnh) để tự động điền Tiêu đề, Nội dung đề bài, Rubric và đính kèm tệp
 */
export async function parseHomeworkUploadFile(file: File): Promise<ParsedHomeworkUploadResult> {
  const attachment = await buildAttachmentPayload(file);
  const lower = file.name.toLowerCase();
  let extracted = "";
  let isTextExtracted = false;

  if (lower.endsWith(".docx")) {
    extracted = await extractTextFromDocx(file);
    isTextExtracted = extracted.trim().length > 0;
  } else if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".json")
  ) {
    extracted = (await file.text()).trim();
    isTextExtracted = extracted.length > 0;
  }

  let suggestedTitle = cleanTitleFromFilename(file.name);
  let suggestedRubric = "";
  let problemStatement = extracted;

  if (isTextExtracted) {
    const lines = extracted
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    // Tách dòng Tiêu đề và dòng Rubric nếu giáo viên có ghi trong tệp
    const bodyLines: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const titleMatch = line.match(/^(?:tiêu\s*đề|tên\s*bài\s*tập|chủ\s*đề|bài\s*tập)\s*[:\-]\s*(.+)$/i);
      if (titleMatch && i <= 2) {
        suggestedTitle = titleMatch[1].trim();
        continue;
      }
      const rubricMatch = line.match(/^(?:tiêu\s*chí\s*(?:chấm|rubric)?|rubric|thang\s*điểm)\s*[:\-]\s*(.+)$/i);
      if (rubricMatch) {
        suggestedRubric = rubricMatch[1].trim();
        continue;
      }
      bodyLines.push(line);
    }

    if (
      lines.length > 1 &&
      lines[0].length <= 120 &&
      !/^(?:câu|bài)\s*\d+/i.test(lines[0]) &&
      suggestedTitle === cleanTitleFromFilename(file.name)
    ) {
      suggestedTitle = lines[0].replace(/^#+\s*/, "").trim();
    }

    problemStatement = bodyLines.join("\n");
  }

  return {
    attachment,
    suggestedTitle,
    problemStatement,
    suggestedRubric,
    isTextExtracted,
  };
}

/**
 * Đọc tệp đề kiểm tra (.docx, .txt, .md, .csv, .json, .pdf, ảnh) để tự động bóc tách danh sách câu hỏi trắc nghiệm & đính kèm tệp gốc
 */
export async function parseExamUploadFile(file: File): Promise<ParsedExamUploadResult> {
  const attachment = await buildAttachmentPayload(file);
  const lower = file.name.toLowerCase();
  const fallbackTitle = cleanTitleFromFilename(file.name);

  if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
    const text = await file.text();
    const questions = parseQuestionsFromCsv(text);
    return {
      attachment,
      suggestedTitle: fallbackTitle,
      questions,
      extractedRawText: text,
      isVisualOnlyDocument: false,
    };
  }

  if (lower.endsWith(".json")) {
    const text = await file.text();
    const data = JSON.parse(text);
    const rawArr: any[] = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : [];
    const parsed: ParsedExamQuestion[] = rawArr
      .filter((q) => q && q.question && Array.isArray(q.options) && q.options.length >= 2)
      .map((q, idx) => ({
        id: q.id || `q${Date.now()}_${idx + 1}`,
        level: normalizeCognitiveLevel(q.level),
        question: String(q.question).trim(),
        options: q.options.map((o: any) => String(o).trim()),
        correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex) || 0)),
        points: Number(q.points) > 0 ? Number(q.points) : 1,
      }));
    return {
      attachment,
      suggestedTitle: (typeof data?.title === "string" && data.title.trim()) || fallbackTitle,
      suggestedDurationMinutes: Number(data?.durationMinutes) > 0 ? Number(data.durationMinutes) : undefined,
      questions: distributeTenPoints(parsed),
      extractedRawText: text,
      isVisualOnlyDocument: false,
    };
  }

  if (lower.endsWith(".docx") || lower.endsWith(".txt") || lower.endsWith(".md")) {
    const text = lower.endsWith(".docx") ? await extractTextFromDocx(file) : await file.text();
    const { inferredTitle, inferredDurationMinutes, questions } = parseExamQuestionsFromText(text);
    return {
      attachment,
      suggestedTitle: inferredTitle || fallbackTitle,
      suggestedDurationMinutes: inferredDurationMinutes,
      questions,
      extractedRawText: text,
      isVisualOnlyDocument: false,
    };
  }

  // PDF hoặc Ảnh chụp đề thi (.pdf, .png, .jpg, .webp): đính kèm trực tiếp + hỗ trợ tạo nhanh phiếu đáp án A/B/C/D
  return {
    attachment,
    suggestedTitle: fallbackTitle,
    questions: [],
    extractedRawText: "",
    isVisualOnlyDocument: true,
  };
}

/**
 * Tạo nhanh khung câu hỏi phiếu trả lời A/B/C/D khi giáo viên tải lên đề dạng PDF / Ảnh chụp
 */
export function generateAnswerSheetForVisualExam(questionCount: number, answerKeyInput?: string): ParsedExamQuestion[] {
  const count = Math.max(1, Math.min(50, Math.round(questionCount || 5)));
  const draft: ParsedExamQuestion[] = Array.from({ length: count }, (_, idx) => ({
    id: `q${Date.now()}_${idx + 1}`,
    level: idx < Math.ceil(count * 0.4) ? "NHAN_BIET" : idx < Math.ceil(count * 0.75) ? "THONG_HIEU" : "VAN_DUNG",
    question: `Câu ${idx + 1}: Xem nội dung câu ${idx + 1} trong tệp đề đính kèm bên trên và chọn đáp án đúng`,
    options: ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
    correctIndex: 0,
    points: 1,
  }));

  const distributed = distributeTenPoints(draft);
  return answerKeyInput?.trim() ? applyQuickAnswerKeyString(distributed, answerKeyInput).questions : distributed;
}

/**
 * Áp dụng nhanh chuỗi đáp án đúng (VD: "1A 2C 3B 4D 5A" hoặc "A C B D A") vào danh sách câu hỏi hiện có
 */
export function applyQuickAnswerKeyString<T extends { options: string[]; correctIndex: number }>(
  questions: T[],
  keyString: string
): { questions: T[]; matchedCount: number } {
  const clean = keyString.trim().toUpperCase();
  if (!clean || questions.length === 0) return { questions, matchedCount: 0 };

  const next = questions.map((q) => ({ ...q }));
  let matchedCount = 0;

  // Dạng có số thứ tự: 1A, 1.A, 1-B, 2:C
  const numberedRegex = /(\d{1,3})\s*[.:\-)]?\s*([ABCD])\b/g;
  const numberedHits: Array<{ idx: number; ans: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = numberedRegex.exec(clean)) !== null) {
    numberedHits.push({ idx: Number(m[1]) - 1, ans: m[2].charCodeAt(0) - 65 });
  }

  if (numberedHits.length > 0) {
    for (const hit of numberedHits) {
      if (hit.idx >= 0 && hit.idx < next.length && hit.ans >= 0 && hit.ans < next[hit.idx].options.length) {
        next[hit.idx].correctIndex = hit.ans;
        matchedCount++;
      }
    }
    return { questions: next, matchedCount };
  }

  // Dạng liệt kê liên tiếp: A B C D A hoặc ABCD
  const letters = clean.match(/[ABCD]/g) || [];
  for (let i = 0; i < Math.min(letters.length, next.length); i++) {
    const ans = letters[i].charCodeAt(0) - 65;
    if (ans >= 0 && ans < next[i].options.length) {
      next[i].correctIndex = ans;
      matchedCount++;
    }
  }
  return { questions: next, matchedCount };
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) {
    return new Blob([], { type: "application/octet-stream" });
  }
  const meta = dataUrl.slice(0, commaIdx);
  const b64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = meta.match(/^data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes.buffer], { type: mime });
}

export function downloadDataUrlFile(dataUrl: string, filename: string) {
  const blob = dataUrlToBlob(dataUrl);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "tep-dinh-kem";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function triggerTextFileDownload(filename: string, content: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSampleHomeworkTemplate(subjectLabel = "Toán học") {
  const sample = [
    `Tiêu đề: Phiếu bài tập ${subjectLabel} — Vận dụng giải bài toán thực tiễn`,
    `Rubric: Xác định đúng mô hình và điều kiện xác định (3đ) · Biến đổi và tính toán chính xác từng bước (5đ) · Kết luận đầy đủ đơn vị thực tế (2đ)`,
    ``,
    `Bài 1 (4.0 điểm):`,
    `Lập bảng biến thiên và xác định giá trị lớn nhất, nhỏ nhất của hàm số biểu diễn chi phí vận hành trên đoạn [1; 6].`,
    ``,
    `Bài 2 (6.0 điểm):`,
    `Một cổng vòm hình Parabol có chiều rộng chân cổng là 8m và chiều cao tại đỉnh cổng là 6m.`,
    `a) Chọn hệ trục tọa độ Oxy thích hợp và lập phương trình chính tắc của vòm Parabol.`,
    `b) Một xe tải rộng 2,4m, cao 4,2m đi vào chính giữa cổng thì có qua lọt an toàn không? Giải thích rõ bằng phép tính.`,
  ].join("\n");

  triggerTextFileDownload("Mau_de_bai_tap_LMS.txt", sample);
}

export function downloadSampleExamTemplate(subjectLabel = "Toán học") {
  const sample = [
    `Kiểm tra 15 phút ${subjectLabel} — Chuyên đề Hàm số & Ứng dụng (GDPT 2018)`,
    `Thời gian làm bài: 15 phút`,
    ``,
    `Câu 1 [Nhận biết]: Tập xác định của hàm số y = 1 / (x - 2) là tập hợp nào sau đây?`,
    `A. R`,
    `*B. R \\ {2}`,
    `C. (2; +∞)`,
    `D. [2; +∞)`,
    ``,
    `Câu 2 [Nhận biết]: Đồ thị hàm số bậc hai y = x^2 - 4x + 3 có trục đối xứng là đường thẳng nào?`,
    `A. x = -2`,
    `B. x = 4`,
    `*C. x = 2`,
    `D. x = 1`,
    ``,
    `Câu 3 [Thông hiểu]: Giá trị nhỏ nhất của hàm số y = (x - 3)^2 + 5 trên tập số thực R bằng bao nhiêu?`,
    `*A. 5`,
    `B. 3`,
    `C. -3`,
    `D. 0`,
    ``,
    `Câu 4 [Thông hiểu]: Điểm nào sau đây thuộc đồ thị của hàm số y = 2x^2 - 3x + 1?`,
    `A. M(1; 2)`,
    `B. N(2; 1)`,
    `C. P(0; -1)`,
    `*D. Q(2; 3)`,
    ``,
    `Câu 5 [Vận dụng]: Một quả bóng được ném lên theo phương thẳng đứng có độ cao h(t) = -5t^2 + 20t + 1 (m) sau t giây. Độ cao cực đại của quả bóng đạt được là bao nhiêu?`,
    `A. 20 m`,
    `*B. 21 m`,
    `C. 16 m`,
    `D. 25 m`,
  ].join("\n");

  triggerTextFileDownload("Mau_de_kiem_tra_trac_nghiem.txt", sample);
}

export interface StructuredDocumentSlide {
  slideId: string;
  orderIndex: number;
  type: "CONTENT" | "QUIZ_MCQ" | "QUIZ_TRUE_FALSE" | "POLL";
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

export interface ParsedTeacherLessonDocument {
  attachment: UploadedFileAttachment;
  suggestedTitle: string;
  extractedText: string;
  pptxSlides: Array<{ title: string; bullets: string[] }>;
  structuredSlides: StructuredDocumentSlide[];
  isImage: boolean;
}

const ADMIN_NOISE_PATTERNS = [
  /^sở\s+giáo\s+dục/i,
  /^phòng\s+giáo\s+dục/i,
  /^cộng\s+hòa\s+xã\s+hội/i,
  /^độc\s+lập\s*[-–]/i,
  /^trường\s+(thpt|thcs|tiểu\s+học)/i,
  /^tổ\s+chuyên\s+môn/i,
  /^họ\s+và\s+tên\s+học\s+sinh/i,
  /^mã\s+hs\s*\/\s*điểm/i,
  /^\.{4,}/,
  /^\(lưu\s+ý\s+dành\s+cho\s+giáo\s+viên/i,
  /^lớp\s+áp\s+dụng$/i,
  /^chủ\s+đề\s+bài\s+học$/i,
  /^hạng\s+mục$/i,
  /^tiêu\s+chí\s+chấm\s+điểm/i,
  /^điểm\s+tối\s+đa$/i,
];

function isAdminNoiseLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length < 2) return true;
  if (/^[._\-=\s]+$/.test(t)) return true;
  return ADMIN_NOISE_PATTERNS.some((re) => re.test(t));
}

/**
 * Bộ phân tách ngữ nghĩa tài liệu giáo viên:
 * - Mỗi "Bài 1 / Bài 2 / Mục I / Hoạt động 1..." -> 1 Slide bài tập / kiến thức riêng biệt (không cắt ngang đề)
 * - Mỗi "Câu 1 / Câu 2..." có phương án A. B. C. D. -> 1 Slide Mini-game Quizizz riêng biệt (tự bắt đáp án đúng *A.)
 * - Phần Rubric / Tiêu chí chấm -> 1 Slide tổng kết cuối
 */
export function buildStructuredSlidesFromText(
  rawText: string,
  docTitle: string,
  fileName: string
): StructuredDocumentSlide[] {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0);

  const slides: StructuredDocumentSlide[] = [];
  let introTitle = docTitle;
  const introBullets: string[] = [];

  // 1. Tách riêng các câu trắc nghiệm (Câu N ... + A. B. C. D.) và các khối Bài N / Phần / Mục
  const isExerciseHeader = (line: string) =>
    /^(bài\s+\d+|bài\s+tập\s+\d+|hoạt\s+động\s+\d+|mục\s+\d+|chủ\s+đề\s+\d+|vấn\s+đề\s+\d+)\b/i.test(line);
  const isSectionHeader = (line: string) =>
    /^(phần\s+[ivx\d]+|[ivx]+\.\s+)/i.test(line);
  const isRubricHeader = (line: string) =>
    /rubric|tiêu\s+chí\s+chấm|hướng\s+dẫn\s+chấm|thang\s+điểm/i.test(line);
  const isQuestionHeader = (line: string) =>
    /^(câu\s+\d+|question\s+\d+)\s*(\[[^\]]+\])?\s*[:.)\-]/i.test(line);
  const optionMatch = (line: string) =>
    /^(\*)?\s*([A-D])\s*[.):\-]\s*(.+)$/i.exec(line);

  let currentSectionLabel = "";
  let i = 0;

  // Thu thập phần giới thiệu đầu tài liệu trước khi gặp Phần / Bài / Câu đầu tiên
  while (
    i < rawLines.length &&
    !isExerciseHeader(rawLines[i]) &&
    !isQuestionHeader(rawLines[i]) &&
    !isSectionHeader(rawLines[i])
  ) {
    const line = rawLines[i];
    if (!isAdminNoiseLine(line)) {
      if (
        /^(bài\s+tập\s+chuyên\s+đề|chuyên\s+đề|phiếu\s+bài\s+tập|giáo\s+án)/i.test(line) &&
        line.length <= 120
      ) {
        introTitle = line;
      } else if (introBullets.length < 4 && line.length >= 10) {
        introBullets.push(line);
      }
    }
    i++;
  }

  slides.push({
    slideId: `doc-intro-${Date.now()}`,
    orderIndex: 0,
    type: "CONTENT",
    title: introTitle || docTitle,
    subtitle: `Tài liệu giáo viên: ${fileName}`,
    bulletPoints:
      introBullets.length > 0
        ? introBullets
        : [
            `Bài giảng & Phiếu bài tập trích xuất tự động từ tệp "${fileName}".`,
            `Mỗi bài tập và mỗi câu hỏi trắc nghiệm đã được tách riêng thành từng slide rõ ràng.`,
          ],
    exampleBox: `Tệp gốc đính kèm: ${fileName} — học sinh có thể tải về xem song song trong buổi học.`,
    teacherNotes: `Slide bìa giới thiệu mục tiêu và cấu trúc bài học từ tài liệu "${fileName}".`,
    imageDataUrl: null,
  });

  const rubricLines: string[] = [];
  let inRubricSection = false;

  while (i < rawLines.length) {
    const line = rawLines[i];

    if (isAdminNoiseLine(line)) {
      i++;
      continue;
    }

    // Kiểm tra mục Rubric / Hướng dẫn chấm
    if (isSectionHeader(line) && isRubricHeader(line)) {
      inRubricSection = true;
      currentSectionLabel = line;
      i++;
      continue;
    }
    if (inRubricSection) {
      rubricLines.push(line);
      i++;
      continue;
    }

    // Tiêu đề Phần (PHẦN I..., PHẦN II...) -> lưu làm nhãn phụ cho các slide bên trong
    if (isSectionHeader(line)) {
      currentSectionLabel = line;
      i++;
      continue;
    }

    // 1) MỖI CÂU TRẮC NGHIỆM (Câu 1... + A. B. C. D.) -> 1 SLIDE MINI-GAME QUIZIZZ RIÊNG BIỆT!
    if (isQuestionHeader(line)) {
      const promptParts: string[] = [line.replace(/^(câu\s+\d+|question\s+\d+)\s*/i, (m) => m.trim() + " ")];
      const opts: string[] = [];
      let correctIdx = 0;
      let hasExplicitCorrect = false;
      i++;

      while (i < rawLines.length) {
        const nextLine = rawLines[i];
        if (isQuestionHeader(nextLine) || isExerciseHeader(nextLine) || isSectionHeader(nextLine)) {
          break;
        }
        if (isAdminNoiseLine(nextLine)) {
          i++;
          continue;
        }
        // Xử lý cả trường hợp nhiều đáp án trên 1 dòng hoặc mỗi đáp án 1 dòng
        const om = optionMatch(nextLine);
        if (om) {
          const isStar = Boolean(om[1]);
          const optText = om[3].trim();
          const idx = opts.length;
          if (idx < 4) {
            opts.push(optText);
            if (isStar) {
              correctIdx = idx;
              hasExplicitCorrect = true;
            }
          }
        } else if (/^đáp\s+án\s*(đúng)?\s*[:\-]\s*([A-D])/i.test(nextLine)) {
          const ansM = /^đáp\s+án\s*(đúng)?\s*[:\-]\s*([A-D])/i.exec(nextLine);
          if (ansM) {
            const letterIdx = "ABCD".indexOf(ansM[2].toUpperCase());
            if (letterIdx >= 0) {
              correctIdx = letterIdx;
              hasExplicitCorrect = true;
            }
          }
        } else if (opts.length === 0) {
          promptParts.push(nextLine);
        }
        i++;
      }

      const fullPrompt = promptParts.join(" ").trim();
      if (opts.length >= 2) {
        slides.push({
          slideId: `doc-quiz-${Date.now()}-${slides.length + 1}`,
          orderIndex: slides.length,
          type: opts.length === 2 ? "QUIZ_TRUE_FALSE" : "QUIZ_MCQ",
          title: fullPrompt.slice(0, 68),
          questionPrompt: fullPrompt,
          options: opts,
          correctOptionIndex: Math.min(correctIdx, opts.length - 1),
          explanation: hasExplicitCorrect
            ? `Đáp án đúng đã được tự động nhận diện từ tài liệu gốc (${["A", "B", "C", "D"][Math.min(correctIdx, opts.length - 1)]}).`
            : "Giáo viên kiểm tra và tích chọn đáp án đúng trong trình biên tập.",
          timeLimitSeconds: 20,
          basePoints: 1000,
          teacherNotes: `Câu hỏi tách tự động từ "${fileName}".`,
        });
      } else {
        // Câu hỏi tự luận ngắn (không có A/B/C/D) -> 1 Slide kiến thức riêng
        slides.push({
          slideId: `doc-qtxt-${Date.now()}-${slides.length + 1}`,
          orderIndex: slides.length,
          type: "CONTENT",
          title: fullPrompt.slice(0, 90),
          subtitle: currentSectionLabel || `Tài liệu: ${fileName}`,
          bulletPoints: [fullPrompt],
          exampleBox: "",
          teacherNotes: `Trích từ "${fileName}".`,
          imageDataUrl: null,
        });
      }
      continue;
    }

    // 2) MỖI BÀI TẬP / HOẠT ĐỘNG (Bài 1..., Bài 2...) -> ĐÚNG 1 SLIDE RIÊNG BIỆT!
    if (isExerciseHeader(line)) {
      const exerciseTitle = line;
      const bodyLines: string[] = [];
      i++;
      while (i < rawLines.length) {
        const nextLine = rawLines[i];
        if (isExerciseHeader(nextLine) || isQuestionHeader(nextLine) || isSectionHeader(nextLine)) {
          break;
        }
        if (!isAdminNoiseLine(nextLine)) {
          bodyLines.push(nextLine);
        }
        i++;
      }

      // Tách đề dẫn & các ý con a), b), c) rõ ràng
      const subQuestions = bodyLines.filter((l) => /^[a-z]\)|^\d+\./i.test(l));
      const stemLines = bodyLines.filter((l) => !/^[a-z]\)|^\d+\./i.test(l));

      slides.push({
        slideId: `doc-ex-${Date.now()}-${slides.length + 1}`,
        orderIndex: slides.length,
        type: "CONTENT",
        title: exerciseTitle,
        subtitle: currentSectionLabel || `Tài liệu: ${fileName}`,
        bulletPoints:
          subQuestions.length > 0
            ? [...stemLines, ...subQuestions]
            : bodyLines.length > 0
              ? bodyLines
              : ["Nội dung trình bày theo đề bài trong tài liệu đính kèm."],
        exampleBox:
          stemLines.length > 0 && subQuestions.length > 0
            ? `Đề bài trọng tâm: ${stemLines.join(" ")}`
            : "",
        teacherNotes: `Slide riêng cho "${exerciseTitle}" — tách trọn vẹn từ tệp "${fileName}".`,
        imageDataUrl: null,
      });
      continue;
    }

    // 3) Đoạn văn bản kiến thức thông thường (không gắn nhãn Bài/Câu) -> gom thành 1 slide hợp lý (tối đa 4 ý)
    const paraBlock: string[] = [line];
    i++;
    while (
      i < rawLines.length &&
      paraBlock.length < 4 &&
      !isExerciseHeader(rawLines[i]) &&
      !isQuestionHeader(rawLines[i]) &&
      !isSectionHeader(rawLines[i])
    ) {
      if (!isAdminNoiseLine(rawLines[i])) {
        paraBlock.push(rawLines[i]);
      }
      i++;
    }
    slides.push({
      slideId: `doc-sec-${Date.now()}-${slides.length + 1}`,
      orderIndex: slides.length,
      type: "CONTENT",
      title: paraBlock[0].slice(0, 90),
      subtitle: currentSectionLabel || `Tài liệu: ${fileName}`,
      bulletPoints: paraBlock.length > 1 ? paraBlock.slice(1) : paraBlock,
      exampleBox: "",
      teacherNotes: `Trích từ tài liệu "${fileName}".`,
      imageDataUrl: null,
    });
  }

  // Thêm Slide Rubric cuối nếu có
  if (rubricLines.length > 0) {
    // Gom bảng Rubric (mỗi dòng gọn gàng)
    const compactRubric: string[] = [];
    for (let r = 0; r < rubricLines.length; r++) {
      const cur = rubricLines[r];
      if (/^(bài\s+\d+|phần\s+[ivx\d]+)$/i.test(cur) && r + 1 < rubricLines.length) {
        const desc = rubricLines[r + 1];
        const pts = r + 2 < rubricLines.length && /điểm/i.test(rubricLines[r + 2]) ? rubricLines[r + 2] : "";
        compactRubric.push(`${cur}${pts ? ` (${pts})` : ""}: ${desc}`);
        r += pts ? 2 : 1;
      } else {
        compactRubric.push(cur);
      }
    }
    slides.push({
      slideId: `doc-rubric-${Date.now()}`,
      orderIndex: slides.length,
      type: "CONTENT",
      title: "Tiêu chí chấm điểm (Rubric) & Hướng dẫn nộp bài",
      subtitle: `Tổng kết · ${fileName}`,
      bulletPoints: compactRubric.slice(0, 6),
      exampleBox: "Học sinh xem kỹ thang điểm để hoàn thành đầy đủ các ý yêu cầu.",
      teacherNotes: "Slide hướng dẫn chấm điểm và dặn dò nộp bài trên cổng LMS.",
      imageDataUrl: null,
    });
  }

  return slides.map((s, idx) => ({ ...s, orderIndex: idx }));
}

/**
 * Đọc nhanh nội dung từng slide (ppt/slides/slideN.xml) từ tệp PowerPoint .pptx ngay trên trình duyệt.
 */
async function extractSlidesFromPptx(file: File): Promise<Array<{ title: string; bullets: string[] }>> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  let eocdOffset = -1;
  const minEocdSearch = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minEocdSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return [];

  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const dec = new TextDecoder("utf-8");

  const slideEntries: Array<{ num: number; xml: string }> = [];
  let cursor = cdOffset;
  const cdEnd = cdOffset + cdSize;

  while (cursor + 46 <= cdEnd && cursor + 46 <= bytes.length) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const compMethod = view.getUint16(cursor + 10, true);
    const compSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const entryName = dec.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(entryName);
    if (!m) continue;

    if (localHeaderOffset + 30 > bytes.length) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    let xml = "";
    try {
      if (compMethod === 0) {
        xml = dec.decode(rawSlice);
      } else if (compMethod === 8 && typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("deflate-raw");
        const writer = ds.writable.getWriter();
        void writer.write(new Uint8Array(rawSlice));
        void writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        xml = dec.decode(new Uint8Array(outBuf));
      }
    } catch {
      continue;
    }

    if (xml) {
      slideEntries.push({ num: Number(m[1]), xml });
    }
  }

  slideEntries.sort((a, b) => a.num - b.num);
  return slideEntries
    .map((entry) => {
      const paragraphs: string[] = [];
      const pMatches = entry.xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [];
      for (const pXml of pMatches) {
        const texts = Array.from(pXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g))
          .map((x) =>
            x[1]
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .replace(/&quot;/g, '"')
              .replace(/&apos;/g, "'")
          )
          .join("")
          .trim();
        if (texts) paragraphs.push(texts);
      }
      if (paragraphs.length === 0) return null;
      return {
        title: paragraphs[0].slice(0, 120),
        bullets: paragraphs.slice(1, 7),
      };
    })
    .filter((x): x is { title: string; bullets: string[] } => Boolean(x));
}

/**
 * Đọc & đóng gói tài liệu giáo viên tự soạn (.docx, .pptx, .pdf, .txt, .md, ảnh) cho Bài giảng Thông minh AI.
 */
export async function parseTeacherLessonDocument(file: File): Promise<ParsedTeacherLessonDocument> {
  const attachment = await buildAttachmentPayload(file);
  const suggestedTitle = cleanTitleFromFilename(file.name);
  const lower = file.name.toLowerCase();
  const isImage =
    attachment.mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(lower);

  let extractedText = "";
  let pptxSlides: Array<{ title: string; bullets: string[] }> = [];

  try {
    if (lower.endsWith(".docx")) {
      extractedText = await extractTextFromDocx(file);
    } else if (lower.endsWith(".pptx")) {
      pptxSlides = await extractSlidesFromPptx(file);
      extractedText = pptxSlides
        .map((s, idx) => `Slide ${idx + 1}: ${s.title}\n${s.bullets.map((b) => `- ${b}`).join("\n")}`)
        .join("\n\n");
    } else if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
      extractedText = await file.text();
    }
  } catch {
    extractedText = "";
  }

  let structuredSlides: StructuredDocumentSlide[] = [];
  if (pptxSlides.length > 0) {
    structuredSlides = pptxSlides.map((ps, idx) => ({
      slideId: `pptx-${Date.now()}-${idx + 1}`,
      orderIndex: idx,
      type: "CONTENT",
      title: ps.title || `Slide ${idx + 1}`,
      subtitle: `PowerPoint: ${file.name}`,
      bulletPoints: ps.bullets.length > 0 ? ps.bullets : ["Nội dung trình bày theo slide PowerPoint gốc."],
      exampleBox: "",
      teacherNotes: `Trình chiếu từ slide ${idx + 1} của tệp "${file.name}".`,
      imageDataUrl: null,
    }));
  } else if (extractedText.trim()) {
    structuredSlides = buildStructuredSlidesFromText(extractedText.trim(), suggestedTitle || file.name, file.name);
  }

  return {
    attachment,
    suggestedTitle,
    extractedText: extractedText.trim().slice(0, 14000),
    pptxSlides,
    structuredSlides,
    isImage,
  };
}
