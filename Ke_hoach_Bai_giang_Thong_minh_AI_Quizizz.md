# Kế hoạch Triển khai: Bài giảng Thông minh AI, Trình chiếu TV/Máy chiếu & Mini-game Tương tác kiểu Quizizz

> **Mục tiêu:** Nâng cấp phân hệ **Lớp học thông minh (`/lms-smartclass`)** và **Thời khóa biểu** để Giáo viên có thể **soạn nhanh Slide bài giảng + Giáo trình + Câu hỏi Mini-game bằng AI**, gắn vào đúng **tiết học**, trình chiếu trực tiếp lên **Máy tính / Máy chiếu / Tivi**, đồng thời **Học sinh đăng nhập trên Điện thoại / Tablet** xem đồng bộ bài giảng và tham gia **Mini-game trả lời nhanh kiểu Quizizz** với bảng xếp hạng và thống kê chi tiết cuối buổi.
>
> **Nguyên tắc bắt buộc:**
> - Giữ nguyên 100% chức năng, nghiệp vụ, API, database, phân quyền RBAC/ABAC và dữ liệu thật hiện có.
> - Đồng bộ 100% với **Enterprise SaaS Design System** (`Primary #1677D2`, `Navy #16365C`, `Background #F5F7FB`, `Surface #FFFFFF`, `Border #E5EAF1`, bo góc `10–12px`, viền mảnh `1px`, không dùng `border-2`).
> - Tuân thủ Supabase Postgres Best Practices (RLS + `FORCE ROW LEVEL SECURITY` bọc `(SELECT ...)`, đầy đủ index khóa ngoại, thu hồi quyền trực tiếp `anon`/`authenticated`).

---

## 1. Phạm vi Nghiệp vụ Cốt lõi

### 1.1. Công cụ Soạn bài giảng & Slide nhanh bằng AI (Dành cho Giáo viên)
- **Đầu vào tối giản**:
  - Chọn **Lớp học**, **Môn học**, **Tiết học cụ thể trong Thời khóa biểu** (`timetable_slot_id`, tùy chọn).
  - Nhập **Tên bài học / Chủ đề GDPT 2018**, **Mục tiêu / Yêu cầu cần đạt hoặc dàn ý ngắn**.
  - Chọn **Số lượng Slide kiến thức** (mặc định 5–8 slide), **Số câu hỏi Mini-game** (mặc định 4–6 câu), **Mức độ** (Cơ bản / Nâng cao / Ôn tập).
- **Đầu ra ngay lập tức**:
  - Bộ **Slide bài giảng hoàn chỉnh** gồm: tiêu đề slide, nội dung trọng tâm dạng gạch đầu dòng trực quan, ví dụ minh họa, **ghi chú giáo trình cho giáo viên (`teacher_notes`)**, gợi ý hình ảnh/sơ đồ.
  - Xen kẽ sẵn các **Slide Mini-game kiểu Quizizz** (Trắc nghiệm 4 đáp án A/B/C/D, Đúng/Sai nhanh, Bình chọn/Khảo sát ý kiến) kèm đáp án đúng, giải thích ngắn và thời gian đếm ngược (15s / 20s / 30s).
- **Chỉnh sửa & Tùy biến sau khi AI tạo**:
  - Thêm/sửa/xóa từng slide, sắp xếp lại thứ tự slide (lên/xuống).
  - Tải ảnh minh họa / tệp đính kèm cho slide (đi qua quét kiểm dịch M7.4).
  - Chèn thêm bất kỳ **Mini-game / Câu hỏi trắc nghiệm** mới nào ở bất kỳ vị trí nào trong bài giảng.
  - Gắn bài giảng vào đúng **tiết học trên Thời khóa biểu** hoặc đổi tiết học linh hoạt.

