# ĐẶC TẢ CHI TIẾT TỪNG MODULE HỆ THỐNG (BẢN ĐẦY ĐỦ v4.0)
**Hệ thống Trường học số & Lớp học thông minh — Kiến trúc 7 Lớp + Hạ tầng Vật lý**

> **Mục đích tài liệu:** Mở rộng từ *Bản Chuẩn Kiến trúc Kỹ thuật & Đặc tả Chức năng Tinh gọn (v3.0)* thành bộ đặc tả chi tiết từng module cho **Ban Giám hiệu, Product/BA, Backend, Frontend/Mobile, AI/Data, DevOps & QA**. Toàn bộ **31 module** thuộc 7 Lớp kiến trúc và Nền hạ tầng vật lý đều được định nghĩa rõ: *Ranh giới trách nhiệm, Tính năng con, Luồng nghiệp vụ & Quy tắc pháp lý, Dữ liệu gốc (SSoT) & Thực thể chính, Hợp đồng API/Events, Phân quyền RBAC/ABAC, Xử lý ngoại lệ và Tiêu chí nghiệm thu (SLA/KPI)*.

---

## MỤC LỤC & BẢN ĐỒ MÃ HÓA 31 MODULE

| Lớp kiến trúc | Mã Module | Tên Module | Chủ sở hữu Ghi (SSoT) | Mốc triển khai |
| :--- | :--- | :--- | :--- | :--- |
| **Lớp 1: Cổng Trải nghiệm Đa vai trò (UX)** | `M1.1` | Cổng Ban Giám hiệu (Executive Portal) | Không giữ SSoT (BFF tổng hợp) | GĐ 2 & GĐ 4 |
| | `M1.2` | Cổng Giáo viên (Teacher Workspace) | Không giữ SSoT (BFF tác nghiệp) | GĐ 1 – GĐ 4 |
| | `M1.3` | Cổng Học sinh (Student Learning Portal) | Không giữ SSoT (BFF học tập) | GĐ 3 – GĐ 4 |
| | `M1.4` | Cổng Phụ huynh & Dịch vụ công (Parent & Public Portal) | Đơn từ trực tuyến & Đồng thuận PH | GĐ 2 |
| | `M1.5` | Cổng Quản trị Hệ thống (School & Tenant Admin) | Cấu hình giao diện & tham số trường | GĐ 1 |
| **Lớp 2: Định danh, Xác minh, API & Phân quyền** | `M2.1` | Identity Provider (IdP — SSO, MFA & Phiên) | Tài khoản, thông tin xác thực, phiên | GĐ 1 |
| | `M2.2` | VNeID Verification Adapter (Xác minh công dân số) | Liên kết định danh đã xác minh (`verified_link`) | GĐ 2 |
| | `M2.3` | API Gateway & Traffic Guard (Internal/External) | Chính sách định tuyến & Rate Limit | GĐ 1 |
| | `M2.4` | Authorization Engine (RBAC + ABAC Policy) | Tập quy tắc quyền (`Role`, `Policy`, `Scope`) | GĐ 1 |
| **Lớp 3: Nghiệp vụ Quản trị Lõi & Hồ sơ Pháp lý** | `M3.1` | Quản trị Hồ sơ Gốc & Học vụ (Core SIS & HR) | **SSoT Hồ sơ HS, GV, Lớp, Năm học, TKB** | GĐ 1 |
| | `M3.2` | Sổ điểm Điện tử (Electronic Gradebook) | **SSoT Điểm số, Nhận xét & Khóa kỳ** | GĐ 2 |
| | `M3.3` | Học bạ Số Pháp lý & Chuỗi Ký số 4 Chủ thể | **SSoT Học bạ chính thức, Bản ký XML/PDF-A** | GĐ 2 |
| | `M3.4` | Tài chính, Cơ sở vật chất – Thiết bị & Y tế | **SSoT Khoản thu, Tài sản thiết bị, Y tế** | GĐ 2 & GĐ 3 |
| **Lớp 4: Dịch vụ Dạy-học Số & Lớp Thông minh** | `M4.1` | Quản lý Học tập Kết hợp (LMS — Blended/Hybrid) | Tiến trình bài học, bài nộp, tương tác lớp | GĐ 3 |
| | `M4.2` | Kho Học liệu Số & Thẩm định 2 Cấp (LCMS & CDN) | **SSoT Học liệu số, Video Studio, STEM/VR** | GĐ 3 |
| | `M4.3` | Khảo thí & Kiểm tra Đánh giá Trực tuyến | Ngân hàng câu hỏi, ma trận đề, bài làm thi | GĐ 3 |
| | `M4.4` | Điều khiển & Tương tác Lớp Thông minh (Edge/LAN) | Phiên tiết học thông minh, điểm danh tức thời | GĐ 3 |
| **Lớp 5: AI Có Kiểm soát & Phân tích Điều hành** | `M5.1` | Giáo dục AI & Sandbox Thực hành (QĐ 3439) | Phiên thực hành AI Sandbox & sản phẩm mẫu | GĐ 4 |
| | `M5.2` | Trợ lý Số GV & HS Có Kiểm soát (AI Copilot) | Lịch sử hội thoại ẩn danh & bản nháp gợi ý | GĐ 4 |
| | `M5.3` | Phân tích Học tập & Cảnh báo Sớm (GV chốt) | Tín hiệu cảnh báo sớm & kết luận của GV | GĐ 4 |
| | `M5.4` | BI Điều hành "6 rõ" & Bộ Chỉ số CĐS (QĐ 4725) | Chỉ số tổng hợp OLAP & phiếu điểm QĐ 4725 | GĐ 4 |
| **Lớp 6: Nền tảng Dữ liệu & Đồng bộ Liên thông** | `M6.1` | Quản trị Danh mục Chuẩn Dùng chung (Master Data) | **SSoT Mã danh mục chuẩn & Quy tắc ánh xạ** | GĐ 0 – GĐ 1 |
| | `M6.2` | CSDL Đa Trường Cô lập & Data Warehouse | Phân vùng vật lý/logic (`school_id` RLS) | GĐ 1 & GĐ 4 |
| | `M6.3` | Event Bus, Transactional Outbox & DLQ Engine | Luồng sự kiện nội bộ & hàng đợi lỗi DLQ | GĐ 1 – GĐ 2 |
| | `M6.4` | Khối 4 Dịch vụ Liên thông Ngoài & Đối soát | Nhật ký đồng bộ & biên bản đối soát ngoài | GĐ 2 – GĐ 3 |
| **Lớp 7 & Hạ tầng: Bảo mật, Pháp lý & Vật lý** | `M7.1` | Quản lý Khóa, Chứng thư & Mã hóa (KMS/TLS) | Khóa mã hóa, chứng thư hệ thống | GĐ 1 |
| | `M7.2` | Bảo vệ Dữ liệu Trẻ em & Cổng Ẩn danh AI | Sổ đồng thuận (Consent) & ánh xạ ẩn danh PII | GĐ 1 & GĐ 4 |
| | `M7.3` | Nhật ký Kiểm toán Bất biến (WORM Audit Log) | **SSoT Nhật ký kiểm toán pháp lý bất biến** | GĐ 1 |
| | `M7.4` | Cổng Kiểm dịch Tệp, Antivirus & Signed URL | Trạng thái quét an toàn tệp & khóa tải ngắn hạn | GĐ 3 |
| | `M7.5` | Sao lưu, Phục hồi Thảm họa & Giám sát (DR/Ops) | Bản sao lưu định kỳ, metrics, cảnh báo vận hành | GĐ 1 – GĐ 4 |
| | `M7.6` | Hạ tầng Mạng VLAN, Thiết bị Lớp học & Phòng Lab | Cấu hình mạng phân vùng, Edge node, thiết bị IoT | GĐ 1 – GĐ 4 |

---

## PHẦN 1. LỚP 1 — CỔNG TRẢI NGHIỆM ĐA VAI TRÒ (USER EXPERIENCE — MULTI-TENANT)

> **Nguyên tắc kiến trúc Lớp 1:** Toàn bộ 5 cổng người dùng hoạt động theo mô hình **Role-based Workspace + Backend-for-Frontend (BFF)**, dùng chung Design System đáp ứng đa thiết bị (Web Desktop, Tablet lớp học, Mobile PWA/App). Lớp 1 **tuyệt đối không lưu trữ bản sao dữ liệu nghiệp vụ riêng** và không buộc người dùng nhập lại thông tin đã có ở Lớp 3 (SIS).

```mermaid
flowchart LR
    SSO["M2.1 IdP SSO / MFA"] --> P1["M1.1 Cổng Ban Giám hiệu"]
    SSO --> P2["M1.2 Cổng Giáo viên"]
    SSO --> P3["M1.3 Cổng Học sinh"]
    SSO --> P4["M1.4 Cổng Phụ huynh & DVC"]
    SSO --> P5["M1.5 Cổng Quản trị (Admin)"]
    P1 & P2 & P3 & P4 & P5 --> GW["M2.3 Internal BFF / API Gateway"]
```

---

### Module `M1.1` — Cổng Ban Giám hiệu (Executive Portal)
- **Đối tượng sử dụng:** Hiệu trưởng, Phó Hiệu trưởng (phụ trách chuyên môn / cơ sở vật chất / bán trú), Tổ trưởng Văn phòng được ủy quyền xem báo cáo.
- **Ranh giới trách nhiệm:** Cung cấp bảng điều khiển ra quyết định tức thời, phê duyệt cấp trường và ký số pháp lý cấp lãnh đạo/tổ chức; *không dùng để sửa trực tiếp từng con điểm lẻ hay chỉnh sửa hồ sơ gốc thay giáo viên/học vụ*.

#### 1. Tính năng con chi tiết (Sub-features)
- **F1.1.1 — Bảng điều hành "6 rõ" thời gian thực:** Hiển thị giao việc và đôn đốc toàn trường theo đúng 6 thuộc tính bắt buộc (*Rõ người, Rõ việc, Rõ thời gian, Rõ trách nhiệm, Rõ sản phẩm, Rõ thẩm quyền* — CV 6020); lọc nhanh các đầu việc trễ hạn theo tổ chuyên môn.
- **F1.1.2 — Trung tâm Phê duyệt Tập trung (Unified Approval Inbox):** Duyệt 1 chạm hoặc duyệt theo lô cho: (a) Học liệu số đã qua Tổ chuyên môn thẩm định (`M4.2`), (b) Yêu cầu mở khóa Sổ điểm quá hạn có lý do xác đáng (`M3.2`), (c) Hồ sơ thu hồi/đính chính học bạ (`M3.3`), (d) Kế hoạch mua sắm/bảo trì thiết bị lớn (`M3.4`).
- **F1.1.3 — Bàn Ký số Học bạ Pháp lý & Đóng dấu Trường:** Ký số cá nhân lãnh đạo (Hiệu trưởng/PHT theo phân công) và ủy quyền Văn thư đóng dấu số tổ chức theo lô từng lớp/khối; hiển thị rõ tiến độ chuỗi ký 4 bước (lớp nào còn thiếu chữ ký GVBM hoặc GVCN).
- **F1.1.4 — Giám sát Bộ chỉ số Chuyển đổi số (QĐ 4725):** Tự động chấm điểm thử nghiệm hai nhóm chỉ số *Chuyển đổi số trong dạy-học* và *Chuyển đổi số trong quản trị*, chỉ rõ tiêu chí nào đang thiếu minh chứng số.
- **F1.1.5 — Bản đồ Sức khỏe Trường học (Campus Live Map):** Theo dõi tỷ lệ chuyên cần trong ngày, cảnh báo học sinh nghỉ dài ngày đã được GV xác nhận, trạng thái hoạt động của thiết bị Lớp học thông minh/Studio và tình hình đồng bộ CSDL ngành.

#### 2. Luồng xử lý & Quy tắc Nghiệp vụ / Pháp lý
1. Đăng nhập SSO bắt buộc kèm **MFA (OTP/Fido2/VNeID mức 2)** trước khi vào khu vực Ký số hoặc Phê duyệt mở khóa điểm.
2. Khi ký số học bạ theo lô: hệ thống kiểm tra điều kiện tiên quyết *100% học bạ trong lô đã có chữ ký hợp lệ của tất cả GVBM và GVCN*; hiển thị biên bản tóm tắt số lượng học sinh, điểm trung bình, xếp loại trước khi kích hoạt PIN/xác thực CA từ xa.
3. Mọi quyết định từ chối phê duyệt (học liệu, mở khóa sổ điểm) bắt buộc nhập lý do phản hồi để lưu vết và trả về đúng người trình.

#### 3. Dữ liệu SSoT, API & Sự kiện
- **Quyền dữ liệu:** Đọc tổng hợp từ `M5.4` (BI), `M3.2` (Gradebook), `M3.3` (Học bạ số), `M4.2` (LCMS), `M6.4` (Trạng thái đồng bộ). Không giữ bảng SSoT riêng.
- **API tiêu biểu:** `GET /api/v1/bff/executive/overview`, `GET /api/v1/bff/executive/approvals?status=PENDING`, `POST /api/v1/transcripts/batch-sign/principal`, `POST /api/v1/lcms/materials/{id}/approve`.
- **Sự kiện kích hoạt:** Phát lệnh gọi sang `M3.3` (`PrincipalSignedEvent`, `SchoolSealAppliedEvent`) và `M4.2` (`MaterialPublishedEvent`).

