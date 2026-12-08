# Tái cấu trúc Chức năng & Sơ đồ Kiến trúc Hệ thống
**Hệ thống Trường học số & Lớp học thông minh**

Tài liệu này rà soát **Phần 2 (Kiến trúc 4 tầng)** và **Phần 3 (Đặc tả chức năng chi tiết)** trong `Tài liệu bàn giao hệ thống Trường học số & Lớp học thông minh.pdf`, sau đó tổ chức lại thành **cấu trúc 6 khối chuẩn hóa** (4 tầng nghiệp vụ/kỹ thuật + 1 lớp trải nghiệm đa vai trò + 1 trụ cột bảo mật xuyên suốt) kèm bộ 4 sơ đồ Mermaid.

---

## 1. Đánh giá nhanh & Điểm cần tái cấu trúc từ bản gốc

| Vấn đề ở cấu trúc gốc (Mục 3) | Hướng tái cấu trúc mới |
| :--- | :--- |
| **Gộp ngang hàng phân hệ nghiệp vụ với nền tảng xuyên suốt:** Mục 3.4 (*An toàn thông tin, Bảo mật & Liên thông*) đang đặt ngang hàng với 3.1, 3.2, 3.3. | Tách thành **Khối E (Dữ liệu chuẩn hóa & Liên thông)** ở tầng nền và **Khối F (An toàn thông tin, Bảo mật & Tuân thủ AI)** làm trụ cột dọc xuyên suốt toàn bộ hệ thống. |
| **Nhét Cổng tương tác người dùng vào lõi quản trị:** *Cổng dịch vụ công & phụ huynh – học sinh* nằm trong 3.1 (SIS/ERP), dù phụ huynh & học sinh tương tác với cả LMS, khảo thí và AI. | Tách thành **Khối A (Kênh tương tác & Cổng người dùng đa vai trò)** gồm 4 cổng: BGH, Giáo viên, Học sinh, Phụ huynh & DVC. |
| **Gộp chung AI dạy-học với BI điều hành:** Mục 3.3 gộp *Sandbox AI / Trợ lý số* cùng *Dashboard 6 rõ & Cảnh báo sớm*. | Tách rõ **2 nhánh trong Khối D**: (1) *AI dạy-học có kiểm soát* (tuân thủ QĐ 3439 & Luật AI 134/2025) và (2) *Phân tích dữ liệu & Điều hành thông minh* (Early Warning, Dashboard "6 rõ", QĐ 4725). |
| **Chưa thể hiện luồng dữ liệu khép kín giữa các phân hệ:** Sổ điểm, khảo thí, ký số học bạ, thiết bị lớp học và ẩn danh hóa AI còn rời rạc. | Bổ sung **Sơ đồ luồng dữ liệu cốt lõi** thể hiện nguyên tắc *"cập nhật một lần, sử dụng nhiều lần"* và chốt chặn ẩn danh hóa PII trước khi đưa vào AI. |

---

## 2. Sơ đồ 1: Kiến trúc Tổng thể & Bản đồ 6 Khối Chức năng

