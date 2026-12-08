# Hệ thống Trường học số & Lớp học thông minh (v4.0 — 7 Lớp, 31 Modules)

Hệ thống phần mềm Full-stack được xây dựng bám sát 100% tài liệu kiến trúc chuẩn trong thư mục dự án:
- `Tai_lieu_Chuan_Kien_truc_va_Chuc_nang_v3_Gon_Dep.docx`
- `Dac_ta_Chi_tiet_Tung_Module_v4.md` & `Tai_lieu_Dac_ta_Chi_tiet_Tung_Module_v4.docx`

## 1. Cấu trúc Mã nguồn 7 Lớp & Cloud Supabase PostgreSQL

```text
├── supabase/
│   ├── config.toml                                             # Cấu hình chuẩn Supabase CLI
│   ├── functions/edu-rls-bridge/index.ts                       # Edge Function HMAC-SHA256 thực thi cứng FORCE RLS trên Cloud
│   ├── migrations/20261204000001_init_7layers_31modules_rls.sql # Lược đồ 41 bảng (31 modules) + FORCE RLS + Triggers WORM/Học bạ
│   └── seed.sql                                                # Dữ liệu mẫu 2 trường phổ thông Việt Nam (CVA & Nguyễn Du)
├── backend/
│   └── src/
│       ├── config/supabase.ts                                  # Adapter 3 chế độ: Cloud Direct PG / Cloud Edge RLS / Offline PGlite
│       ├── types/supabase-database.types.ts                    # Kiểu TypeScript sinh trực tiếp từ Cloud Supabase PostgreSQL 17
│       ├── layers/
│       │   ├── layer1-portals/                                 # M1.1 BGH, M1.2 GV, M1.3 HS, M1.4 PH/DVC, M1.5 Admin
│       │   ├── layer2-identity-gateway/                        # M2.1 IdP SSO/MFA, M2.2 VNeID, M2.3 Gateway, M2.4 RBAC/ABAC
│       │   ├── layer3-core-sis/                                # M3.1 SIS, M3.2 Sổ điểm TT22, M3.3 Học bạ 4 bước, M3.4 VietQR/Y tế
│       │   ├── layer4-education/                               # M4.1 LMS, M4.2 LCMS 2 cấp, M4.3 Khảo thí, M4.4 Edge Offline LAN
│       │   ├── layer5-governed-ai-bi/                          # M5.1 Sandbox QĐ3439, M5.2 Socratic RAG, M5.3 EWS, M5.4 BI 6 rõ
│       │   ├── layer6-data-integration/                        # M6.1 Master Data, M6.2 RLS, M6.3 Outbox/DLQ, M6.4 4 Connectors
│       │   └── layer7-security-compliance/                     # M7.1 KMS, M7.2 PII Luật 91, M7.3 WORM, M7.4 AV, M7.5 DR, M7.6 VLAN
│       └── tests/verify_31_modules.ts                          # Bộ kiểm thử tự động End-to-End 8 kịch bản xuyên 31 modules
└── frontend/                                                   # React 19 + TypeScript + Vite + Tailwind CSS v4 (5 Cổng người dùng)
```

## 2. Kết nối Live Cloud Supabase (`truong-hoc-so-thong-minh`)

Dự án đã được triển khai trực tiếp trên **Cloud Supabase (`ap-southeast-1` — Singapore)**:
- **Project Ref:** `mlmflfjuhlyqmaukfbpo`
- **Project URL:** `https://mlmflfjuhlyqmaukfbpo.supabase.co`
- **Dashboard:** `https://supabase.com/dashboard/project/mlmflfjuhlyqmaukfbpo`
- **Chế độ kết nối tự động (`backend/src/config/supabase.ts`):**
  1. `CLOUD_SUPABASE_PG`: Khi có `SUPABASE_DB_URL` (kết nối trực tiếp qua `pg.Pool`).
  2. `CLOUD_SUPABASE_EDGE_RLS` *(mặc định hiện tại)*: Kết nối trực tiếp vào Cloud Supabase PostgreSQL 17 qua Edge Function `edu-rls-bridge` ký xác thực `HMAC-SHA256`, thực thi cứng `SET LOCAL ROLE app_tenant_user` và `FORCE ROW LEVEL SECURITY` theo `school_id` trong từng transaction.
  3. `EMBEDDED_SUPABASE_PGLITE`: Dự phòng offline cục bộ khi không cấu hình biến Cloud.

## 3. Lệnh Vận hành & Kiểm thử

```powershell
# 1. Cài đặt dependencies cho cả Backend và Frontend
npm.cmd install

# 2. Chạy bộ kiểm thử tự động 8 kịch bản pháp lý & bảo mật trực tiếp trên Cloud Supabase
npm.cmd run test:e2e

# 3. Build kiểm tra TypeScript & Production bundle
npm.cmd run build

# 4. Khởi chạy đồng thời Backend (http://localhost:4000) và Giao diện Web (http://localhost:5173)
npm.cmd run dev
```