#### 4. Phân quyền, Ngoại lệ & Nghiệm thu
- **RBAC/ABAC:** Chỉ tài khoản có `role=PRINCIPAL | VICE_PRINCIPAL` thuộc đúng `school_id` và có chứng thư số đăng ký hợp lệ tại `M3.3` mới thấy nút Ký lãnh đạo; PHT chỉ ký các khối/hệ được Hiệu trưởng phân quyền ủy nhiệm điện tử.
- **Xử lý ngoại lệ:** Nếu dịch vụ CA từ xa timeout khi ký lô 400 học bạ, giao diện hiển thị tiến trình bất đồng bộ theo lô nhỏ (chunk 20 bản), cho phép *Ký tiếp các bản chưa ký* mà không phải ký lại từ đầu.
- **Tiêu chí nghiệm thu:** Tải trang tổng quan ≤ 1.5 giây (nhờ materialized views ở `M5.4`); 100% thao tác phê duyệt/ký số ghi nhận vào `M7.3` (WORM Audit).

---

### Module `M1.2` — Cổng Giáo viên (Teacher Workspace)
- **Đối tượng sử dụng:** Giáo viên bộ môn (GVBM), Giáo viên chủ nhiệm (GVCN), Tổ trưởng/Tổ phó chuyên môn (TTCM), Nhân viên thiết bị/thư viện/Studio.
- **Ranh giới trách nhiệm:** Một không gian làm việc duy nhất cho toàn bộ hoạt động trước – trong – sau giờ lên lớp; kế thừa 100% danh sách lớp, học sinh và phân công giảng dạy từ `M3.1` (SIS).

#### 1. Tính năng con chi tiết (Sub-features)
- **F1.2.1 — Lịch dạy hôm nay & Sổ đầu bài / Báo giảng điện tử:** Hiển thị thời khóa biểu cá nhân theo tuần, cho phép mở nhanh tiết học thông minh (`M4.4`) hoặc lớp ảo (`M4.1`) chỉ bằng 1 nút bấm, ký nhận tiết dạy và ghi nhận tình hình lớp học.
- **F1.2.2 — Không gian Soạn giảng & Thẩm định Học liệu:** Tải lên bài giảng/video/học liệu STEM, gọi Trợ lý AI (`M5.2`) gợi ý hoạt động khởi động hoặc câu hỏi phân hóa, gửi trình TTCM thẩm định; giao diện riêng cho TTCM chấm phiếu thẩm định cấp 1.
- **F1.2.3 — Lưới Nhập điểm Thông minh & Ký số Cá nhân:** Giao diện nhập điểm dạng bảng tính tốc độ cao (hỗ trợ phím tắt bàn phím, dán từ clipboard có kiểm tra hợp lệ, nhập điểm bằng giọng nói có xác nhận lại), duyệt điểm đề xuất đẩy sang từ Khảo thí (`M4.3`), thực hiện ký số GVBM / GVCN trên học bạ số.
- **F1.2.4 — Bàn Chủ nhiệm & Xử lý Cảnh báo Sớm (GVCN Hub):** Duyệt đơn xin nghỉ phép từ phụ huynh (`M1.4`), trao đổi hai chiều với phụ huynh theo ngữ cảnh từng học sinh, xem danh sách cảnh báo sớm từ AI (`M5.3`) kèm căn cứ giải thích để *Xác nhận / Điều chỉnh / Bác bỏ* và ghi nhật ký hỗ trợ sư phạm.

#### 2. Luồng xử lý & Quy tắc Nghiệp vụ / Pháp lý
1. Khi GV mở tiết học trên lớp, danh sách học sinh, sơ đồ chỗ ngồi và bài giảng đã duyệt của đúng tiết đó tự động nạp sẵn (nguyên tắc *Zero Re-entry*).
2. Điểm thi từ `M4.3` hiển thị ở cột *"Điểm đề xuất chờ duyệt"*; chỉ khi GVBM bấm *"Chấp nhận vào Sổ điểm"* thì điểm mới chính thức ghi vào `M3.2`.
3. Với cảnh báo sớm từ AI: giao diện bắt buộc yêu cầu GV chọn trạng thái xử lý (*Đã trao đổi học sinh / Đã liên hệ phụ huynh / Cảnh báo nhiễu – đóng*) trước khi gửi thông báo ra ngoài cho phụ huynh.

#### 3. Dữ liệu SSoT, API & Sự kiện
- **Quyền dữ liệu:** Thao tác ghi có kiểm soát vào `M3.2` (điểm môn mình dạy), `M4.1` (bài tập/nhận xét LMS), `M4.2` (học liệu nháp), `M4.4` (điểm danh tiết học), `M5.3` (kết luận cảnh báo).
- **API tiêu biểu:** `GET /api/v1/bff/teacher/today-schedule`, `PUT /api/v1/gradebook/classes/{classId}/scores`, `POST /api/v1/early-warning/alerts/{alertId}/review`.

#### 4. Phân quyền, Ngoại lệ & Nghiệm thu
- **RBAC/ABAC:** Ràng buộc cứng theo bảng phân công chuyên môn `(teacher_id, school_id, year_id, class_id, subject_id)`; GVBM tuyệt đối không sửa được điểm môn khác hoặc lớp không phân công; GVCN xem được tổng hợp tất cả môn của lớp chủ nhiệm nhưng không sửa điểm bộ môn của GV khác.
- **Xử lý ngoại lệ:** Tự động lưu nháp cục bộ (`IndexedDB`) khi đang nhập điểm hoặc nhận xét mà rớt mạng Wi-Fi; tự động đối chiếu phiên bản (`ETag / Optimistic Locking`) khi có mạng lại.
- **Tiêu chí nghiệm thu:** Hoàn thành điểm danh + mở học liệu đầu giờ trong ≤ 3 thao tác chạm (≤ 15 giây); lưới nhập điểm 45 học sinh phản hồi tức thì (< 100ms khi di chuyển ô).

---

### Module `M1.3` — Cổng Học sinh (Student Learning Portal)
- **Đối tượng sử dụng:** Học sinh Tiểu học (giao diện trực quan tối giản, chữ lớn, có chế độ đồng hành cùng phụ huynh), THCS và THPT.
- **Ranh giới trách nhiệm:** Không gian học tập số, làm bài kiểm tra, thực hành AI an toàn và theo dõi sự tiến bộ của bản thân; *hoàn toàn tách biệt với các chức năng tài chính/thanh toán và không hiển thị bảng xếp hạng công khai gây áp lực tâm lý*.

#### 1. Tính năng con chi tiết (Sub-features)
- **F1.3.1 — Góc Học tập theo Thời khóa biểu & Nhiệm vụ tuần:** Hiển thị bài giảng cần xem trước ở nhà (Flipped Classroom), bài tập sắp đến hạn, tài liệu ôn tập cá nhân hóa và lịch kiểm tra.
- **F1.3.2 — Phòng Thi & Kiểm tra Trực tuyến Chống gian lận:** Giao diện làm bài tập trung toàn màn hình, đồng hồ đếm ngược đồng bộ máy chủ, đánh dấu câu hỏi xem lại, tự lưu đáp án liên tục.
- **F1.3.3 — Không gian Thực hành AI Sandbox & Trợ lý Gợi mở:** Truy cập bài thực hành AI theo đúng khối lớp (`M5.1`) và khung chat Trợ lý học tập (`M5.2`) chỉ đưa gợi ý từng bước kèm trích dẫn trang/mục trong học liệu chuẩn của trường.
- **F1.3.4 — Hồ sơ Học tập & Huy hiệu Tiến bộ Cá nhân:** Biểu đồ tiến bộ của chính học sinh qua các kỳ (so với bản thân, không so sánh điểm danh tính bạn cùng lớp), kho sản phẩm dự án STEM/bài viết tiêu biểu.

#### 2. Luồng xử lý & Quy tắc Nghiệp vụ / Pháp lý
1. Học sinh đăng nhập bằng tài khoản trường cấp (SSO `M2.1`); đối với Tiểu học lớp 1–3 hỗ trợ thẻ đăng nhập QR lớp học hoặc đăng nhập qua thiết bị phụ huynh ủy quyền (**không bắt buộc học sinh phải có VNeID cá nhân**).
2. Khi học sinh đang trong thời gian mở phòng thi chính thức tại `M4.3`, hệ thống tự động **tạm khóa quyền truy cập Trợ lý AI (`M5.2`) và AI Sandbox (`M5.1`)** của tài khoản đó để chống gian lận.

#### 3. Dữ liệu SSoT, API & Sự kiện
- **API tiêu biểu:** `GET /api/v1/bff/student/my-tasks`, `POST /api/v1/lms/assignments/{id}/submissions`, `POST /api/v1/ai-tutor/ask`, `POST /api/v1/assessment/attempts/{id}/autosave`.
- **Sự kiện phát sinh:** `AssignmentSubmittedEvent`, `ExamAnswerSavedEvent`, `LearningActivityTrackedEvent`.

#### 4. Phân quyền, Ngoại lệ & Nghiệm thu
- **RBAC/ABAC:** Học sinh chỉ truy cập học liệu, bài tập, đề thi của đúng `(school_id, class_id, student_id)` và nội dung phù hợp độ tuổi (`grade_level`).
- **Xử lý ngoại lệ:** Đứt mạng giữa giờ thi trực tuyến vẫn cho làm tiếp các câu đã tải và lưu hàng đợi mã hóa cục bộ, tự đồng bộ ngay khi kết nối lại trong khung giờ cho phép.
- **Tiêu chí nghiệm thu:** Đạt chuẩn khả năng tiếp cận cơ bản (tương phản màu ≥ 4.5:1), giao diện tách riêng theme Tiểu học (khối 1–5) và Trung học (khối 6–12).

---

### Module `M1.4` — Cổng Phụ huynh & Dịch vụ công (Parent & Public Service Portal)
- **Đối tượng sử dụng:** Cha, mẹ hoặc người giám hộ hợp pháp của học sinh; người dân nộp hồ sơ tuyển sinh/chuyển trường trực tuyến.
- **Ranh giới trách nhiệm:** Kênh giao tiếp chính thống nhà trường – gia đình, thực hiện thủ tục hành chính học đường không giấy tờ và thanh toán không tiền mặt.

#### 1. Tính năng con chi tiết (Sub-features)
- **F1.4.1 — Dịch vụ công Tuyển sinh, Nhập học & Chuyển trường trực tuyến:** Nộp hồ sơ trực tuyến, đối chiếu thông tin cư trú/định danh qua `M2.2` (VNeID), theo dõi trạng thái xử lý hồ sơ minh bạch và nhận giấy báo trúng tuyển điện tử.
- **F1.4.2 — Quản lý Đa con (Multi-child Switcher) & Xin nghỉ phép Điện tử:** Phụ huynh có nhiều con học cùng trường hoặc khác trường trên cùng nền tảng chuyển đổi hồ sơ chỉ bằng 1 chạm; gửi đơn xin nghỉ phép có lý do/minh chứng y tế thẳng tới GVCN và tổ điểm danh.
- **F1.4.3 — Tra cứu Chuyên cần, Kết quả Học tập & Học bạ Số đã ký:** Nhận thông báo đẩy (Push/Zalo OA/SMS khẩn) khi con vắng mặt không phép; xem nhận xét thường xuyên, điểm số đã công bố và tải bản sao Học bạ số có chữ ký số hợp lệ để kiểm chứng.
- **F1.4.4 — Thanh toán Học phí Không tiền mặt & Hóa đơn Điện tử:** Hiển thị chi tiết từng khoản thu theo quy định, quét mã VietQR động tự điền đúng nội dung gạch nợ tức thời, tải biên lai/hóa đơn điện tử (`M3.4` + `M6.4d`).
- **F1.4.5 — Trung tâm Quyền riêng tư & Đồng thuận Dữ liệu Trẻ em:** Xem rõ nhà trường đang thu thập dữ liệu gì của con, phục vụ mục đích gì, thời hạn lưu bao lâu và quản lý quyền đồng thuận (Consent) đối với các tiện ích mở rộng theo **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15**.

#### 2. Luồng xử lý & Quy tắc Nghiệp vụ / Pháp lý
1. Liên kết tài khoản Phụ huynh – Học sinh phải được xác thực từ hồ sơ gốc SIS (`M3.1`) thông qua mã liên kết bảo mật một lần hoặc đối chiếu người giám hộ hợp pháp.
2. Phụ huynh chỉ nhìn thấy điểm và nhận xét của **đúng con mình**, tuyệt đối không xem được bảng điểm cả lớp hay thông tin cá nhân học sinh khác.

#### 3. Dữ liệu SSoT, API & Sự kiện
- **SSoT nắm giữ:** Hồ sơ đơn từ trực tuyến của phụ huynh (`parent_requests`); trạng thái đồng thuận được ghi chính thức sang `M7.2` (`ConsentLedger`).
- **API tiêu biểu:** `POST /api/v1/public/admissions/applications`, `POST /api/v1/parent/leave-requests`, `GET /api/v1/parent/children/{studentId}/transcript`, `POST /api/v1/parent/invoices/{id}/vietqr`.

#### 4. Phân quyền, Ngoại lệ & Nghiệm thu
- **RBAC/ABAC:** Chính sách ABAC kiểm tra quan hệ `guardian_student_links(guardian_user_id, student_id, status='ACTIVE')` trên mọi request.
- **Xử lý ngoại lệ:** Nếu phụ huynh chuyển khoản sai số tiền hoặc ngân hàng báo Có chậm, giao diện hiển thị trạng thái *"Đang chờ đối soát tự động"* và gửi thông báo ngay khi job đối soát `M6.4d` khớp lệnh.
- **Tiêu chí nghiệm thu:** Gửi đơn nghỉ phép đến màn hình GVCN ≤ 3 giây; thao tác quét VietQR gạch nợ thành công ≤ 10 giây.