### 1.2. Chế độ Trình chiếu cho Giáo viên (Máy tính / Máy chiếu / Tivi)
- Nút **"Chiếu lên TV / Máy chiếu"** mở giao diện **Fullscreen Presenter Mode**:
  - Tỷ lệ chữ lớn, độ tương phản cao, hiển thị đẹp trên màn hình rộng (16:9 TV/máy chiếu).
  - Hiển thị **Mã phòng 6 ký tự**, tên lớp, môn học, số học sinh đang kết nối trực tiếp.
  - Thanh điều khiển nhanh: `Slide trước` / `Slide sau` (hỗ trợ phím mũi tên `←` `→` trên bàn phím / bút trình chiếu), `Mở câu hỏi Mini-game`, `Khóa & Hiện đáp án`, `Xem Bảng xếp hạng`, `Kết thúc buổi học`.
  - Khi đang chiếu câu hỏi Mini-game: hiện đồng hồ đếm ngược lớn, bộ đếm số học sinh đã trả lời (`18 / 32 HS`), biểu đồ tỷ lệ chọn từng đáp án `A / B / C / D` sau khi khóa câu, và bảng xếp hạng tức thời.

### 1.3. Chế độ Học sinh trên Điện thoại / Tablet (Đồng bộ Realtime)
- Học sinh đăng nhập bằng tài khoản của mình trên điện thoại/tablet:
  - Tự động nhìn thấy banner/thẻ **"Tiết học đang trực tiếp (LIVE)"** của đúng lớp mình (tại `/overview`, `/lms-smartclass`, và trên ô tiết học của Thời khóa biểu) — chạm 1 lần vào ngay.
  - **Đồng bộ slide tự động**: Khi giáo viên chuyển slide trên TV/máy chiếu, màn hình điện thoại/tablet của học sinh tự nhảy sang đúng slide đó.
  - **Trả lời Mini-game kiểu Quizizz**:
    - 4 nút đáp án màu lớn thân thiện cảm ứng (A - Xanh dương, B - Xanh lá, C - Vàng cam, D - Đỏ san hô).
    - Thanh tiến trình đếm ngược đồng bộ theo thời gian máy chủ.
    - Chấm điểm tức thì theo công thức chuẩn game hóa:
      - **Trả lời đúng**: `500` điểm cơ bản + tối đa `500` điểm thưởng tốc độ (theo `response_time_ms / time_limit_ms`) + thưởng chuỗi đúng liên tiếp (`streakBonus = min(streak - 1, 5) * 100`).
      - **Trả lời sai / hết giờ**: `0` điểm, reset chuỗi `streak`.
    - Hiển thị phản hồi ngay trên điện thoại (*Chính xác! +920 điểm · 2.3 giây · Streak x3* + giải thích đáp án khi giáo viên mở đáp án).

### 1.4. Tổng kết & Thống kê cuối Mini-game
- Khi giáo viên bấm **Kết thúc game / Kết thúc buổi học**:
  - Màn hình TV/Máy chiếu hiện **Bục vinh danh (Podium Top 1 – Top 2 – Top 3)** cùng bảng xếp hạng toàn lớp.
  - **Thống kê tự động**:
    1. **Trả lời đúng nhiều nhất** (số câu đúng & % chính xác).
    2. **Trả lời nhanh nhất** (thời gian phản hồi trung bình thấp nhất theo giây/ms trong số các câu trả lời đúng).
    3. **Chuỗi đúng dài nhất (Best Streak)**.
    4. **Phân tích từng câu hỏi**: tỷ lệ đúng/sai theo từng câu, làm nổi bật **câu hỏi lớp sai nhiều nhất** để giáo viên giảng lại ngay.
  - **Kết nối Sổ điểm (tùy chọn)**: Giáo viên có thể bấm **"Ghi nhận điểm thưởng vào Điểm đề xuất (M3.2)"** cho Top học sinh hoặc theo mức % chính xác.

---

## 2. Thiết kế Cơ sở dữ liệu (Cloud Supabase Migration)

**Tạo migration mới** qua `supabase_mcp:apply_migration` (tên: `smart_lesson_ai_and_live_quizizz`):