```mermaid
flowchart TB
    subgraph KH_A["KHỐI A — KÊNH TƯƠNG TÁC & CỔNG NGƯỜI DÙNG (EXPERIENCE LAYER)"]
        direction LR
        A1["Cổng Ban Giám hiệu (Executive)"]
        A2["Cổng Giáo viên (Workspace)"]
        A3["Cổng Học sinh (Learning)"]
        A4["Cổng Phụ huynh & Dịch vụ công"]
    end

    subgraph CORE["TẦNG NGHIỆP VỤ TRƯỜNG HỌC SỐ & AI (APPLICATION & INTELLIGENCE)"]
        direction LR
        subgraph KH_B["KHỐI B — QUẢN TRỊ & HỒ SƠ SỐ (SIS / ERP)"]
            B1["B1. Hồ sơ người học & Nhân sự"]
            B2["B2. Sổ điểm & Học bạ số ký số"]
            B3["B3. Tài chính, CSVC & Y tế"]
        end

        subgraph KH_C["KHỐI C — DẠY HỌC SỐ & LỚP THÔNG MINH (LMS / LCMS)"]
            C1["C1. Lớp học Blended / Hybrid"]
            C2["C2. Kho học liệu số & Thẩm định"]
            C3["C3. Khảo thí & Đánh giá trực tuyến"]
            C4["C4. Điều khiển Lớp học thông minh"]
        end

        subgraph KH_D["KHỐI D — AI CÓ KIỂM SOÁT & PHÂN TÍCH (AI & BI)"]
            D1["D1. Giáo dục AI & Sandbox theo cấp học"]
            D2["D2. Trợ lý số GV/HS (có Guardrails)"]
            D3["D3. Phân tích học tập & Cảnh báo sớm"]
            D4["D4. Dashboard Điều hành 6 rõ & CĐS"]
        end
    end

    subgraph KH_E["KHỐI E — DỮ LIỆU CHUẨN HÓA, ĐỊNH DANH & LIÊN THÔNG (DATA & INTEGRATION)"]
        direction LR
        E1["E1. Master Data chuẩn (Đúng-Đủ-Sạch-Sống)"]
        E2["E2. Định danh thống nhất & SSO / VNeID"]
        E3["E3. Cổng API & Hàng đợi đồng bộ"]
    end

    subgraph KH_F["KHỐI F — TRỤ CỘT XUYÊN SUỐT: AN TOÀN THÔNG TIN, BẢO MẬT & TUÂN THỦ AI"]
        direction LR
        F1["F1. RBAC / ABAC & Mã hóa TLS 1.2+"]
        F2["F2. Bảo vệ PII & Ẩn danh hóa dữ liệu AI"]
        F3["F3. Audit Log bất biến & Backup / DR"]
    end

    subgraph INFRA["TẦNG HẠ TẦNG & THIẾT BỊ LỚP HỌC THÔNG MINH (INFRASTRUCTURE & IoT)"]
        direction LR
        I1["LAN / Wi-Fi phân vùng VLAN"]
        I2["Màn hình / Bảng tương tác, Camera, Âm thanh"]
        I3["Phòng máy, Studio học liệu, Lab STEM / VR / AR"]
    end

    subgraph EXT["HỆ THỐNG LIÊN THÔNG BÊN NGOÀI"]
        direction LR
        X1["CSDL ngành GDĐT & Hồ sơ học tập suốt đời"]
        X2["Định danh điện tử VNeID"]
        X3["Cổng DVC, Thanh toán & Dịch vụ Ký số CA"]
    end

    KH_A --> CORE
    CORE --> KH_E
    C4 -.-> INFRA
    B3 -.-> INFRA
    KH_F -.-> KH_A
    KH_F -.-> CORE
    KH_F -.-> KH_E
    E3 <--> EXT
```

---

## 3. Sơ đồ 2: Cây Cấu trúc Chức năng Chi tiết (Functional Breakdown)