---

### Module `M1.5` — Cổng Quản trị Hệ thống (School & Tenant Admin Console)
- **Đối tượng sử dụng:** Quản trị viên CNTT cấp trường (School IT Admin) và Quản trị viên vận hành nền tảng cấp Sở/Đơn vị chủ quản (Platform Super Admin — phân tách quyền nghiêm ngặt).
- **Ranh giới trách nhiệm:** Cấu hình kỹ thuật, phân quyền, quản lý chứng thư số, theo dõi sức khỏe đồng bộ và tra cứu nhật ký kiểm toán; *Admin kỹ thuật không có quyền sửa điểm hay ký học bạ thay giáo viên/Hiệu trưởng*.

#### 1. Tính năng con chi tiết (Sub-features)
- **F1.5.1 — Thiết lập Trường học, Năm học & Cơ cấu Tổ chức:** Cấu hình thông tin pháp lý nhà trường, logo, năm học/học kỳ, khung tiết học trong ngày, quy tắc đánh giá theo cấp học.
- **F1.5.2 — Quản trị Tài khoản, Phân quyền RBAC/ABAC & Ủy quyền có thời hạn:** Cấp/khóa tài khoản hàng loạt từ SIS, gán vai trò kiêm nhiệm, thiết lập ủy quyền tạm thời (ví dụ Hiệu trưởng ủy quyền PHT ký duyệt trong khoảng từ ngày A đến ngày B).
- **F1.5.3 — Quản lý Chứng thư số CA & Thiết bị Lớp thông minh:** Đăng ký/kiểm tra hạn chứng thư số của GV và con dấu số nhà trường; quản lý danh sách Edge Appliance/bảng tương tác theo phòng học.
- **F1.5.4 — Bàn Giám sát Hàng đợi DLQ, Đối soát & Tra cứu WORM Audit:** Xem danh sách bản ghi đồng bộ lỗi sang CSDL ngành (`M6.3`/`M6.4`), sửa lỗi ánh xạ danh mục và bấm *Đồng bộ lại*; tra cứu và trích xuất biên bản WORM Audit Log phục vụ thanh tra/kiểm tra.

#### 2. Phân quyền, Ngoại lệ & Nghiệm thu
- **Nguyên tắc Tách biệt Nhiệm vụ (Separation of Duties — SoD):** Tài khoản `SCHOOL_ADMIN` có quyền gán vai trò nhưng mọi thao tác nâng quyền (`Privilege Escalation`) đều yêu cầu MFA và phát cảnh báo tức thời về BGH + ghi cứng vào `M7.3` (WORM Audit). `SCHOOL_ADMIN` bị chặn quyền gọi API ghi điểm (`M3.2`) và API ký số (`M3.3`).
- **Tiêu chí nghiệm thu:** Thu hồi quyền của 1 tài khoản có hiệu lực trên toàn bộ 7 lớp trong ≤ 5 giây.

---

## PHẦN 2. LỚP 2 — ĐỊNH DANH, XÁC MINH, CỔNG API & PHÂN QUYỀN (IDENTITY & API)

> **Nguyên tắc kiến trúc Lớp 2:** Tách bạch hoàn toàn **4 trách nhiệm độc lập**: (1) Đăng nhập nội bộ SSO (`M2.1`), (2) Xác minh công dân số VNeID khi nghiệp vụ yêu cầu (`M2.2`), (3) Kiểm soát lưu lượng & định tuyến API (`M2.3`), và (4) Quyết định phân quyền chi tiết RBAC + ABAC (`M2.4`). Không dồn chung tất cả vào một cổng duy nhất gây nghẽn hoặc khóa cứng học sinh chưa có định danh mức 2.

```mermaid
sequenceDiagram
    participant U as Người dùng (5 Cổng Lớp 1)
    participant GW as M2.3 API Gateway
    participant IDP as M2.1 Identity Provider (SSO/MFA)
    participant VNE as M2.2 VNeID Adapter
    participant AUTHZ as M2.4 RBAC/ABAC Engine
    participant SVC as Microservice (Lớp 3-6)

    U->>IDP: 1. Đăng nhập OIDC + PKCE (+ MFA nếu Admin/BGH/Ký số)
    opt Khi cần xác minh công dân số (Tuyển sinh / Ký pháp lý / Liên kết PH)
        IDP->>VNE: 1b. Yêu cầu xác minh VNeID & lưu trạng thái verified
    end
    IDP-->>U: 2. Cấp Access Token (ngắn hạn, chứa school_id, roles) + Refresh Token
    U->>GW: 3. Gọi API kèm Bearer JWT + X-School-Id
    GW->>GW: 4. Kiểm tra chữ ký JWT, Rate Limit, Schema & khớp school_id
    GW->>SVC: 5. Chuyển tiếp request kèm Context Header đã xác thực
    SVC->>AUTHZ: 6. Kiểm tra quyền chi tiết ABAC (lớp, môn, con cái, khóa kỳ)
    AUTHZ-->>SVC: 7. ALLOW / DENY (+ lý do)
```

---

### Module `M2.1` — Identity Provider (IdP — SSO, MFA & Quản lý Phiên)
- **Vai trò kiến trúc:** **Chủ sở hữu Ghi duy nhất (SSoT)** cho tài khoản đăng nhập, thông tin xác thực (credentials/passkeys/MFA) và phiên đăng nhập toàn hệ thống.

#### 1. Tính năng con chi tiết
- **F2.1.1 — Đăng nhập Một lần Chuẩn Mở (OIDC / OAuth 2.0 + PKCE):** Đăng nhập một lần để truy cập xuyên suốt SIS, LMS, Khảo thí, Lớp thông minh và BI mà không phải đăng nhập lại.
- **F2.1.2 — Xác thực Đa yếu tố Thích ứng (Adaptive MFA):** Bắt buộc MFA (TOTP App, WebAuthn/Passkey, SmartCA/SMS dự phòng) cho toàn bộ tài khoản `SUPER_ADMIN`, `SCHOOL_ADMIN`, `PRINCIPAL`, `VICE_PRINCIPAL` và mọi giao dịch kích hoạt ký số học bạ / xuất dữ liệu cá nhân hàng loạt.
- **F2.1.3 — Quản lý Phiên & Thu hồi Tức thời (Session & Token Revocation):** Access Token ngắn hạn (5–15 phút) kết hợp Refresh Token Rotation chống đánh cắp phiên; danh sách thu hồi tức thời trên Redis (`revoked_jti` / `user_security_stamp`) khi khóa tài khoản hoặc phát hiện đăng nhập bất thường.
- **F2.1.4 — Chế độ Đăng nhập Phù hợp Lứa tuổi:** Hỗ trợ tài khoản chuẩn cho THCS/THPT, đăng nhập nhanh bằng thẻ lớp QR + mã PIN 4–6 số tại phòng máy cho Tiểu học, và chế độ tự đặt lại mật khẩu qua GVCN duyệt cho học sinh quên mật khẩu.

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `iam_users` (`user_id`, `school_id`, `person_ref_id`, `username`, `status`, `mfa_enabled`, `security_stamp`), `iam_sessions`, `iam_mfa_factors`, `iam_login_attempts`.
- **API tiêu biểu:** `POST /oauth2/authorize`, `POST /oauth2/token`, `POST /oauth2/revoke`, `POST /api/v1/iam/users/{id}/force-logout`.
- **Sự kiện phát ra:** `UserLoggedInEvent`, `LoginFailedLockoutEvent` (khóa tạm 15 phút sau 5 lần sai mật khẩu), `SessionRevokedEvent` (đẩy thẳng sang `M7.3` WORM Audit).

---

### Module `M2.2` — VNeID Verification Adapter (Xác minh Định danh Điện tử)
- **Vai trò kiến trúc:** Cầu nối xác minh danh tính công dân số với nền tảng định danh điện tử quốc gia VNeID theo đúng chuẩn kỹ thuật Bộ Công an / Đề án 06.
- **Nguyên tắc thiết kế cốt lõi:** **Không biến VNeID thành rào cản duy nhất để vào lớp học.** Học sinh chưa có tài khoản VNeID độc lập vẫn học tập, thi cử bình thường bằng tài khoản trường cấp tại `M2.1`; `M2.2` được gọi đúng lúc cần giá trị xác minh pháp lý.

#### 1. Tính năng con chi tiết
- **F2.2.1 — Xác minh Phụ huynh & Tuyển sinh Đầu cấp:** Cho phép phụ huynh đăng nhập/liên kết bằng VNeID để tự động điền và xác thực thông tin nhân thân, mối quan hệ giám hộ/cư trú khi nộp hồ sơ tuyển sinh trực tuyến (`M1.4`).
- **F2.2.2 — Đối sánh Định danh Giáo viên, CBQL & Mã định danh Học sinh:** Xác minh định danh mức 2 cho đội ngũ giáo viên, lãnh đạo tham gia chuỗi ký số học bạ; hỗ trợ chuẩn hóa mã định danh cá nhân gắn với hồ sơ học tập suốt đời (chỉ lưu trạng thái xác minh và mã tham chiếu băm/mã hóa qua KMS `M7.1`).
- **F2.2.3 — Cơ chế Dự phòng khi Cổng Ngoài Gián đoạn (Graceful Fallback):** Nếu kết nối VNeID bảo trì hoặc quá tải mùa tuyển sinh, hệ thống vẫn cho phép nộp hồ sơ tạm với trạng thái `PENDING_VERIFICATION` và đưa yêu cầu xác minh vào hàng đợi đối soát sau.

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `identity_verifications` (`verification_id`, `school_id`, `person_id`, `provider='VNEID'`, `assurance_level`, `verified_at`, `encrypted_citizen_ref`).
- **API & Events:** `POST /api/v1/vneid/verify-init`, `POST /api/v1/vneid/callback` → phát `IdentityVerifiedEvent`.

---

### Module `M2.3` — API Gateway & Traffic Guard
- **Vai trò kiến trúc:** Chốt chặn lưu lượng vào/ra toàn hệ thống, tách vật lý/logic thành **2 cổng riêng biệt**:
  1. **Internal BFF Gateway:** Phục vụ 5 cổng người dùng Lớp 1 và ứng dụng Lớp học thông minh.
  2. **External Integration Gateway:** Chỉ phục vụ webhook/API liên thông với CSDL ngành, VNeID, CA Ký số, Cổng thanh toán (giới hạn IP Whitelist + mTLS + chữ ký HMAC).

#### 1. Tính năng con chi tiết
- **F2.3.1 — Kiểm chứng JWT & Chống Giả mạo Đa Trường (Tenant Spoofing Prevention):** Xác thực chữ ký JWT từ `M2.1`, đối chiếu cứng header `X-School-Id` với claim `school_id` bên trong token — nếu lệch lập tức trả `403 Forbidden` và ghi cảnh báo bảo mật.
- **F2.3.2 — Rate Limiting & Chống Quá tải Giờ Cao điểm:** Giới hạn tốc độ theo từng nhóm API (ví dụ API nộp bài thi toàn khối được cấp quota cao riêng biệt, trong khi API đăng nhập/tra cứu công khai bị siết chống brute-force & cào dữ liệu).
- **F2.3.3 — Kiểm tra Schema, Giới hạn Payload & Gắn Vết Truy xuất:** Từ chối ngay tại biên các gói tin sai JSON Schema hoặc vượt kích thước cho phép; gắn `X-Correlation-Id` xuyên qua mọi microservice và log tập trung.

---

### Module `M2.4` — Authorization Engine (RBAC + ABAC Policy Service)
- **Vai trò kiến trúc:** Trung tâm quyết định phân quyền kết hợp **Vai trò (RBAC)** và **Thuộc tính ngữ cảnh (ABAC)** chuẩn hóa (mô hình Policy-as-Code kiểu OPA/Casbin kết hợp thực thi ở tầng Service + Database RLS).

#### 1. Ma trận Quy tắc ABAC Cốt lõi Bắt buộc
| Ngữ cảnh nghiệp vụ | Điều kiện ABAC bắt buộc để `ALLOW` |
| :--- | :--- |
| **Cách ly Đa trường (Multi-tenant)** | `subject.school_id == resource.school_id` (áp dụng tuyệt đối 100% tài nguyên trừ job đối soát nền được ký hệ thống). |
| **Giáo viên nhập/sửa điểm (`M3.2`)** | `subject.role == 'TEACHER'` **VÀ** tồn tại bản ghi phân công hiệu lực `(teacher_id, class_id, subject_id, semester_id)` **VÀ** `gradebook.status == 'OPEN'`. |
| **GVCN rà soát & ký học bạ lớp (`M3.3`)** | `subject.user_id == class.homeroom_teacher_id` **VÀ** tất cả môn của học sinh đã ở trạng thái `SUBJECT_SIGNED`. |
| **Phụ huynh xem hồ sơ/điểm con (`M1.4`)** | `subject.role == 'PARENT'` **VÀ** tồn tại liên kết giám hộ hợp lệ `(guardian_id, student_id, active=true)` **VÀ** dữ liệu đã ở trạng thái `PUBLISHED`. |
| **Nhân viên Y tế xem bệnh án (`M3.4`)** | `subject.role == 'SCHOOL_NURSE'` thuộc cùng `school_id` (GVBM thông thường chỉ thấy cờ lưu ý sức khỏe vận động/dị ứng cần thiết, không thấy chi tiết bệnh án nhạy cảm). |