### Bảng 1: `public.smart_lesson_decks`
| Cột | Kiểu dữ liệu | Mô tả |
|---|---|---|
| `deck_id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính bộ bài giảng |
| `school_id` | `UUID NOT NULL REFERENCES public.schools(school_id) ON DELETE CASCADE` | Cô lập theo trường (RLS) |
| `class_id` | `UUID NOT NULL REFERENCES public.sis_classes(class_id) ON DELETE CASCADE` | Lớp áp dụng |
| `subject_code` | `VARCHAR(32) NOT NULL` | Mã môn học (`TOAN`, `NGU_VAN`, `TIN_AI`, `TIENG_ANH`, `VAT_LY`, ...) |
| `timetable_slot_id` | `UUID REFERENCES public.sis_timetable_slots(slot_id) ON DELETE SET NULL` | Tiết học gắn trên Thời khóa biểu |
| `author_id` | `UUID NOT NULL REFERENCES public.iam_users(user_id) ON DELETE CASCADE` | Giáo viên biên soạn |
| `title` | `TEXT NOT NULL` | Tên bài giảng |
| `topic_gdpt2018` | `TEXT` | Chủ đề / Chương trình GDPT 2018 |
| `objectives` | `TEXT` | Mục tiêu & yêu cầu cần đạt |
| `ai_generated` | `BOOLEAN NOT NULL DEFAULT false` | Đánh dấu được sinh bằng AI |
| `ai_model_used` | `TEXT` | Tên model AI đã dùng |
| `slides_json` | `JSONB NOT NULL DEFAULT '[]'::jsonb` | Danh sách các slide & câu hỏi mini-game |
| `status` | `VARCHAR(24) NOT NULL DEFAULT 'READY'` | `DRAFT` \| `READY` \| `ARCHIVED` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Thời gian tạo |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Thời gian cập nhật |

### Cấu trúc chuẩn phần tử trong `slides_json`
```ts
export type SmartSlideType = "CONTENT" | "QUIZ_MCQ" | "QUIZ_TRUE_FALSE" | "POLL";