```mermaid
flowchart LR
    ROOT["HỆ THỐNG TRƯỜNG HỌC SỐ & LỚP HỌC THÔNG MINH"]

    ROOT --> A["Khối A: Cổng tương tác đa vai trò"]
    A --> A1["Tuyển sinh, nhập học & đơn từ trực tuyến"]
    A --> A2["Tra cứu kết quả học tập, rèn luyện & thông báo 2 chiều"]
    A --> A3["Thanh toán trực tuyến khoản thu không tiền mặt"]

    ROOT --> B["Khối B: Quản trị nhà trường & Hồ sơ số"]
    B --> B1["Quản lý vòng đời hồ sơ HS, GV, CBQL"]
    B --> B2["Phân công chuyên môn, TKB, lịch báo giảng, đánh giá chuẩn NN"]
    B --> B3["Sổ điểm điện tử & Học bạ số ký số (duyệt đa cấp, khóa phiên bản)"]
    B --> B4["Tài chính, hóa đơn điện tử, sổ tài sản thiết bị, bảo trì & y tế"]

    ROOT --> C["Khối C: Dạy học số & Lớp học thông minh"]
    C --> C1["Lớp học ảo Blended/Hybrid, giao-nộp-chấm bài, phản hồi cá nhân hóa"]
    C --> C2["Kho học liệu số, Studio, mô phỏng STEM/VR/AR & quy trình thẩm định"]
    C --> C3["Khảo thí trực tuyến, ngân hàng câu hỏi ma trận năng lực, chống gian lận"]
    C --> C4["Điều khiển lớp thông minh: chia sẻ màn hình, bảng tương tác, ghi hình, điểm danh"]

    ROOT --> D["Khối D: AI có kiểm soát & Phân tích điều hành"]
    D --> D1["Sandbox & học liệu thực hành AI theo cấp học (Khung QĐ 3439)"]
    D --> D2["Trợ lý số GV (soạn bài/đề) & HS (gợi mở từng bước, lọc an toàn)"]
    D --> D3["Phân tích học tập & Cảnh báo sớm (hổng kiến thức, nghỉ học kéo dài)"]
    D --> D4["Dashboard điều hành 6 rõ, tỷ lệ ký số, trạng thái thiết bị & bộ chỉ số CĐS"]

    ROOT --> E["Khối E: Dữ liệu chuẩn hóa & Liên thông"]
    E --> E1["Master Data dùng chung (HS, GV, lớp, môn, thiết bị)"]
    E --> E2["Mã định danh thống nhất & SSO tích hợp VNeID"]
    E --> E3["API chuẩn hóa, hàng đợi đồng bộ & đối soát lỗi với CSDL ngành / DVC"]

    ROOT --> F["Khối F: An toàn thông tin & Tuân thủ pháp lý"]
    F --> F1["Phân quyền RBAC + ABAC, mã hóa đường truyền (TLS 1.2+) & lưu trữ"]
    F --> F2["Ẩn danh hóa dữ liệu cá nhân (PII) trước khi vào AI / Analytics"]
    F --> F3["Nhật ký kiểm toán bất biến (Immutable Audit Trail) & Backup / DR"]
```

---

## 4. Cấu trúc Chức năng Chi tiết (Bản chuẩn hóa để bàn giao Dev/Product)

### Khối A — Kênh tương tác & Cổng người dùng (Multi-Role Portals)
*Tách biệt giao diện và trải nghiệm theo đúng vai trò, loại bỏ nhập liệu lặp lại.*
- **A1. Cổng Ban Giám hiệu:** Dashboard điều hành "6 rõ", phê duyệt học liệu, ký số tổ chức học bạ số, giám sát chỉ số CĐS (QĐ 4725).
- **A2. Cổng Giáo viên:** Lịch báo giảng/TKB, quản lý lớp học ảo & lớp thông minh, nhập/duyệt sổ điểm, sử dụng trợ lý số soạn bài, nhận cảnh báo sớm học sinh.
- **A3. Cổng Học sinh:** Học trực tuyến/kết hợp, làm bài tập & thi trực tuyến, thực hành AI Sandbox, sử dụng trợ lý gợi mở, xem hồ sơ học tập.
- **A4. Cổng Phụ huynh & Dịch vụ công:** Tuyển sinh/nhập học trực tuyến, gửi đơn xin nghỉ phép, tra cứu điểm/rèn luyện/chuyên cần, nhận thông báo hai chiều, thanh toán học phí trực tuyến.

### Khối B — Phân hệ Quản trị Nhà trường & Hồ sơ số pháp lý (Core SIS / ERP)
- **B1. Quản lý Hồ sơ người học & Nhân sự:** Quản lý vòng đời hồ sơ HS/GV/CBQL; phân công chuyên môn, lịch báo giảng, thời khóa biểu; theo dõi bồi dưỡng năng lực số/AI và đánh giá chuẩn nghề nghiệp.
- **B2. Sổ điểm điện tử & Học bạ số ký số:** Khởi tạo điểm từ dữ liệu chuẩn (và nhận điểm tự động từ Khảo thí C3); quy trình phê duyệt nhiều cấp; ký số cá nhân & tổ chức hợp lệ; khóa phiên bản sau ký số; lưu vết lịch sử bất biến (*Immutable Audit Trail*); đồng bộ CSDL ngành & hồ sơ học tập suốt đời.
- **B3. Quản lý Tài chính, Cơ sở vật chất & Y tế học đường:** Quản lý khoản thu, hóa đơn/biên lai điện tử; sổ tài sản thiết bị lớp học thông minh & phòng Lab; quản lý lịch bảo trì thiết bị; hồ sơ y tế học đường cơ bản.