#### 2. Dữ liệu SSoT, API & Nghiệm thu
- **Bảng SSoT chính:** `authz_roles`, `authz_permissions`, `authz_role_bindings`, `authz_delegations` (ủy quyền có `valid_from`, `valid_until`), `authz_policy_versions`.
- **API tiêu biểu:** `POST /api/v1/authz/evaluate` (độ trễ p99 ≤ 10ms nhờ bộ nhớ đệm cục bộ tại mỗi service được đồng bộ tức thời qua sự kiện `PolicyChangedEvent`).

---

## PHẦN 3. LỚP 3 — NGHIỆP VỤ QUẢN TRỊ LÕI & HỒ SƠ PHÁP LÝ (CORE BUSINESS — SSoT)

> **Nguyên tắc kiến trúc Lớp 3:** Đây là **trái tim pháp lý** của Trường học số. Mọi dữ liệu gốc về con người, lớp học, điểm số, học bạ và tài sản nhà trường đều có **một Chủ sở hữu Ghi duy nhất (Single Source of Truth)** nằm tại Lớp 3. Không một phân hệ LMS, Khảo thí hay AI nào ở Lớp 4–5 được phép tự tạo danh sách học sinh song song hoặc sửa trực tiếp điểm pháp lý.

```mermaid
flowchart TB
    SIS["M3.1 Core SIS & HR\n(SSoT Hồ sơ HS, GV, Lớp, TKB)"] -->|"Roster & Phân công CM"| GB["M3.2 Sổ điểm Điện tử\n(SSoT Điểm & Nhận xét)"]
    EXAM["M4.3 Khảo thí Trực tuyến"] -.->|"Chỉ đẩy Điểm đề xuất (ProposedScore)"| GB
    GB -->|"Bản chốt điểm đã khóa kỳ"| HB["M3.3 Học bạ Số Pháp lý\n(Chuỗi ký 4 chủ thể: GVBM -> GVCN -> HT -> Dấu trường)"]
    HB -->|"Outbox Event + XML/PDF-A"| SYNC["M6.3/M6.4 Đồng bộ CSDL ngành & VNeID"]
    SIS -->|"Hồ sơ HS & Lớp"| FIN["M3.4 Tài chính, CSVC Thiết bị & Y tế"]
```

---

### Module `M3.1` — Quản trị Hồ sơ Gốc & Học vụ (Core SIS & HR — SSoT)
- **Chủ sở hữu SSoT:** Hồ sơ gốc Học sinh, Phụ huynh/Người giám hộ, Giáo viên/CBQL/Nhân viên, Cơ cấu Năm học – Khối – Lớp, Phân công chuyên môn và Thời khóa biểu chính thức.

#### 1. Tính năng con chi tiết (Sub-features)
- **F3.1.1 — Quản lý Vòng đời Hồ sơ Học sinh Toàn diện:** Tiếp nhận dữ liệu trúng tuyển từ `M1.4`, cấp mã học sinh thống nhất gắn mã định danh Bộ GDĐT, xếp lớp tự động/thủ công, quản lý biến động trong năm (*chuyển lớp, chuyển trường đi/đến kèm gói hồ sơ số, bảo lưu, thôi học, xét lên lớp, tốt nghiệp*).
- **F3.1.2 — Quản lý Hồ sơ Nhân sự, Chuẩn Nghề nghiệp & Bồi dưỡng Số/AI:** Hồ sơ GV/CBQL, trình độ đào tạo, chứng chỉ bồi dưỡng năng lực số & năng lực AI (phục vụ báo cáo QĐ 4725 & QĐ 3439), tự đánh giá và đánh giá chuẩn nghề nghiệp giáo viên/hiệu trưởng hàng năm.
- **F3.1.3 — Phân công Chuyên môn & Xếp Thời khóa biểu Thông minh:** Phân công GVCN, GVBM theo từng lớp/học kỳ, kiểm tra định mức tiết dạy/tuần, hỗ trợ xếp thời khóa biểu tự động tránh trùng tiết – trùng phòng bộ môn/phòng Lab/Studio và quản lý dạy thay/dạy bù.
- **F3.1.4 — Phát hành Sự kiện Đồng bộ Nội bộ Tự động:** Mỗi khi thêm học sinh, đổi lớp hoặc đổi GVBM dạy lớp, `M3.1` phát sự kiện chuẩn qua `M6.3` để LMS (`M4.1`), Sổ điểm (`M3.2`) và Lớp thông minh (`M4.4`) tự động cập nhật trong vài giây.

#### 2. Quy tắc Nghiệp vụ & Pháp lý
1. Không bao giờ xóa vật lý (`HARD DELETE`) hồ sơ học sinh hoặc giáo viên đã phát sinh dữ liệu học vụ; chỉ chuyển trạng thái vòng đời (`TRANSFERRED_OUT`, `GRADUATED`, `ARCHIVED`).
2. Khi đổi Giáo viên bộ môn giữa học kỳ: hệ thống giữ nguyên lịch sử người nhập các cột điểm trước đó, đồng thời cấp quyền ABAC cho GV mới từ ngày quyết định có hiệu lực (`effective_date`).

#### 3. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `sis_students`, `sis_guardians`, `sis_guardian_links`, `sis_staff_profiles`, `sis_academic_years`, `sis_classes`, `sis_enrollments`, `sis_teaching_assignments`, `sis_timetables`, `sis_staff_trainings`.
- **API tiêu biểu:** `POST /api/v1/sis/students`, `POST /api/v1/sis/enrollments/transfer`, `PUT /api/v1/sis/teaching-assignments`, `GET /api/v1/sis/timetables/classes/{classId}`.
- **Sự kiện phát ra (`Published`):** `StudentEnrolledEvent`, `StudentClassChangedEvent`, `TeachingAssignmentUpdatedEvent`, `TimetablePublishedEvent`.

#### 4. Phân quyền, Ngoại lệ & Nghiệm thu
- **RBAC/ABAC:** Cán bộ Học vụ (`REGISTRAR`) khởi tạo/cập nhật hồ sơ trường mình; biến động chuyển trường/thôi học bắt buộc có bước Hiệu trưởng phê duyệt số.
- **Xử lý ngoại lệ:** Chặn tạo trùng học sinh bằng bộ đối sánh mờ + cứng (Mã định danh cá nhân / Mã định danh Bộ GDĐT / Họ tên + Ngày sinh + Nơi sinh).
- **Tiêu chí nghiệm thu:** Cập nhật phân công chuyên môn tại SIS tự động phản ánh sang quyền nhập điểm `M3.2` và lớp học LMS `M4.1` trong ≤ 5 giây; khớp 100% cấu trúc trường dữ liệu chuẩn CSDL ngành GDĐT.

---

### Module `M3.2` — Sổ điểm Điện tử (Electronic Gradebook — SSoT Điểm số)
- **Chủ sở hữu SSoT:** Toàn bộ điểm đánh giá thường xuyên, định kỳ (giữa kỳ, cuối kỳ), nhận xét bằng lời, mức đạt/chưa đạt, kết quả rèn luyện/hạnh kiểm và điểm tổng kết môn/học kỳ/cả năm.

#### 1. Tính năng con chi tiết (Sub-features)
- **F3.2.1 — Cấu hình Quy chế Đánh giá Động theo Cấp học:** Hỗ trợ chuẩn xác quy chế hiện hành của Bộ GDĐT:
  - *Tiểu học (Thông tư 27/2020/TT-BGDĐT):* Kết hợp nhận xét thường xuyên, mức *Hoàn thành tốt / Hoàn thành / Chưa hoàn thành* và điểm bài kiểm tra định kỳ thang 10.
  - *THCS & THPT (Thông tư 22/2021/TT-BGDĐT):* Hỗ trợ đồng thời môn đánh giá bằng *Nhận xét* (`Đạt / Chưa đạt`) và môn đánh giá bằng *Nhận xét kết hợp Điểm số* (tự kiểm tra đủ số cột ĐĐGtx theo số tiết/năm, tính ĐTBmhk, ĐTBmcn chính xác đến 1 chữ số thập phân), kết quả rèn luyện 4 mức.
- **F3.2.2 — Hộp thư Tiếp nhận Điểm Đề xuất từ Khảo thí (`ProposedScore Inbox`):** Nhận bảng điểm bài kiểm tra trực tuyến từ `M4.3` kèm biên bản thống kê phổ điểm; GVBM rà soát (xử lý trường hợp phúc khảo/thi bù) rồi mới bấm *Chốt đưa vào cột điểm chính thức*.
- **F3.2.3 — Duyệt Chéo & Khóa Sổ điểm Đa tầng:** Khóa theo từng cột điểm sau hạn nhập → Khóa môn học khi GVBM xác nhận hoàn tất → Khóa tổng hợp lớp khi GVCN chốt kết quả rèn luyện & danh hiệu → Khóa toàn trường theo học kỳ bởi BGH.
- **F3.2.4 — Quy trình Xin Mở khóa & Sửa điểm Có Kiểm soát:** Sau khi cột điểm/kỳ đã khóa, mọi chỉnh sửa bắt buộc tạo *Phiếu đề nghị sửa điểm* (nêu rõ học sinh, điểm cũ, điểm mới, lý do, tệp minh chứng bài thi phúc khảo), trình Hiệu trưởng duyệt điện tử mới được sửa và ghi tức thời vào WORM Audit (`M7.3`).

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `gb_grading_configs`, `gb_score_entries` (`entry_id`, `school_id`, `student_id`, `class_id`, `subject_id`, `term_id`, `column_code`, `score_value`, `grade_level`, `version`), `gb_proposed_scores`, `gb_conduct_assessments`, `gb_term_summaries`, `gb_unlock_requests`.
- **API tiêu biểu:** `POST /api/v1/gradebook/proposed-scores/accept`, `PUT /api/v1/gradebook/entries/batch`, `POST /api/v1/gradebook/terms/{termId}/lock`, `POST /api/v1/gradebook/unlock-requests`.
- **Sự kiện phát ra:** `ScoreUpdatedEvent`, `GradebookTermLockedEvent` (kích hoạt `M3.3` tạo gói Học bạ số sẵn sàng ký).

#### 3. Phân quyền, Ngoại lệ & Nghiệm thu
- **Chốt chặn toàn vẹn:** Tính toán điểm trung bình và xếp loại thực hiện 100% ở Backend bằng kiểu số thập phân chính xác (`DECIMAL`, cấm dùng `FLOAT` gây sai số làm tròn `7.999999` vs `8.0`), có bộ Unit Test bao phủ toàn bộ biên điểm quy chế Bộ GDĐT.
- **Tiêu chí nghiệm thu:** 0% sai lệch công thức tính điểm tổng kết; 100% thao tác sửa điểm sau lần lưu đầu tiên đều truy vết được `old_value`, `new_value`, `actor_id`, `reason`, `approved_by` trong `M7.3`.

---

### Module `M3.3` — Học bạ Số Pháp lý & Chuỗi Ký số 4 Chủ thể (Digital Transcript & Legal Signing)
- **Chủ sở hữu SSoT:** Hồ sơ Học bạ số chính thức (định dạng dữ liệu có cấu trúc chuẩn XML Bộ GDĐT kèm bản thể hiện PDF/A-1b hoặc PDF/A-3 nhúng XML), chữ ký số pháp lý và lịch sử phiên bản đính chính.

#### 1. Tính năng con chi tiết (Sub-features)
- **F3.3.1 — Khởi tạo & Kiểm tra Điều kiện Tiền Ký số (Pre-Sign Validator):** Tự động kiểm tra từng học sinh đã đủ 100% điểm các môn bắt buộc/tự chọn, nhận xét GVBM, đánh giá rèn luyện GVCN, số ngày nghỉ và thông tin nhân thân chuẩn hóa từ `M3.1` trước khi cho phép sinh Học bạ chờ ký.
- **F3.3.2 — Động cơ Điều phối Chuỗi Ký số 4 Chủ thể Bắt buộc:** Thực thi tuần tự, không thể nhảy cóc và **tuyệt đối không dùng 1 chữ ký thay cho tất cả**:
  1. **Bước 1 — Giáo viên bộ môn ký số cá nhân:** Từng GVBM ký xác nhận phần điểm và nhận xét môn học mình phụ trách (hỗ trợ ký song song giữa các GVBM khác môn để không chờ nhau).
  2. **Bước 2 — Giáo viên chủ nhiệm ký số cá nhân:** Chỉ mở khóa khi *tất cả* GVBM của lớp đã ký xong Bước 1; GVCN rà soát toàn diện bảng tổng hợp, nhận xét chủ nhiệm và ký số.
  3. **Bước 3 — Hiệu trưởng (hoặc PHT được ủy quyền hợp pháp) ký số lãnh đạo:** Rà soát theo lớp/khối và ký phê duyệt học bạ.
  4. **Bước 4 — Đóng dấu số Tổ chức Nhà trường (Văn thư / Chứng thư tổ chức):** Đóng dấu pháp nhân trường kèm dấu thời gian tin cậy (**Timestamp Authority — TSA**), chuyển trạng thái học bạ sang `ISSUED_LOCKED` và khóa bất biến.
- **F3.3.3 — Quy trình Xử lý Ký lỗi, Thu hồi & Phát hành Bản Đính chính (Revocation & Amendment):**
  - *Trường hợp ký lỗi kỹ thuật (chưa đóng dấu Bước 4):* Cho phép hủy lượt ký bước đang dở, ghi log nguyên nhân và ký lại mà không tạo bản đính chính pháp lý.
  - *Trường hợp phát hiện sai sót sau khi đã đóng dấu phát hành (`ISSUED_LOCKED`):* **Cấm tuyệt đối ghi đè lên tệp PDF/XML đã ký.** Hệ thống bắt buộc chạy luồng *Đính chính pháp lý*: Lập biên bản đính chính có phê duyệt Hiệu trưởng → Mở sửa điểm có kiểm soát tại `M3.2` → Đánh dấu bản cũ là `SUPERSEDED` (vẫn lưu giữ nguyên vẹn để đối chiếu) → Sinh phiên bản mới `v2` ghi rõ tham chiếu đính chính cho `v1` → Thực hiện lại đầy đủ chuỗi ký số + đóng dấu phụ lục/học bạ mới → Đồng bộ bản đính chính lên CSDL ngành.