export interface SmartLessonSlide {
  slideId: string;
  orderIndex: number;
  type: SmartSlideType;
  title: string;
  subtitle?: string;
  bulletPoints?: string[];       // Nội dung chính chiếu lên TV/máy chiếu
  exampleBox?: string;           // Ví dụ minh họa / Công thức
  teacherNotes?: string;         // Giáo trình / lời giảng chỉ giáo viên thấy
  imageDataUrl?: string | null;  // Ảnh minh họa đính kèm (tùy chọn)
  // Các trường dành cho Mini-game (QUIZ_MCQ / QUIZ_TRUE_FALSE / POLL):
  questionPrompt?: string;
  options?: string[];            // 2-4 đáp án A, B, C, D
  correctOptionIndex?: number;   // 0..3 (null nếu là POLL)
  explanation?: string;          // Giải thích đáp án sau khi khóa câu
  timeLimitSeconds?: number;     // 15 | 20 | 30 | 45
  basePoints?: number;           // Mặc định 1000
}
```

### Bảng 2: `public.smart_lesson_sessions`
| Cột | Kiểu dữ liệu | Mô tả |
|---|---|---|
| `session_id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính phiên dạy trực tiếp |
| `school_id` | `UUID NOT NULL REFERENCES public.schools(school_id) ON DELETE CASCADE` | Cô lập theo trường |
| `deck_id` | `UUID NOT NULL REFERENCES public.smart_lesson_decks(deck_id) ON DELETE CASCADE` | Bài giảng đang chiếu |
| `class_id` | `UUID NOT NULL REFERENCES public.sis_classes(class_id) ON DELETE CASCADE` | Lớp đang học |
| `timetable_slot_id` | `UUID REFERENCES public.sis_timetable_slots(slot_id) ON DELETE SET NULL` | Tiết học tương ứng |
| `teacher_id` | `UUID NOT NULL REFERENCES public.iam_users(user_id) ON DELETE CASCADE` | Giáo viên đứng lớp |
| `join_code` | `VARCHAR(12) NOT NULL` | Mã phiên ngắn (VD: `THS-482`) |
| `status` | `VARCHAR(20) NOT NULL DEFAULT 'LIVE'` | `LIVE` \| `ENDED` |
| `current_slide_index` | `INTEGER NOT NULL DEFAULT 0` | Chỉ số slide hiện tại |
| `question_state` | `VARCHAR(20) NOT NULL DEFAULT 'IDLE'` | `IDLE` \| `OPEN` \| `REVEALED` |
| `question_opened_at` | `TIMESTAMPTZ` | Thời điểm GV mở câu hỏi (để tính ms tốc độ) |
| `started_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Bắt đầu chiếu |
| `ended_at` | `TIMESTAMPTZ` | Kết thúc buổi học |

### Bảng 3: `public.smart_lesson_responses`
| Cột | Kiểu dữ liệu | Mô tả |
|---|---|---|
| `response_id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Khóa chính lượt trả lời |
| `school_id` | `UUID NOT NULL REFERENCES public.schools(school_id) ON DELETE CASCADE` | Cô lập theo trường |
| `session_id` | `UUID NOT NULL REFERENCES public.smart_lesson_sessions(session_id) ON DELETE CASCADE` | Phiên dạy |
| `slide_id` | `VARCHAR(64) NOT NULL` | ID slide câu hỏi |
| `student_id` | `UUID NOT NULL REFERENCES public.sis_students(student_id) ON DELETE CASCADE` | Học sinh trả lời |
| `selected_option_index` | `INTEGER NOT NULL` | Đáp án chọn (`0..3`) |
| `is_correct` | `BOOLEAN NOT NULL DEFAULT false` | Đúng hay sai |
| `response_time_ms` | `INTEGER NOT NULL DEFAULT 0` | Thời gian trả lời (mili-giây) |
| `streak_count` | `INTEGER NOT NULL DEFAULT 0` | Chuỗi đúng liên tiếp tại câu này |
| `points_earned` | `INTEGER NOT NULL DEFAULT 0` | Tổng điểm nhận được cho câu này |
| `answered_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Thời gian nộp |
| Constraint | `UNIQUE (session_id, slide_id, student_id)` | Mỗi HS trả lời 1 lần mỗi câu |

### Index & Bảo mật RLS bắt buộc
- Tạo index trên tất cả các cột khóa ngoại (`school_id`, `class_id`, `timetable_slot_id`, `author_id`, `deck_id`, `teacher_id`, `session_id`, `student_id`) và index tổng hợp `(school_id, status, started_at DESC)` cho `smart_lesson_sessions`.
- Bật `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` cho cả 3 bảng với policy dùng `(SELECT public.is_system_bypass()) OR school_id = (SELECT public.current_tenant_school_id())`.
- Thực hiện `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated`.

---

## 3. Danh sách File Backend cần Tạo mới & Chỉnh sửa

- [ ] **Chỉnh sửa** `backend/src/layers/layer5-governed-ai-bi/m5_1_2_governed_ai.service.ts`
  - Thêm hàm `generateSmartLessonDeckWithAi(tx, actor, params)`:
    - Kiểm tra quyền giáo viên/BGH (`SCHOOL_ADMIN`, `PRINCIPAL`, `VICE_PRINCIPAL`, `HEAD_OF_DEPT`, `HOMEROOM_TEACHER`, `SUBJECT_TEACHER`).
    - Ẩn danh hóa PII qua `childPrivacyPiiGateway` (M7.2).
    - Tự động gọi provider đang cấu hình (**Google Gemini Flash Free**, **Groq Llama 3.3 Free**, hoặc **OpenRouter Free**) với prompt yêu cầu trả về JSON chuẩn gồm các `CONTENT` slide + `teacherNotes` + các slide `QUIZ_MCQ` / `QUIZ_TRUE_FALSE`.
    - Có **bộ sinh nội dung chuẩn hóa dự phòng (Fallback Builder)** theo đúng môn học, chủ đề và mục tiêu đầu vào để hoạt động tức thì ngay cả khi trường chưa gắn API key AI ngoài.
    - Ghi log `ai_governed_logs` (M5.2).

- [ ] **Tạo mới** `backend/src/layers/layer4-education/m4_5_smart_lesson_live.service.ts`
  - `listWorkspaceDecksAndSessions(tx, actor)`:
    - Giáo viên/BGH: lấy danh sách bộ bài giảng theo phân quyền (GVCN/GVBM theo lớp dạy, BGH/Admin toàn trường), kèm các phiên `LIVE` và lịch sử phiên gần đây.
    - Học sinh: chỉ lấy phiên `LIVE` (hoặc phiên đã kết thúc có tham gia) của **đúng lớp mình (`current_class_id`)**.
  - `createDeck(tx, actor, params)` / `updateDeck(tx, actor, deckId, params)` / `deleteDeck(tx, actor, deckId)`:
    - Lưu/sửa/xóa `smart_lesson_decks`, chuẩn hóa `slides_json`, hỗ trợ gắn `timetable_slot_id`, ghi WORM audit (M7.3).
  - `startLiveSession(tx, actor, deckId, params)`:
    - Tự đóng phiên `LIVE` cũ của cùng lớp (nếu có), sinh mã phòng `join_code`, tạo phiên `LIVE` mới ở `current_slide_index = 0`, `question_state = 'IDLE'`.
  - `controlLiveSession(tx, actor, sessionId, action)`:
    - Hỗ trợ các lệnh: `SET_SLIDE`, `OPEN_QUESTION` (đặt `question_opened_at = now()`), `REVEAL_ANSWER`, `END_SESSION`.
  - `getLiveSessionState(tx, actor, sessionId)`:
    - Trả về trạng thái đồng bộ: thông tin phiên, slide hiện tại (**ẩn `correctOptionIndex` khỏi học sinh khi `question_state !== 'REVEALED'`** để chống gian lận!), tổng số HS trong lớp, số HS đã trả lời câu hiện tại, câu trả lời của riêng học sinh hiện tại, phân bố đáp án `A/B/C/D`, bảng xếp hạng trực tiếp và **báo cáo tổng kết đầy đủ** (Top 3 Podium, người đúng nhiều nhất, người nhanh nhất theo `avgResponseMs`, Best Streak, câu hỏi khó nhất).
  - `submitStudentAnswer(tx, actor, sessionId, params)`:
    - Xác thực `actor.primary_role === 'STUDENT'` và học sinh thuộc đúng `session.class_id`.
    - Kiểm tra `session.status === 'LIVE'` và `question_state === 'OPEN'`.
    - Tính `response_time_ms` từ `now() - session.question_opened_at` ở phía server, tính `is_correct`, `streak_count`, `points_earned`, lưu vào `smart_lesson_responses`.
  - `pushTopScoresToGradebook(tx, actor, sessionId, params)` (tùy chọn):
    - Đẩy điểm thưởng/điểm đánh giá thường xuyên từ phiên mini-game sang hàng chờ **Điểm đề xuất (`gb_proposed_scores` — M3.2)** để giáo viên duyệt vào Sổ điểm.

- [ ] **Chỉnh sửa** `backend/src/routes/api.ts`
  - Đăng ký các route mới (gắn trong nhóm Layer 4 — Giáo dục):
    - `GET /api/v1/lms/smart-lessons`
    - `POST /api/v1/lms/smart-lessons/ai-generate`
    - `POST /api/v1/lms/smart-lessons/decks`
    - `PUT /api/v1/lms/smart-lessons/decks/:deckId`
    - `DELETE /api/v1/lms/smart-lessons/decks/:deckId`
    - `POST /api/v1/lms/smart-lessons/decks/:deckId/start-live`
    - `POST /api/v1/lms/smart-lessons/sessions/:sessionId/control`
    - `GET /api/v1/lms/smart-lessons/sessions/:sessionId/state`
    - `POST /api/v1/lms/smart-lessons/sessions/:sessionId/answer`
    - `POST /api/v1/lms/smart-lessons/sessions/:sessionId/push-scores`
  - Bổ sung slice tùy chọn (hoặc không cache lâu cho `/state` vì cần cập nhật thời gian thực).

---

## 4. Danh sách File Frontend cần Tạo mới & Chỉnh sửa

- [ ] **Tạo mới** `frontend/src/components/SmartLessonStudioPanel.tsx`
  - **Khối 1 — AI Slide & Quiz Generator Card**:
    - Form nhập nhanh: Chọn Lớp, Môn, Tiết học trong TKB, Chủ đề/Tên bài học, Yêu cầu cần đạt, Số slide kiến thức, Số câu mini-game.
    - Nút **"Tạo Slide & Mini-game bằng AI"** → sinh ngay bộ bài giảng hoàn chỉnh và mở ngay trình biên tập.
  - **Khối 2 — Trình biên tập Bài giảng 2 cột (Slide Editor + Quiz Builder)**:
    - Cột trái: Danh sách slide trực quan (gắn badge màu phân biệt `Slide bài giảng`, `Mini-game Trắc nghiệm`, `Đúng/Sai`, `Bình chọn`), nút thêm slide kiến thức, nút thêm câu hỏi Quizizz, nút lên/xuống/xóa.
    - Cột phải: Chỉnh sửa tiêu đề, gạch đầu dòng, ví dụ minh họa, **giáo trình/ghi chú giáo viên**, tải ảnh minh họa; với slide Mini-game: nhập câu hỏi, 4 ô đáp án A/B/C/D, tích chọn đáp án đúng, giải thích, chọn thời gian đếm ngược (15s/20s/30s/45s).
    - Thanh công cụ trên cùng: Dropdown **Gắn vào tiết học TKB**, nút **Lưu bài giảng**, nút nổi bật **"Trình chiếu lên TV / Máy chiếu"**.
  - **Khối 3 — Danh sách Bài giảng đã soạn & Lịch sử các buổi dạy / Thống kê Game**.

- [ ] **Tạo mới** `frontend/src/components/SmartLessonPresenterModal.tsx`
  - Giao diện **Toàn màn hình (Fullscreen TV / Máy chiếu)** chuẩn Enterprise Navy `#16365C` + Primary `#1677D2`:
    - Header gọn: Tên bài giảng, Lớp & Tiết học, Mã tham gia (`join_code`), số HS đang tham gia, nút phóng to Fullscreen trình duyệt (`requestFullscreen`), nút bật/tắt Ghi chú giáo trình (chỉ hiện khi GV muốn xem).
    - Khung chiếu chính:
      - Với **Slide bài giảng**: hiển thị tiêu đề lớn, các ý chính rõ nét, khung ví dụ minh họa & hình ảnh.
      - Với **Slide Mini-game**: đồng hồ đếm ngược lớn, câu hỏi + 4 thẻ đáp án A/B/C/D, thanh tiến độ số học sinh đã trả lời (polling nhẹ mỗi `1.5–2s` trong lúc `LIVE`), biểu đồ phân bố tỷ lệ chọn A/B/C/D khi bấm **Hiện đáp án**.
    - **Màn hình Tổng kết cuối Game (End Summary / Podium)**:
      - Bục vinh danh Top 1–2–3.
      - 3 thẻ nổi bật (`StatCard`): **Đúng nhiều nhất**, **Trả lời nhanh nhất (giây/ms)**, **Chuỗi đúng dài nhất (Streak)**.
      - Bảng xếp hạng đầy đủ học sinh + bảng phân tích câu hỏi lớp sai nhiều nhất + nút đẩy điểm đề xuất.