### Khối C — Phân hệ Dạy học số & Lớp học thông minh (LMS / LCMS & Smart Classroom)
- **C1. Quản lý lớp học trực tuyến & kết hợp (Blended/Hybrid):** Lớp học ảo, giao/nộp/chấm bài tập, phản hồi cá nhân hóa, diễn đàn hỏi-đáp, theo dõi tiến độ học tập theo từng học sinh.
- **C2. Kho học liệu số & Quy trình thẩm định:** Quản lý bài giảng điện tử, giáo án số, video từ phòng Studio, mô phỏng thí nghiệm/STEM/VR/AR; luồng kiểm duyệt 2 cấp (*Tổ chuyên môn thẩm định → Ban Giám hiệu phê duyệt*).
- **C3. Khảo thí & Kiểm tra đánh giá trực tuyến:** Ngân hàng câu hỏi gắn ma trận năng lực/mức độ nhận thức; tổ chức kiểm tra trên phòng máy hoặc thiết bị quản lý; cơ chế giám sát/chống gian lận cơ bản; đồng bộ điểm tự động sang B2.
- **C4. Điều khiển & Tương tác Lớp học thông minh:** Chia sẻ màn hình đa thiết bị không dây, điều khiển bảng tương tác, ghi hình buổi học theo phân quyền, điểm danh nhanh, tương tác tức thời trên lớp (khảo sát nhanh, bảng nhóm).

### Khối D — Phân hệ AI có kiểm soát & Phân tích Điều hành (Governed AI & BI)
- **D1. Học liệu & Sandbox thực hành AI theo cấp học:** Môi trường thực hành AI an toàn bám sát khung giáo dục AI của Bộ GDĐT (QĐ 3439): tư duy lấy con người làm trung tâm, đạo đức AI, kỹ thuật/ứng dụng và thiết kế giải pháp.
- **D2. Trợ lý số cho Giáo viên & Học sinh:** Hỗ trợ GV soạn kịch bản hoạt động, tạo câu hỏi/đề luyện tập; hỗ trợ HS gợi mở từng bước và giải thích khái niệm (*không làm hộ bài hoàn toàn*); bắt buộc có bộ lọc kiểm duyệt nội dung và trích dẫn/kiểm chứng nguồn.
- **D3. Phân tích học tập & Cảnh báo sớm (Early Warning):** Tổng hợp dữ liệu chuyên cần, điểm số, mức độ hoàn thành nhiệm vụ để phát hiện sớm học sinh có nguy cơ hổng kiến thức hoặc nghỉ học kéo dài, gửi cảnh báo cho GVCN/GVBM.
- **D4. Dashboard Điều hành "6 rõ" & Bộ chỉ số CĐS:** Trực quan hóa mức độ khai thác nền tảng, tỷ lệ ký số học bạ số, tình trạng thiết bị lớp học thông minh và tiến độ đầu việc theo tiêu chí *rõ người, rõ việc, rõ thời gian, rõ trách nhiệm, rõ sản phẩm, rõ thẩm quyền*.

### Khối E — Nền tảng Dữ liệu chuẩn hóa, Định danh & Liên thông
- **E1. Master Data chuẩn hóa:** Quản trị danh mục lõi (học sinh, giáo viên, lớp học, môn học, thiết bị) theo nguyên tắc *"đúng, đủ, sạch, sống, thống nhất, dùng chung"* và *"cập nhật một lần, sử dụng nhiều lần"*.
- **E2. Định danh thống nhất & SSO:** Đăng nhập một lần toàn trường, gắn mã định danh thống nhất và tích hợp định danh điện tử VNeID.
- **E3. Cổng tích hợp API & Đồng bộ liên thông:** API chuẩn hóa kèm cơ chế hàng đợi đồng bộ (*message queue*) và đối soát lỗi khi kết nối CSDL ngành GDĐT, VNeID, Cổng DVC, cổng thanh toán và nhà cung cấp ký số.