- **F3.3.4 — Cổng Kiểm chứng Chữ ký Số Độc lập (Signature Verification):** Kiểm tra hiệu lực chứng thư số (OCSP/CRL) ngay tại thời điểm ký và cung cấp mã tra cứu/tệp chuẩn để trường tiếp nhận (khi chuyển trường/tuyển sinh cấp trên) xác thực tính toàn vẹn chữ ký.

```mermaid
stateDiagram-v2
    [*] --> DRAFT_VALIDATED: Khóa kỳ tại M3.2 & Đủ điều kiện
    DRAFT_VALIDATED --> SUBJECT_SIGNING: Mở ký cho các GVBM
    SUBJECT_SIGNING --> SUBJECT_SIGNED: 100% GVBM hoàn tất ký môn
    SUBJECT_SIGNED --> HOMEROOM_SIGNED: GVCN rà soát & ký số
    HOMEROOM_SIGNED --> PRINCIPAL_SIGNED: Hiệu trưởng / PHT ủy quyền ký
    PRINCIPAL_SIGNED --> ISSUED_LOCKED: Đóng dấu số trường + TSA + Ghi WORM
    ISSUED_LOCKED --> AMENDMENT_PENDING: Phát hiện sai sót (Có biên bản duyệt)
    AMENDMENT_PENDING --> SUPERSEDED: Bản cũ giữ nguyên lịch sử, sinh bản v(n+1)
    SUPERSEDED --> SUBJECT_SIGNING: Ký lại đúng quy trình bản đính chính
```

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `transcript_records` (`transcript_id`, `school_id`, `student_id`, `academic_year_id`, `version_no`, `status`, `xml_object_key`, `pdfa_object_key`, `sha256_digest`, `supersedes_id`), `transcript_signatures` (`sig_id`, `transcript_id`, `step_order`, `signer_role`, `signer_user_id`, `cert_serial`, `ocsp_status`, `signed_at`), `transcript_amendments`.
- **API tiêu biểu:** `POST /api/v1/transcripts/generate-batch`, `POST /api/v1/transcripts/{id}/sign/subject`, `POST /api/v1/transcripts/{id}/sign/homeroom`, `POST /api/v1/transcripts/{id}/sign/principal`, `POST /api/v1/transcripts/{id}/seal`, `POST /api/v1/transcripts/{id}/amend`.
- **Sự kiện phát ra:** `TranscriptIssuedEvent` (đẩy qua `M6.3` sang `M6.4a` CSDL ngành GDĐT), `TranscriptAmendedEvent`.

#### 3. Phân quyền, Ngoại lệ & Nghiệm thu
- **Chốt chặn Pháp lý Đỏ:** Chứng thư số dùng để ký ở Bước 1, 2, 3 phải khớp định danh chủ thể đăng nhập (`cert_subject_id == current_user.verified_id`) và còn hiệu lực OCSP tại thời điểm ký; chứng thư con dấu số Bước 4 thuộc đúng mã đơn vị trường (`school_tax_or_edu_code`).
- **Tiêu chí nghiệm thu:** 100% tệp PDF/XML đầu ra đạt chuẩn xác thực chữ ký số theo Thông tư/Quy định Học bạ số của Bộ GDĐT và Nghị định 130/2018/NĐ-CP (cùng các văn bản kế thừa về chữ ký số); diễn tập thành công cả 2 kịch bản ngoại lệ (*mất kết nối CA giữa chừng* và *thu hồi/đính chính sau phát hành*).

---

### Module `M3.4` — Quản lý Tài chính, Cơ sở vật chất – Thiết bị & Y tế Học đường
- **Chủ sở hữu SSoT:** Khoản thu – công nợ học sinh, sổ tài sản – thiết bị lớp học thông minh/phòng Lab & lịch bảo trì, hồ sơ sức khỏe học đường cơ bản.

#### 1. Tính năng con chi tiết (Sub-features)
- **F3.4.1 — Quản lý Khoản thu, Miễn giảm & Gạch nợ Tự động:** Thiết lập danh mục khoản thu đúng trần quy định HĐND địa phương, tự động áp dụng chế độ miễn/giảm theo đối tượng chính sách từ `M3.1`, sinh mã thanh toán không tiền mặt kết nối `M6.4d`, gạch nợ tự động và xuất hóa đơn/biên lai điện tử.
- **F3.4.2 — Sổ Tài sản Số & Bảo trì Thiết bị Lớp học Thông minh / Lab:** Định danh từng thiết bị (màn hình tương tác, máy chiếu, camera lớp, bộ kit STEM, kính VR/AR, máy trạm phòng máy, thiết bị Studio) bằng mã QR/Serial gắn với phòng học; nhận tín hiệu trạng thái thiết bị từ `M4.4`, nhắc lịch bảo dưỡng định kỳ và xử lý phiếu báo hỏng trực tuyến từ giáo viên.
- **F3.4.3 — Hồ sơ Y tế Học đường Cơ bản:** Theo dõi chỉ số khám sức khỏe đầu năm (chiều cao, cân nặng, thị lực, răng miệng), tình trạng thẻ BHYT, tiền sử dị ứng thực phẩm/vận động (phục vụ bán trú & giáo dục thể chất) và nhật ký sơ cứu tại phòng y tế.

#### 2. Dữ liệu SSoT, API & Phân quyền
- **Bảng SSoT chính:** `fin_fee_plans`, `fin_student_receivables`, `fin_receipts`, `asset_items`, `asset_maintenance_tickets`, `health_student_records` (mã hóa trường bệnh lý nhạy cảm qua `M7.1`), `health_incidents`.
- **RBAC/ABAC:** Kế toán (`ACCOUNTANT`) quản lý khoản thu nhưng không sửa được hồ sơ học vụ; Nhân viên thiết bị (`ASSET_MANAGER`) quản lý tài sản/bảo trì; Nhân viên y tế (`SCHOOL_NURSE`) truy cập hồ sơ y tế (tách biệt hoàn toàn khỏi quyền kế toán/giáo viên bộ môn).

---

## PHẦN 4. LỚP 4 — DỊCH VỤ DẠY-HỌC SỐ & LỚP HỌC THÔNG MINH (EDUCATION SERVICES)

> **Nguyên tắc kiến trúc Lớp 4:** Tách bạch rõ **4 miền nghiệp vụ dạy-học**: (1) Quản lý tiến trình học tập `LMS` (`M4.1`), (2) Kho học liệu số & quy trình duyệt 2 cấp `LCMS` (`M4.2`) lưu trữ trên Object Storage + CDN, (3) Khảo thí trực tuyến (`M4.3`) chỉ sinh *điểm đề xuất*, và (4) Điều khiển lớp học thông minh (`M4.4`) có **Local Edge / Offline Cache** đảm bảo tiết học trên lớp không bao giờ bị gián đoạn khi đứt mạng Internet WAN.

```mermaid
flowchart LR
    SIS["M3.1 SIS (Lớp, HS, GV, TKB)"] -->|"Đồng bộ tự động"| LMS["M4.1 LMS\n(Lớp học Blended/Hybrid)"]
    LCMS["M4.2 LCMS & CDN\n(Duyệt 2 cấp: Tổ CM -> BGH)"] -->|"Signed URL / Gói SCORM, Video, VR"| LMS
    LCMS -->|"Pre-cache qua đêm"| EDGE["M4.4 Smart Classroom Adapter\n(Bảng tương tác, Điểm danh, Offline LAN)"]
    LMS <-->|"Giao đề / Luyện tập"| EXAM["M4.3 Khảo thí Trực tuyến\n(Ma trận năng lực, Chống gian lận)"]
    EXAM -->|"ProposedScore"| GB["M3.2 Sổ điểm Điện tử"]
    EDGE -->|"Chuyên cần & Nhật ký tiết học"| LMS
```

---

### Module `M4.1` — Quản lý Học tập Kết hợp (LMS — Blended / Hybrid Learning)
- **Vai trò kiến trúc:** Quản lý tiến trình dạy và học trực tuyến kết hợp trực tiếp trên lớp; tự động tạo khóa học theo lớp-môn (`Course Section`) từ dữ liệu phân công của `M3.1` (SIS) mà giáo viên không cần nhập danh sách học sinh.

#### 1. Tính năng con chi tiết (Sub-features)
- **F4.1.1 — Thiết kế Cây Bài học theo Chương trình GDPT 2018:** Tổ chức khóa học theo Chủ đề / Bài học / Hoạt động (*Khởi động – Hình thành kiến thức – Luyện tập – Vận dụng*), nhúng trực tiếp học liệu đã duyệt từ `M4.2`.
- **F4.1.2 — Lớp học Trực tuyến & Kết hợp (Blended / Hybrid Session):** Tích hợp phòng học trực tuyến (WebRTC/LiveKit hoặc nền tảng hội nghị chuẩn mở) cho học sinh học từ xa xem đồng thời bài giảng đang chiếu tại Lớp thông minh (`M4.4`).
- **F4.1.3 — Giao – Nộp – Chấm Bài tập & Phản hồi Cá nhân hóa theo Rubric:** Giao bài tập cá nhân/nhóm hoặc phân hóa theo nhóm năng lực; hỗ trợ nộp tệp (qua cổng kiểm dịch `M7.4`), ghi chú sửa bài trực tiếp trên trang bài làm và chấm theo tiêu chí Rubric rõ ràng.
- **F4.1.4 — Diễn đàn Hỏi-Đáp Sư phạm & Theo dõi Tiến độ Học tập:** Thảo luận theo từng bài học có kiểm duyệt từ khóa tự động; đo lường tỷ lệ hoàn thành nhiệm vụ (`completion_rate`), mức độ tương tác thực chất để cung cấp tín hiệu cho Cảnh báo sớm (`M5.3`).

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `lms_course_sections`, `lms_lesson_units`, `lms_assignments`, `lms_submissions`, `lms_rubric_evaluations`, `lms_student_progress`, `lms_discussions`.
- **API tiêu biểu:** `POST /api/v1/lms/sections/{id}/units`, `POST /api/v1/lms/assignments`, `POST /api/v1/lms/submissions/{id}/grade`, `GET /api/v1/lms/sections/{id}/progress-matrix`.
- **Sự kiện lắng nghe / phát ra:** Nhận `TeachingAssignmentUpdatedEvent`, `StudentClassChangedEvent` từ `M3.1`; phát `LearningProgressUpdatedEvent` (sang `M5.3`/`M5.4`).

---

### Module `M4.2` — Kho Học liệu Số & Quy trình Thẩm định 2 Cấp (LCMS & Content Repository)
- **Chủ sở hữu SSoT:** Toàn bộ kho học liệu số dùng chung cấp tổ/trường/liên trường (bài giảng điện tử, giáo án số, video ghi hình từ phòng Studio, mô phỏng thí nghiệm ảo STEM/PhET/3D/VR/AR) và biên bản thẩm định chuyên môn.

#### 1. Tính năng con chi tiết (Sub-features)
- **F4.2.1 — Quản lý Đa Định dạng Học liệu & Chuyển mã Video (Media Pipeline):** Hỗ trợ chuẩn SCORM 1.2/2004, xAPI (TinCan), HTML5 tương tác (H5P), PDF, Slide, mô hình 3D/WebXR (`.glb`/WebGL) và tự động chuyển mã video Studio sang chuẩn Adaptive Bitrate (`HLS`) phát mượt trên cả mạng yếu.
- **F4.2.2 — Luồng Thẩm định & Phê duyệt 2 Cấp Bắt buộc:**
  1. **Tải lên & Quét an toàn (`DRAFT_QUARANTINE` → `CLEAN_DRAFT`):** Tệp đi qua `M7.4` kiểm tra MIME, dung lượng và quét mã độc tự động.
  2. **Thẩm định Cấp 1 — Tổ chuyên môn (`DEPT_REVIEW`):** Tổ trưởng/Hội đồng chuyên môn rà soát tính chính xác khoa học, phù hợp yêu cầu cần đạt GDPT 2018, bản quyền tư liệu trích dẫn và chấm phiếu thẩm định.
  3. **Phê duyệt Cấp 2 — Ban Giám hiệu (`PRINCIPAL_APPROVAL` → `PUBLISHED`):** BGH phê duyệt chính thức đưa vào *Kho học liệu chuẩn của trường* (tính vào chỉ số học liệu số QĐ 4725). *Lưu ý: Giáo viên vẫn có thể dùng tài liệu nháp đã quét sạch mã độc trong phạm vi lớp cá nhân của mình nếu quy chế trường cho phép, nhưng chỉ học liệu qua duyệt 2 cấp mới được phát hành vào Kho chuẩn toàn trường.*
- **F4.2.3 — Gắn Thẻ Chuẩn Năng lực & Quản lý Phiên bản / Bản quyền:** Gắn metadata theo Cấp – Khối – Môn – Chủ đề – Yêu cầu cần đạt (`M6.1`), quản lý giấy phép chia sẻ nội bộ/cộng đồng và tự động đồng bộ trước (*pre-warm cache*) về Edge lớp học (`M4.4`).