- [ ] **Tạo mới** `frontend/src/components/SmartLessonStudentLiveView.tsx`
  - Giao diện tối ưu cho **Điện thoại & Tablet**:
    - Tự phát hiện phiên `LIVE` của lớp học sinh đang theo học (polling nhẹ `2s`).
    - Khi giáo viên chiếu **Slide bài giảng**: hiển thị nội dung slide rõ ràng, tự động cuộn/nhảy trang đồng bộ với TV của giáo viên.
    - Khi giáo viên mở **Mini-game**:
      - Đồng hồ đếm ngược rõ ràng ở trên cùng.
      - 4 nút đáp án kích thước lớn (`min-h-[64px]`) phân màu trực quan kiểu Quizizz, chạm 1 lần để gửi ngay.
      - Hiện trạng thái chờ kết quả / phản hồi tức thì (*Chính xác +940 điểm · 1.9s · Streak x2*) + đáp án đúng & giải thích khi GV mở đáp án.
    - Khi kết thúc: hiển thị **Huy hiệu & Thứ hạng cá nhân**, số câu đúng, tốc độ trả lời trung bình và Top 3 của lớp.

- [ ] **Chỉnh sửa** `frontend/src/components/EducationAndAiView.tsx`
  - Thêm tab **"Bài giảng tương tác & Mini-game"** (`SMART_LESSON`) vào `EducationSmartClassroomPanel` (hiện badge đỏ `LIVE` nếu đang có tiết học trực tiếp).
  - Với Giáo viên / BGH: hiển thị `SmartLessonStudioPanel` + nút mở `SmartLessonPresenterModal`.
  - Với Học sinh: hiển thị `SmartLessonStudentLiveView` + danh sách bài giảng đã học của lớp để xem lại.