### Khối F — Trụ cột Xuyên suốt: An toàn thông tin, Bảo mật & Tuân thủ pháp lý
- **F1. Kiểm soát truy cập & Mã hóa:** Phân quyền theo vai trò kết hợp thuộc tính (*RBAC + ABAC*), mã hóa truyền tải (*TLS 1.2+*) và mã hóa dữ liệu lưu trữ (*Encryption at rest*).
- **F2. Bảo vệ dữ liệu cá nhân & Cổng kiểm soát AI:** Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Luật AI 134/2025/QH15; bắt buộc ẩn danh hóa dữ liệu nhạy cảm (*PII Anonymization*) trước khi đưa vào phân tích hoặc gửi ra mô hình AI bên ngoài.
- **F3. Nhật ký kiểm toán & Phục hồi sự cố (Backup/DR):** Ghi nhận đầy đủ nhật ký đăng nhập, sửa điểm, ký số, xuất và truy vấn dữ liệu cá nhân; thiết lập sao lưu định kỳ và quy trình khôi phục sau sự cố.

---

## 5. Sơ đồ 3: Luồng Dữ liệu Nghiệp vụ Cốt lõi (End-to-End Flows)

```mermaid
flowchart LR
    subgraph FLOW1["1. LUỒNG HỌC VỤ & HỌC BẠ SỐ PHÁP LÝ"]
        direction LR
        P1["Khảo thí trực tuyến (C3)"] --> P2["Sổ điểm điện tử (B2)"]
        P2 --> P3["Duyệt đa cấp & Ký số CA (B2)"]
        P3 --> P4["Khóa phiên bản & Audit Log (F3)"]
        P4 --> P5["Hàng đợi đồng bộ API (E3)"]
        P5 --> P6["CSDL ngành GDĐT & VNeID"]
    end

    subgraph FLOW2["2. LUỒNG HỌC LIỆU SỐ THẨM ĐỊNH"]
        direction LR
        L1["GV / Studio tạo bài giảng, STEM/VR"] --> L2["Thẩm định Tổ chuyên môn (C2)"]
        L2 --> L3["Phê duyệt Ban Giám hiệu (A1)"]
        L3 --> L4["Kho học liệu số chuẩn (C2)"]
        L4 --> L5["Lớp ảo (C1) & Lớp thông minh (C4)"]
    end

    subgraph FLOW3["3. LUỒNG DỮ LIỆU AI & CẢNH BÁO SỚM AN TOÀN"]
        direction LR
        M1["Chuyên cần (C4) + Điểm số (B2) + Tiến độ (C1)"] --> M2["Cổng ẩn danh hóa PII (F2)"]
        M2 --> M3["Phân tích Early Warning (D3)"]
        M2 --> M4["Trợ lý AI có Guardrails (D2)"]
        M3 --> M5["Cảnh báo GVCN (A2) & Dashboard 6 rõ (D4)"]
    end
```

---

## 6. Sơ đồ 4: Bản đồ Triển khai Chức năng theo Lộ trình 3 Giai đoạn

```mermaid
flowchart LR
    subgraph GD1["GIAI ĐOẠN 1 (0–3 THÁNG): NỀN DỮ LIỆU & LÕI QUẢN TRỊ"]
        G1A["E1-E3: Master Data, SSO, API đồng bộ cơ bản"]
        G1B["F1, F3: RBAC/ABAC & Audit Log"]
        G1C["B1-B2: SIS cơ bản, Sổ điểm & Học bạ số ký số"]
        G1D["A4: Cổng Phụ huynh cơ bản"]
    end

    subgraph GD2["GIAI ĐOẠN 2 (3–6 THÁNG): DẠY HỌC SỐ & LỚP THÔNG MINH"]
        G2A["C1-C2: LMS/LCMS & Kho học liệu có thẩm định"]
        G2B["C3: Khảo thí trực tuyến & Ngân hàng câu hỏi"]
        G2C["C4: Điều khiển & tương tác Lớp học thông minh"]
        G2D["A2-A3, B3: Cổng GV/HS & Quản lý tài sản thiết bị"]
    end

    subgraph GD3["GIAI ĐOẠN 3 (6–12+ THÁNG): AI CÓ KIỂM SOÁT, LAB & MỞ RỘNG"]
        G3A["F2: Cổng ẩn danh hóa PII & Bộ quy tắc an toàn AI"]
        G3B["D1-D2: Sandbox AI theo cấp học & Trợ lý số GV/HS"]
        G3C["D3-D4, A1: Early Warning & Dashboard 6 rõ / QĐ 4725"]
        G3D["C2-Ext: Tích hợp Lab mô phỏng STEM / VR / AR & Tối ưu tải"]
    end

    GD1 --> GD2 --> GD3
```