#### 2. Dữ liệu SSoT, API & Sự kiện
- **Bảng SSoT chính:** `lcms_materials`, `lcms_material_versions` (`object_storage_key`, `hls_manifest_key`, `checksum_sha256`, `virus_scan_status`), `lcms_review_workflows`, `lcms_curriculum_tags`.
- **API tiêu biểu:** `POST /api/v1/lcms/materials/presigned-upload`, `POST /api/v1/lcms/materials/{id}/submit-review`, `POST /api/v1/lcms/materials/{id}/dept-approve`, `POST /api/v1/lcms/materials/{id}/principal-publish`, `GET /api/v1/lcms/materials/{id}/signed-stream`.

---

### Module `M4.3` — Khảo thí & Kiểm tra Đánh giá Trực tuyến (Online Assessment Engine)
- **Vai trò kiến trúc:** Tổ chức kiểm tra thường xuyên, định kỳ và thi thử trên phòng máy tính hoặc thiết bị được quản lý; **không giữ quyền SSoT điểm tổng kết** mà chỉ xuất bản *Điểm đề xuất (`ProposedScore`)* kèm bằng chứng bài làm sang `M3.2`.

#### 1. Tính năng con chi tiết (Sub-features)
- **F4.3.1 — Ngân hàng Câu hỏi Chuẩn hóa theo Ma trận Năng lực:** Quản lý câu hỏi đa dạng (trắc nghiệm 1 lựa chọn, đúng-sai 4 ý theo cấu trúc thi mới của Bộ GDĐT, trả lời ngắn điền đáp số, ghép nối, tự luận đính kèm/gõ công thức LaTeX/hóa học, nghe-nói ngoại ngữ); gắn bắt buộc 4 mức độ nhận thức (*Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao*).
- **F4.3.2 — Sinh Đề Tự động Đẳng trị & Niêm phong Đề thi:** Rút đề tự động theo bảng đặc tả ma trận, hoán vị ngẫu nhiên thứ tự câu hỏi và đáp án cho từng học sinh nhưng giữ nguyên độ khó tương đương; mã hóa đề thi định kỳ cho tới đúng giờ mở phòng thi.
- **F4.3.3 — Giám sát Thi & Chống Gian lận Thực chất:** Chế độ toàn màn hình bắt buộc, phát hiện & ghi nhận số lần chuyển cửa sổ/mất tiêu điểm (`blur/visibilitychange`), khóa sao chép-dán, giới hạn IP theo dải VLAN phòng máy (`M7.6`) đối với kỳ thi tập trung, hỗ trợ Safe Exam Browser (SEB) cho kỳ thi quan trọng.
- **F4.3.4 — Chấm Tự động, Chấm Tự luận Ẩn danh & Xuất Điểm Đề xuất:** Chấm trắc nghiệm tức thời, hỗ trợ rọc phách điện tử khi chấm tự luận chung toàn khối, xử lý phúc khảo và đẩy gói `ProposedScoreBatch` sang `M3.2` (Gradebook).

#### 2. Dữ liệu SSoT, API & Ngoại lệ
- **Bảng SSoT chính:** `exam_question_bank`, `exam_blueprints` (ma trận đặc tả), `exam_sessions`, `exam_papers_generated`, `exam_attempts`, `exam_answer_logs` (append-only từng lần lưu đáp án), `exam_proctor_events`.
- **Xử lý ngoại lệ cốt lõi:** Khi phòng máy 200 học sinh mất kết nối mạng hoặc một máy bị tắt đột ngột: đáp án được tự động lưu định kỳ mỗi 5–10 giây kèm bộ đệm cục bộ; Giám thị có tính năng *"Cộng bù thời gian kỹ thuật có ghi biên bản"* cho riêng máy gặp sự cố và khôi phục nguyên trạng bài làm.
- **Tiêu chí nghiệm thu:** Chịu tải đồng thời ≥ 1,000 học sinh nộp bài cùng một thời điểm cuối giờ thi với độ trễ p95 ≤ 500ms, 0% mất đáp án.

---

### Module `M4.4` — Điều khiển & Tương tác Lớp học Thông minh (Smart Classroom Adapter — Offline LAN)
- **Vai trò kiến trúc:** Lớp kết nối giữa nền tảng phần mềm và hệ thiết bị vật lý tại phòng học (bảng/màn hình tương tác IFP, camera lớp học, hệ thống âm thanh, thiết bị học sinh), đi kèm **School Edge Node (Offline Cache)** đặt trong mạng LAN nhà trường.

#### 1. Tính năng con chi tiết (Sub-features)
- **F4.4.1 — Khởi động Tiết học 1 Chạm & Điểm danh Thông minh:** Giáo viên quét QR trên bảng tương tác để mở ngay bài giảng tiết dạy theo thời khóa biểu; điểm danh nhanh trên sơ đồ chỗ ngồi lớp học (hoặc tích hợp thẻ học sinh / điểm danh hỗ trợ nhận diện có đồng thuận hợp pháp theo Luật 91/2025) và đồng bộ vắng mặt về GVCN/Phụ huynh.
- **F4.4.2 — Chia sẻ Màn hình Không dây & Tương tác Tức thời trên Lớp:** Trình chiếu đa luồng giữa thiết bị giáo viên – bảng tương tác – màn hình nhóm học sinh; công cụ viết vẽ bảng trắng số lưu lại thành ghi chú bài học trên LMS (`M4.1`); tung câu hỏi khảo sát nhanh (Live Poll / Quiz 30 giây), bốc thăm ngẫu nhiên và chia bảng nhóm trực tiếp.
- **F4.4.3 — Ghi hình Tiết giảng & Phòng Studio theo Phân quyền:** Điều khiển ghi hình bài giảng mẫu hoặc tiết dự giờ chuyên môn (chỉ kích hoạt khi có phân quyền hợp lệ và đèn báo ghi hình bật sáng minh bạch trên lớp), tự động đẩy tệp ghi hình vào luồng biên tập LCMS (`M4.2`).
- **F4.4.4 — Chế độ Vận hành Độc lập khi Mất Internet (Offline-First LAN Continuity):** Edge Appliance tại trường tự động tải trước (*overnight sync*) thời khóa biểu ngày hôm sau, danh sách lớp và học liệu/video đã gắn vào lịch báo giảng. Khi đứt cáp quang WAN, toàn bộ mạng Wi-Fi/LAN nội bộ trường vẫn mở được bài giảng, điểm danh và tương tác bình thường; dữ liệu xếp hàng cục bộ và tự đồng bộ lên Cloud ngay khi có mạng lại.

#### 2. Dữ liệu SSoT, Giao thức & Nghiệm thu
- **Giao thức kỹ thuật:** WebSocket / WebRTC nội bộ LAN (mDNS/TURN nội bộ), REST sync hai chiều với cơ chế giải quyết xung đột theo dấu thời gian sự kiện (`Vector Clock / Idempotent Event ID`).
- **Bảng chính:** `sc_classroom_devices`, `sc_live_sessions`, `sc_attendance_records`, `sc_edge_sync_queue`.
- **Tiêu chí nghiệm thu:** Rút cáp Internet WAN thử nghiệm giữa tiết học: video bài giảng đang chiếu từ Edge LAN không đứng hình, điểm danh vẫn lưu thành công và tự đồng bộ 100% trong ≤ 60 giây sau khi cắm lại WAN.

---

## PHẦN 5. LỚP 5 — AI CÓ KIỂM SOÁT & PHÂN TÍCH ĐIỀU HÀNH (GOVERNED AI & ANALYTICS)

> **Nguyên tắc kiến trúc Lớp 5 (Tuân thủ Luật AI 134/2025/QH15, Luật BVDLCN 91/2025/QH15 & QĐ 3439/QĐ-BGDĐT):**
> 1. **Zero Raw PII to External AI:** Mọi yêu cầu đi ra mô hình ngôn ngữ lớn đều bắt buộc đi qua Cổng Ẩn danh hóa PII (`M7.2`).
> 2. **Human-in-the-Loop bắt buộc:** AI chỉ đóng vai trò *gợi ý, hỗ trợ soạn nháp và cảnh báo sớm kèm căn cứ giải thích*; **nghiêm cấm tuyệt đối AI tự động chấm điểm chính thức vào sổ điểm, tự xếp loại hạnh kiểm/rèn luyện hoặc ra quyết định kỷ luật người học**.

```mermaid
flowchart LR
    RAW["Tín hiệu Chuyên cần (M4.4)\n+ Tiến độ LMS (M4.1)\n+ Điểm số (M3.2)"] --> PII["M7.2 Cổng Ẩn danh PII\n& Kiểm tra Mục đích"]
    PII --> EWS["M5.3 Early Warning\n(Giải thích rõ căn cứ)"]
    EWS -->|"Bắt buộc GV xem xét"| TCH["GVCN / GVBM Xác nhận\n& Chọn biện pháp hỗ trợ"]
    PII --> COP["M5.2 Trợ lý GV & HS\n(Guardrails + RAG từ LCMS)"]
    SBX["M5.1 AI Sandbox QĐ 3439\n(Cô lập theo cấp học)"] --> AUD["M7.3 WORM Audit Log"]
    TCH & COP --> AUD
```

---

### Module `M5.1` — Giáo dục AI & Sandbox Thực hành theo Cấp học (AI Literacy & Safe Sandbox — QĐ 3439)
- **Vai trò kiến trúc:** Cung cấp môi trường thực hành và học liệu giáo dục trí tuệ nhân tạo cho học sinh phổ thông từ năm học 2026–2027 theo đúng **Khung nội dung giáo dục AI của Bộ GDĐT (QĐ 3439, CV 8334 & CV 5588)**.

#### 1. Tính năng con chi tiết (Sub-features)
- **F5.1.1 — Lộ trình Học liệu 4 Miền Năng lực AI theo Cấp học:**
  - *Cấp Tiểu học:* Làm quen nhận biết AI quanh em, phân biệt máy tính làm theo luật và máy học từ dữ liệu bằng kéo-thả trực quan, an toàn thông tin cá nhân cơ bản.
  - *Cấp THCS:* Thực hành huấn luyện mô hình phân loại đơn giản (hình ảnh/âm thanh/văn bản mẫu sạch), nhận diện thiên kiến dữ liệu (*AI Bias*), kiểm chứng thông tin giả (*Hallucination / Deepfake*) và đạo đức sử dụng AI.
  - *Cấp THPT:* Kỹ thuật thiết kế câu lệnh có cấu trúc, xây dựng quy trình ứng dụng AI giải quyết bài toán thực tiễn liên môn STEM, đánh giá rủi ro xã hội – pháp lý theo Luật AI.
- **F5.1.2 — Môi trường Sandbox Cô lập An toàn:** Chỉ cho phép gọi tới danh mục mô hình và bộ dữ liệu mẫu đã được nhà trường kiểm duyệt; giới hạn token/lượt chạy mỗi học sinh theo tiết thực hành; tự động chặn nếu học sinh dán số CCCD, SĐT hoặc thông tin nhạy cảm thật vào ô thực hành.
- **F5.1.3 — Chấm & Nhận xét Dự án AI theo Tiêu chí Đạo đức – Sáng tạo:** Giáo viên theo dõi nhật ký tương tác câu lệnh (*Prompt Portfolio*) của học sinh để đánh giá tư duy giải quyết vấn đề thay vì chỉ chấm kết quả cuối.

---

### Module `M5.2` — Trợ lý Số Giáo viên & Học sinh Có Kiểm soát (Pedagogical AI Copilot with Guardrails)
- **Vai trò kiến trúc:** Cổng AI hỗ trợ dạy và học dựa trên kiến trúc **RAG nội bộ (Retrieval-Augmented Generation)** bám sát Kho học liệu chuẩn đã duyệt của trường (`M4.2`) kết hợp bộ lọc an toàn hai chiều (*Input & Output Guardrails*).

#### 1. Tính năng con chi tiết (Sub-features)
- **F5.2.1 — Trợ lý Chuyên môn cho Giáo viên (Teacher Copilot):** Hỗ trợ gợi ý kế hoạch bài dạy theo Công văn 5512/2345, thiết kế hoạt động dạy học phân hóa, sinh câu hỏi nháp theo ma trận đặc tả để đưa vào ngân hàng `M4.3`, gợi ý khung nhận xét đa dạng từ dữ liệu tiến bộ của học sinh (*bắt buộc ở trạng thái Nháp chờ GV biên tập & duyệt*).
- **F5.2.2 — Gia sư Socratic Gợi mở cho Học sinh (Guided Student Tutor):** Khi học sinh hỏi bài tập đang được giao trên `M4.1`, hệ thống nhận biết ngữ cảnh bài tập và **từ chối viết sẵn lời giải trọn vẹn / bài văn mẫu chép nguyên xi**; thay vào đó đặt câu hỏi gợi mở từng bước, nhắc lại định lý/khái niệm gốc và dẫn link thẳng tới trang bài giảng tương ứng trong `M4.2`.
- **F5.2.3 — Bộ Chốt chặn An toàn & Chống Ảo giác (Safety Guardrails & Grounding):**
  - *Input Filter:* Chặn prompt injection, nội dung bạo lực, tự gây hại, ngôn từ thù ghét hoặc không phù hợp lứa tuổi học đường; kích hoạt quy trình báo cáo an toàn tâm lý học đường cho Ban Tư vấn nếu phát hiện tín hiệu nguy cấp.
  - *Output Filter & Citation:* Bắt buộc đính kèm trích dẫn nguồn học liệu đối với kiến thức môn học; gắn nhãn rõ ràng *"Nội dung do AI hỗ trợ tạo — cần đối chiếu học liệu chuẩn"* theo quy định minh bạch của Luật AI 134/2025.