- [ ] **Chỉnh sửa** `frontend/src/components/ClassTimetableView.tsx`
  - Nhận thêm dữ liệu `smartLessons` (hoặc callback mở bài giảng theo `slot_id`).
  - Trên từng thẻ tiết học trong lưới Thời khóa biểu:
    - Nếu tiết đã gắn bài giảng: hiện nhãn nhỏ *"Có bài giảng AI/Slide"* + nút **"Chiếu ngay"** (GV) hoặc **"Vào học LIVE"** (HS nếu đang phát).
    - Nếu tiết chưa có bài giảng (GV): hiện nút nhỏ **"+ Soạn bài AI"** nhảy thẳng sang form soạn AI đã điền sẵn Lớp, Môn và Tiết học đó.

- [ ] **Chỉnh sửa** `frontend/src/components/SimsHomeDashboard.tsx`
  - Với Học sinh: hiển thị banner nổi bật ngay đầu trang Tổng quan khi lớp đang có tiết học `LIVE` để học sinh trên điện thoại/tablet bấm vào lớp tương tác chỉ trong 1 chạm.

---

## 5. Checklist Kiểm thử & Nghiệm thu (Definition of Done)

- [ ] **Migration & Security Advisors**: Chạy `get_advisors` (`security` + `performance`) trên Cloud Supabase đạt `0` cảnh báo `WARN` mới trên 3 bảng `smart_lesson_*`.
- [ ] **AI Soạn bài giảng**: Giáo viên nhập tên bài + mục tiêu + chọn tiết học → AI sinh trọn bộ Slide + Giáo trình + Câu hỏi Quizizz; chỉnh sửa và lưu thành công vào Cloud Supabase.
- [ ] **Gắn vào Tiết học**: Tiết học trên Thời khóa biểu hiển thị đúng bài giảng đã gắn và mở trình chiếu được ngay.
- [ ] **Luồng Giáo viên (TV/Máy chiếu) ↔ Học sinh (Điện thoại/Tablet)**:
  - GV bấm **Trình chiếu** → HS đăng nhập thấy ngay phiên `LIVE` của lớp mình (học sinh lớp khác bị chặn ABAC).
  - GV chuyển slide → màn hình HS tự cập nhật đúng slide đó.
  - GV mở câu hỏi Mini-game → HS không thấy trước đáp án đúng trong API payload; HS bấm trả lời → điểm + tốc độ (ms) + streak tính chuẩn trên backend.
  - GV khóa câu & kết thúc → hiển thị đầy đủ **Podium Top 3**, **Người trả lời nhanh nhất**, **Người trả lời đúng nhiều nhất**, và **Phân tích câu hỏi sai nhiều nhất**.
- [ ] **Build & UI**: `npm.cmd run build` (cả `backend` và `frontend`) trả `exit code 0`; `0` viền dày `border-2`; giao diện sạch chuẩn Enterprise SaaS trên Desktop, Tablet và Mobile.