---

### Module `M5.3` — Phân tích Học tập & Cảnh báo Sớm Có Giáo viên Kiểm duyệt (Early Warning System)
- **Vai trò kiến trúc:** Phát hiện sớm học sinh cần hỗ trợ sư phạm dựa trên dữ liệu đa chiều, đảm bảo nguyên tắc **Explainable AI (XAI) + Teacher Final Decision**.

#### 1. Tính năng con chi tiết (Sub-features)
- **F5.3.1 — Bộ Chỉ báo Phát hiện Sớm Minh bạch:** Kết hợp mô hình quy tắc sư phạm rõ ràng và phân tích chuỗi thời gian trên 3 nhóm tín hiệu:
  1. *Chuyên cần:* Nghỉ học không phép ≥ N buổi/tháng hoặc đi muộn lặp lại theo quy luật (`M4.4`).
  2. *Mức độ gắn kết học tập:* Tỷ lệ bỏ nộp bài tập liên tiếp hoặc thời lượng hoàn thành bài giảm đột ngột ≥ 40% so với trung bình cá nhân (`M4.1`).
  3. *Học lực & Hổng kiến thức:* Điểm kiểm tra giảm liên tiếp qua 2–3 bài hoặc sai lặp lại cùng một đơn vị kiến thức/yêu cầu cần đạt (`M3.2` + `M4.3`).
- **F5.3.2 — Thẻ Giải thích Căn cứ Cảnh báo (Reason Codes Card):** Mỗi cảnh báo gửi tới GVCN/GVBM bắt buộc liệt kê cụ thể bằng ngôn ngữ tự nhiên dễ hiểu (ví dụ: *"Cảnh báo mức Lưu ý môn Toán: HS nộp trễ 3/4 bài tập chương Hàm số và sai 80% nhóm câu hỏi Thông hiểu đồ thị"*), tuyệt đối không hiển thị một "điểm rủi ro hộp đen" vô căn cứ.
- **F5.3.3 — Quy trình Giáo viên Xác nhận & Hỗ trợ Sư phạm:** GVCN/GVBM xem xét thực tế hoàn cảnh học sinh (ví dụ em vừa ốm dậy đã có đơn phép) để chọn: *(1) Xác nhận & Giao bài bổ trợ cá nhân hóa, (2) Đặt lịch trao đổi riêng với phụ huynh, hoặc (3) Đánh dấu cảnh báo không phù hợp*. Không cảnh báo tự động nào được ghi thẳng vào hồ sơ học bạ hay xếp loại hạnh kiểm.

---

### Module `M5.4` — Phân tích Điều hành "6 rõ" & Bộ Chỉ số CĐS (Executive BI & QĐ 4725 Scorecard)
- **Vai trò kiến trúc:** Cung cấp hệ thống báo cáo quản trị chiến lược, đo lường hiệu quả vận hành thực chất toàn trường/cụm trường từ Kho dữ liệu phân tích (`M6.2` Data Warehouse).

#### 1. Tính năng con chi tiết (Sub-features)
- **F5.4.1 — Bảng Theo dõi Thực thi "6 rõ" (CV 6020 & TB 578/VPCP):** Quản lý và đo lường toàn bộ kế hoạch năm học/chuyển đổi số của trường gắn chặt 6 trường dữ liệu bắt buộc: *Người chủ trì (`owner_id`), Đầu việc cụ thể (`task_scope`), Mốc hoàn thành (`deadline`), Trách nhiệm phối hợp (`accountability`), Sản phẩm đầu ra đo đếm được (`deliverable_artifact`), Thẩm quyền phê duyệt (`approver_role`)*.
- **F5.4.2 — Động cơ Tự động Chấm điểm Mức độ Chuyển đổi số theo QĐ 4725/QĐ-BGDĐT:** Tự động thu thập số liệu thực từ hệ thống (tỷ lệ GV dùng LMS thường xuyên, số học liệu số qua thẩm định, tỷ lệ học bạ ký số hợp lệ, tỷ lệ thanh toán không tiền mặt, hạ tầng phòng học tương tác, bồi dưỡng năng lực số GV) để tính điểm tự đánh giá mức 1 / mức 2 / mức 3 và xuất gói minh chứng phục vụ Sở/Bộ GDĐT thẩm định.
- **F5.4.3 — Dashboard Vận hành Kỹ thuật & Khai thác Thiết bị:** Thống kê tần suất sử dụng thực tế của từng màn hình tương tác/phòng Studio/phòng Lab STEM (chống đầu tư thiết bị xong đắp chiếu), tỷ lệ hoàn thành ký số từng khối và tỷ lệ khớp đối soát CSDL ngành.

---

## PHẦN 6. LỚP 6 — NỀN TẢNG DỮ LIỆU CHUẨN HÓA & ĐỒNG BỘ AN TOÀN (DATA & INTEGRATION)

> **Nguyên tắc kiến trúc Lớp 6:** Giải quyết triệt để bài toán *"dữ liệu phân mảnh, đồng bộ mất mát hoặc nhân đôi bản ghi"* bằng bộ tứ kỹ thuật bắt buộc: **Master Data chuẩn hóa (`M6.1`) + Multi-tenant RLS tách OLTP/OLAP (`M6.2`) + Transactional Outbox / Idempotency / Retry / DLQ (`M6.3`) + 4 Connectors độc lập có Đối soát tự động 100% (`M6.4`)**.

```mermaid
flowchart LR
    OLTP["M6.2 Core DB Multi-tenant\n(PostgreSQL RLS school_id)"] --> OBX["Transactional Outbox"]
    OBX --> BUS["M6.3 Event Bus & Queue\n(Schema Registry + Idempotency Key)"]
    BUS -->|"ETL / CDC ẩn danh"| DWH["M6.2 Data Warehouse\n(Phục vụ BI M5.4 & EWS M5.3)"]
    BUS --> C1["M6.4a CSDL Ngành GDĐT"]
    BUS --> C2["M6.4b Định danh VNeID"]
    BUS --> C3["M6.4c Dịch vụ CA Ký số"]
    BUS --> C4["M6.4d Thanh toán & Hóa đơn ĐT"]
    C1 & C2 & C3 & C4 -.->|"Lỗi mạng tạm"| RET["Retry Exponential Backoff"]
    C1 & C2 & C3 & C4 -.->|"Lỗi dữ liệu cứng"| DLQ["Dead Letter Queue + Báo Ops"]
    C1 <-->|"Job đối soát định kỳ"| REC["Reconciliation Engine (Khớp 100%)"]
```

---

### Module `M6.1` — Quản trị Danh mục Chuẩn Dùng chung (Academic Master Data Service)
- **Chủ sở hữu SSoT:** Toàn bộ danh mục tham chiếu chuẩn quốc gia & chuẩn ngành GDĐT cùng bảng ánh xạ phiên bản (`Mapping Dictionary`).
- **Phạm vi chặt chẽ:** Chỉ lưu giữ mã chuẩn, tên chuẩn, hiệu lực theo năm học và quy tắc ánh xạ sang mã CSDL ngành GDĐT (**không nhét quy tắc nghiệp vụ riêng của từng phân hệ vào Master Data**).
- **Danh mục quản lý cốt lõi:** Cấp học, khối lớp, danh mục môn học & hoạt động giáo dục GDPT 2018 (kèm mã môn Bộ GDĐT), dân tộc, tôn giáo, quốc tịch, địa giới hành chính 3 cấp (có lịch sử sáp nhập xã/phường/tỉnh để không hỏng hồ sơ cũ), diện chính sách/khuyết tật, danh mục chuẩn thiết bị dạy học tối thiểu.

---

### Module `M6.2` — CSDL Đa Trường Cô lập & Kho Dữ liệu Phân tích (Multi-Tenant Core DB & Data Warehouse)
- **Kiến trúc Cô lập Đa trường (Multi-tenancy Defense-in-Depth):**
  1. **Tầng CSDL Giao dịch (OLTP — PostgreSQL):** 100% bảng dữ liệu trường học bắt buộc có cột `school_id UUID NOT NULL` nằm trong khóa chính/chỉ mục phân vùng và bật **Row-Level Security (`FORCE ROW LEVEL SECURITY`)** đọc biến phiên `app.current_school_id` do Middleware gán từ JWT đã xác thực — đảm bảo kể cả khi lập trình viên viết thiếu `WHERE school_id = ...` thì CSDL vẫn tự động chặn rò rỉ chéo giữa các trường.
  2. **Tầng Lưu trữ Tệp (Object Storage — S3/MinIO):** Phân tách bucket/prefix riêng `s3://edu-prod/{school_id}/{domain}/...` kèm khóa mã hóa KMS riêng theo trường cho học bạ số và hồ sơ nhạy cảm.
  3. **Tầng Phân tích (OLAP / Data Warehouse — ClickHouse hoặc PostgreSQL Read-Replica/Columnar):** Đồng bộ bất đồng bộ qua CDC/Event từ OLTP để chạy truy vấn nặng của Dashboard "6 rõ", QĐ 4725 (`M5.4`) và Early Warning (`M5.3`) mà **không bao giờ gây khóa bảng hay làm chậm giáo viên đang nhập điểm / học sinh đang thi**.

---

### Module `M6.3` — Trục Sự kiện Bất đồng bộ & Hàng đợi An toàn (Event Bus, Outbox & DLQ Engine)
- **4 Cơ chế Kỹ thuật Bắt buộc:**
  1. **Transactional Outbox Pattern:** Khi `M3.1` lưu học sinh mới hoặc `M3.3` khóa học bạ đã ký, bản ghi nghiệp vụ và sự kiện trong bảng `outbox_events` được ghi trong **cùng một giao dịch ACID** — loại bỏ 100% lỗi "cập nhật DB thành công nhưng rớt mạng mất bản tin đồng bộ".
  2. **Event Schema Versioning:** Mọi sự kiện đều có cấu trúc chuẩn (`event_id`, `event_type`, `schema_version`, `school_id`, `occurred_at`, `correlation_id`, `payload`), tương thích ngược khi nâng cấp phân hệ.
  3. **Idempotency Key (Chống xử lý trùng):** Mọi Consumer và API liên thông ngoài đều kiểm tra khóa `idempotency_key` (ví dụ `hash(school_id + transcript_id + version_no)`) để nếu gửi lại 3 lần cũng chỉ ghi nhận đúng 1 lần duy nhất.
  4. **Retry Exponential Backoff & Dead Letter Queue (DLQ):**
     - *Lỗi tạm thời (`502/503/Timeout` do cổng ngoài bận):* Tự động thử lại theo cấp số nhân (`10s → 1m → 5m → 30m → 2h`, tối đa N lần).
     - *Lỗi dữ liệu/nghiệp vụ cứng (`400/422` như sai mã dân tộc, thiếu mã định danh):* Chuyển ngay sang hàng đợi **DLQ**, gắn nhãn nguyên nhân tiếng Việt rõ ràng trên Cổng Admin (`M1.5`) và bắn cảnh báo vận hành để xử lý dứt điểm.

---

### Module `M6.4` — Khối 4 Dịch vụ Liên thông Ngoài & Đối soát Tự động (External Integration Hub)
> **Quy tắc kiến trúc bắt buộc:** Tách rời thành **4 dịch vụ tích hợp độc lập** (có Circuit Breaker, chứng chỉ bảo mật và hàng đợi riêng), tuyệt đối không gộp chung CA Ký số với Thanh toán.

| Phân hệ con | Hệ thống đích | Chức năng & Cơ chế đối soát bắt buộc |
| :--- | :--- | :--- |
| **`M6.4a` — CSDL Ngành GDĐT Connector** | CSDL Bộ / Sở GDĐT & Hồ sơ học tập suốt đời | Đồng bộ danh mục trường/lớp/nhân sự/học sinh, điểm tổng kết và gói Học bạ số đã ký (`XML + PDF/A`). Chạy **Job Đối soát tự động (Reconciliation)** hàng đêm & cuối mỗi học kỳ: so khớp tổng số HS, tổng số học bạ đã ký tại trường vs số bản ghi CSDL ngành đã tiếp nhận thành công, xuất biên bản chênh lệch = 0 trước khi nghiệm thu kỳ. |
| **`M6.4b` — VNeID Integration Service** | Nền tảng Định danh điện tử VNeID | Thực hiện luồng OIDC/API xác minh định danh cho `M2.2` và đẩy thông tin trạng thái học tập/học bạ được phép chia sẻ theo đúng chuẩn kỹ thuật liên thông Chính phủ. |
| **`M6.4c` — CA Digital Signing Connector** | Nhà cung cấp CA hợp pháp (VGCA, VNPT-CA, Viettel-CA, FPT-CA...) | Tích hợp chuẩn ký số từ xa (**Remote Signing — Cloud CA / NEAC**) và ký qua USB Token/HSM cho con dấu tổ chức nhà trường; kiểm tra hiệu lực chứng thư OCSP/CRL và đóng dấu thời gian TSA cho `M3.3`. |
| **`M6.4d` — Payment & E-Invoice Connector** | Ngân hàng / Trung gian thanh toán (VietQR/Napas) & Hóa đơn ĐT | Sinh mã QR thanh toán động cho từng phiếu thu của `M3.4`, xác thực chữ ký số Webhook báo Có tức thời (chống giả mạo giao dịch), phát hành biên lai/hóa đơn điện tử tự động và chạy **Đối soát sổ phụ ngân hàng T+1** hàng ngày. |

---

## PHẦN 7. LỚP 7 & NỀN HẠ TẦNG — BẢO MẬT XUYÊN SUỐT, TUÂN THỦ PHÁP LÝ & HẠ TẦNG LỚP HỌC

> **Nguyên tắc kiến trúc Lớp 7:** Lớp 7 không nằm ở một tầng đơn lẻ mà là **trụ cột bảo vệ dọc xuyên suốt toàn bộ Lớp 1 → Lớp 6**, đảm bảo hệ thống tuân thủ đầy đủ **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15**, **Luật Trí tuệ nhân tạo 134/2025/QH15** và các tiêu chuẩn an toàn thông tin cấp độ theo quy định Nhà nước.

---

### Module `M7.1` — Quản lý Khóa, Chứng thư & Mã hóa (KMS, TLS & Crypto Service)
- **Tính năng & Tiêu chuẩn bắt buộc:**
  - **Mã hóa đường truyền:** Bắt buộc `TLS 1.2+` (ưu tiên `TLS 1.3`, HSTS) cho toàn bộ truy cập ngoài; bật `mTLS` giữa các dịch vụ lõi nhạy cảm (IdP, Gradebook, Học bạ số, CA Connector).
  - **Mã hóa dữ liệu lưu trữ (`Encryption at Rest`):** Mã hóa toàn bộ ổ đĩa CSDL/Object Storage + **mã hóa mức trường dữ liệu (`Field-level AES-256-GCM`)** cho số định danh cá nhân/CCCD, dữ liệu y tế học sinh, thông tin liên hệ nhạy cảm và khóa kết nối tích hợp.
  - **Quản trị khóa tập trung (KMS / Vault):** Tách khóa dữ liệu (`DEK`) theo từng trường học (`school_id`), bọc dưới khóa chủ (`KEK`) trong KMS/HSM; xoay vòng khóa định kỳ tự động, tuyệt đối không lưu khóa cứng (`hardcoded secret`) trong mã nguồn hay biến môi trường thuần.

---

### Module `M7.2` — Bảo vệ Dữ liệu Trẻ em & Cổng Ẩn danh hóa AI (Child Privacy & PII Gateway)
- **Tuân thủ Luật BVDLCN 91/2025/QH15 & Luật AI 134/2025/QH15:**
  - **F7.2.1 — Sổ Đăng ký Mục đích & Đồng thuận Dữ liệu Trẻ em (`Consent & Purpose Registry`):** Phân loại rõ dữ liệu bắt buộc theo luật giáo dục (hồ sơ học bạ, điểm số) và dữ liệu tiện ích mở rộng cần sự đồng ý của cha mẹ/người giám hộ + trẻ em đủ độ tuổi luật định (như hình ảnh hoạt động ngoại khóa, sinh trắc học tiện ích nếu có).
  - **F7.2.2 — Chính sách Vòng đời & Hạn lưu trữ Tự động (`Data Retention & Minimization`):** Thiết lập thời hạn lưu trữ rõ ràng cho từng nhóm dữ liệu: hồ sơ học bạ lưu trữ theo quy định pháp lý dài hạn; nhật ký camera lớp học, tệp tạm hoặc dữ liệu hội thoại trợ lý AI tự động xóa/ẩn danh hóa hoàn toàn khi hết thời hạn lưu trữ.
  - **F7.2.3 — Cổng Ẩn danh hóa & Khử Định danh trước AI (`PII Redaction & Pseudonymization Proxy`):** Chốt chặn bắt buộc nằm trước mọi lệnh gọi LLM/AI (`M5.1`, `M5.2`, `M5.3`). Tự động quét NER + Regex tiếng Việt để bóc tách hoặc thay thế bằng mã giả tạm thời (`STU_TOKEN_892`, `[REDACTED_PHONE]`, `[REDACTED_ADDRESS]`) đối với họ tên, ngày sinh, mã định danh, địa chỉ, tên phụ huynh và thông tin sức khỏe trước khi dữ liệu chạm tới mô hình AI.

---

### Module `M7.3` — Nhật ký Kiểm toán Bất biến (WORM Immutable Audit Trail)
- **Chủ sở hữu SSoT:** Toàn bộ bằng chứng kiểm toán pháp lý của hệ thống.
- **Thiết kế Bất biến Thực chất (Write-Once-Read-Many):**
  - Ghi vào kho lưu trữ bật chế độ **Object Lock Compliance Mode (S3/MinIO WORM)** kết hợp bảng Append-Only tách quyền riêng mà **ngay cả tài khoản `SUPER_ADMIN` hay `DB Admin` của đơn vị vận hành cũng không có quyền `UPDATE` hoặc `DELETE`**.
  - Mỗi bản ghi nhật ký chứa chuỗi băm liên kết với bản ghi liền trước (`prev_hash` → `curr_hash = SHA256(prev_hash + payload)`) giúp phát hiện tức thời bất kỳ hành vi can thiệp trái phép nào ở tầng vật lý.
- **Danh mục sự kiện bắt buộc ghi WORM 100%:** Đăng nhập/đăng xuất quyền quản trị & lãnh đạo; gán/thu hồi phân quyền; nhập/sửa điểm & mở khóa sổ điểm (`old_value` → `new_value`); cả 4 bước ký số, thu hồi & đính chính học bạ; xem/xuất hàng loạt dữ liệu cá nhân trẻ em; phiên quyết định xử lý cảnh báo AI của giáo viên.

---

### Module `M7.4` — Cổng Kiểm dịch Tệp tải lên, Antivirus & Signed URL
- **Luồng Bảo vệ 4 Bước cho mọi tệp Học liệu (`M4.2`), Bài nộp HS (`M4.1`) & Minh chứng Đơn từ (`M1.4`):**
  1. Tải thẳng từ trình duyệt lên `Quarantine Bucket` tách lập qua Presigned PUT URL có giới hạn dung lượng cứng.
  2. Kiểm tra chữ ký tệp thực tế (`Magic Bytes`), chặn triệt để tệp thực thi trá hình (`.exe`, `.bat`, `.js`, macro độc hại đội lốt `.pdf`/`.docx`).
  3. Quét mã độc tự động qua cụm ClamAV/ICAP cập nhật mẫu hàng ngày và làm sạch metadata nhạy cảm (EXIF GPS trên ảnh học sinh).
  4. Chỉ tệp đạt `CLEAN` mới chuyển sang kho chính thức; mọi lượt xem/tải về đều cấp **Signed URL ngắn hạn (5–15 phút)** sau khi đã qua kiểm tra quyền ABAC (`M2.4`).

---

### Module `M7.5` — Sao lưu, Khôi phục Thảm họa & Giám sát Vận hành (Backup/DR & Observability)
- **Cam kết SLA Khôi phục Thảm họa (Backup & Disaster Recovery):**
  - **CSDL Lõi (SIS `M3.1`, Sổ điểm `M3.2`, Học bạ số `M3.3`, Audit `M7.3`):** `RPO ≤ 15 phút` (WAL Archiving / Point-in-Time Recovery liên tục), `RTO ≤ 2 giờ`; áp dụng quy tắc sao lưu **3-2-1** (ít nhất 1 bản sao mã hóa ngoại tuyến/khác vùng địa lý chống Ransomware).
  - **Kho Học liệu & Video (`M4.2`):** Sao lưu đa vùng Object Storage, `RPO ≤ 24 giờ`, `RTO ≤ 4 giờ`.
  - **Diễn tập bắt buộc:** Tổ chức diễn tập khôi phục dữ liệu từ bản sao lưu sang môi trường Staging định kỳ tối thiểu mỗi quý/lần (trước kỳ thi học kỳ) và lập biên bản nghiệm thu tốc độ khôi phục thực tế.
- **Giám sát Tập trung (Centralized Observability):** Thu thập Metrics (Prometheus/Grafana), Logs tập trung đã che PII (Loki/ELK) và Distributed Tracing (OpenTelemetry); bắn cảnh báo tức thời qua SMS/Telegram/Email trực vận hành khi: tỷ lệ lỗi ký số CA > 1%, hàng đợi DLQ có bản ghi tồn > 15 phút, chứng thư số sắp hết hạn trước 30 ngày, hoặc Edge lớp học mất nhịp tim (`heartbeat`).

---

### Module `M7.6` — Hạ tầng Mạng VLAN, Thiết bị Lớp học Thông minh & Phòng Chức năng Số
- **Vai trò kiến trúc:** Nền tảng vật lý tại trường học đảm bảo băng thông ổn định, an toàn mạng nội bộ và kết nối chuẩn hóa lên Lớp 4 (`M4.4`) và Lớp 3 (`M3.4`).
- **Thiết kế Phân vùng Mạng chuẩn bắt buộc (5 VLAN tách biệt qua Firewall nội bộ):**
  1. `VLAN 10 — Quản trị & Học vụ:` Máy tính Ban Giám hiệu, Văn phòng, Kế toán, Học vụ (bảo mật cao nhất, chặn truy cập từ mạng học sinh/khách).
  2. `VLAN 20 — Giáo viên & Giảng dạy:` Kết nối không dây WPA3-Enterprise / 802.1X riêng cho thiết bị giảng dạy của giáo viên và School Edge Server (`M4.4`).
  3. `VLAN 30 — Phòng máy Khảo thí & Thiết bị Học sinh:` Cô lập giữa các máy trạm (`Client Isolation`) trong giờ thi trực tuyến (`M4.3`), lọc nội dung Web an toàn học đường (DNS/Web Filtering).
  4. `VLAN 40 — Thiết bị IoT Lớp học Thông minh:` Bảng/màn hình tương tác IFP, bộ điều khiển âm thanh, camera lớp học/hành lang (chặn truy cập trực tiếp ra Internet công cộng, chỉ giao tiếp qua Edge Gateway được cấp quyền).
  5. `VLAN 50 — Mạng Khách (Guest Wi-Fi):` Tách biệt hoàn toàn qua Captive Portal giới hạn băng thông, không nhìn thấy bất kỳ tài nguyên nội bộ nào của trường.
- **Tích hợp Không gian Thực hành Số:** Kết nối đồng bộ Phòng máy tính, Phòng Studio sản xuất bài giảng số (đẩy thẳng luồng video thô tốc độ LAN Gigabit vào Edge/LCMS `M4.2`) và Phòng Lab STEM / Robotics / VR / AR (quản lý lịch đặt phòng từ `M3.1` và theo dõi tình trạng thiết bị tại `M3.4`).

---

## PHỤ LỤC: MA TRẬN TỔNG HỢP LUỒNG SỰ KIỆN LIÊN MODULE (CROSS-MODULE EVENT CATALOG)

| Mã Sự kiện (Domain Event) | Module Phát (Publisher) | Module Nhận (Subscribers) | Mục đích & Xử lý lỗi bắt buộc |
| :--- | :--- | :--- | :--- |
| `StudentEnrolledEvent` / `StudentClassChangedEvent` | `M3.1` (Core SIS) | `M2.1` (IdP), `M3.2` (Gradebook), `M3.4` (Tài chính/Y tế), `M4.1` (LMS), `M6.4a` (CSDL ngành) | Tự động tạo tài khoản, thêm vào sổ điểm & lớp LMS, đồng bộ CSDL ngành (có Idempotency + DLQ). |
| `TeachingAssignmentUpdatedEvent` | `M3.1` (Core SIS) | `M2.4` (ABAC), `M3.2` (Gradebook), `M4.1` (LMS), `M4.4` (Smart Classroom) | Cập nhật tức thời quyền nhập điểm đúng lớp/môn và gắn giáo viên vào lớp học số. |
| `MaterialPublishedEvent` | `M4.2` (LCMS) | `M4.1` (LMS), `M4.4` (Edge Cache), `M5.2` (RAG Index), `M5.4` (BI QĐ 4725) | Đưa học liệu đã duyệt 2 cấp vào kho chuẩn, tải trước về Edge LAN và lập chỉ mục trích nguồn cho AI. |
| `ProposedScoreSubmittedEvent` | `M4.3` (Khảo thí) | `M3.2` (Gradebook), `M1.2` (Cổng GV) | Chuyển bảng điểm thi sang hộp chờ GVBM rà soát và xác nhận (tuyệt đối không ghi đè thẳng sổ điểm). |
| `GradebookTermLockedEvent` | `M3.2` (Gradebook) | `M3.3` (Học bạ số), `M5.3` (Early Warning), `M5.4` (BI), `M7.3` (WORM Audit) | Khóa chỉnh sửa điểm học kỳ, kích hoạt sinh gói Học bạ số sẵn sàng cho chuỗi ký 4 chủ thể. |
| `TranscriptIssuedEvent` / `TranscriptAmendedEvent` | `M3.3` (Học bạ số) | `M6.4a` (CSDL ngành), `M6.4b` (VNeID), `M1.4` (Cổng PH), `M7.3` (WORM Audit) | Phát hành học bạ đã đóng dấu số trường + TSA, đồng bộ liên thông và mở tra cứu cho phụ huynh. |
| `AttendanceRecordedEvent` | `M4.4` (Lớp thông minh) | `M3.1` (SIS), `M1.4` (Cổng PH), `M5.3` (Early Warning) | Báo chuyên cần đầu giờ cho GVCN/Phụ huynh và cập nhật chỉ báo nghỉ học kéo dài. |
| `EarlyWarningConfirmedByTeacherEvent` | `M5.3` (Early Warning) | `M1.2` (Cổng GV), `M4.1` (LMS), `M1.4` (Cổng PH), `M7.3` (WORM Audit) | Chỉ phát đi sau khi GV đã kiểm duyệt căn cứ AI; kích hoạt giao bài bổ trợ hoặc lịch trao đổi PH. |
