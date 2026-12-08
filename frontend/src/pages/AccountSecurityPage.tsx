import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ShieldCheck, Building2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PageHeader, SectionCard, StatusBadge, formatRoleName } from "../components/ui/SharedUi";

export function AccountSecurityPage({ notify }: { notify: (msg: string, isError?: boolean) => void }) {
  const { claims, profile, vneidVerified, signOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [directRlsSchools, setDirectRlsSchools] = useState<any[]>([]);
  const [citizenNumber, setCitizenNumber] = useState("001085019923");
  const [verifyingVneid, setVerifyingVneid] = useState(false);

  const handleSignOutCurrent = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    supabase
      .from("schools")
      .select("school_id, school_name, moet_school_code, school_level")
      .then(({ data }) => {
        if (data) setDirectRlsSchools(data);
      });
  }, [profile?.school_id]);

  const handleVneidVerify = async (e: React.FormEvent, simulateBusy = false) => {
    e.preventDefault();
    setVerifyingVneid(true);
    try {
      const r = await api.request("/identity/vneid/verify", {
        method: "POST",
        body: JSON.stringify({ citizenNumber, simulateBusy }),
      });
      await refreshProfile();
      notify(r.fallbackNote);
    } catch (err: any) {
      notify(err.message, true);
    } finally {
      setVerifyingVneid(false);
    }
  };

  if (!profile || !claims) return null;

  return (
    <div>
      <PageHeader
        title="Hồ sơ cá nhân & Định danh số"
        description="Quản lý thông tin phiên đăng nhập hiện tại, kiểm tra cô lập dữ liệu đơn vị và liên kết định danh VNeID mức 2."
        actions={
          <div className="p-1.5 rounded-xl bg-[#FEF2F2] border-2 border-[#FCA5A5]">
            <button
              type="button"
              onClick={handleSignOutCurrent}
              className="px-4 py-2 rounded-lg border-2 border-[#F87171] bg-white hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white text-[#B91C1C] text-xs font-bold cursor-pointer"
            >
              Đăng xuất phiên hiện tại
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <SectionCard
            title="Thông tin tài khoản đang làm việc"
            subtitle="Xác thực bằng chữ ký số bất đối xứng ES256 trên Cloud Supabase"
            moduleTag="M2.1"
          >
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <dt className="text-xs text-slate-500">Họ và tên</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{profile.full_name}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <dt className="text-xs text-slate-500">Vai trò công tác</dt>
                <dd className="mt-1">
                  <StatusBadge code="OPEN" customLabel={formatRoleName(profile.primary_role)} />
                </dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <dt className="text-xs text-slate-500">Đơn vị trường học</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{profile.school_name}</dd>
                <dd className="text-xs font-mono text-slate-500 mt-0.5">{profile.moet_school_code}</dd>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <dt className="text-xs text-slate-500">Email &amp; Mức xác thực</dt>
                <dd className="font-mono text-xs text-slate-900 mt-0.5">{profile.email}</dd>
                <dd className="text-xs text-slate-500 mt-0.5">Mức bảo mật: {(claims.aal || "aal1").toUpperCase()}</dd>
              </div>
            </dl>

            <div className="mt-4 p-4 rounded-lg bg-[#E0F2FE]/60 border border-[#BAE6FD] text-sm">
              <div className="font-medium text-[#0284C7] flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                Kiểm chứng cô lập dữ liệu trực tiếp từ trình duyệt
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Khi truy vấn bảng trường học không kèm điều kiện lọc, chính sách bảo mật mức dòng (RLS) trên PostgreSQL
                chỉ trả về đúng <strong>{directRlsSchools.length} đơn vị</strong> thuộc quyền của bạn:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {directRlsSchools.map((s) => (
                  <span
                    key={s.school_id}
                    className="px-2.5 py-1 rounded bg-white border border-[#BAE6FD] text-xs font-medium text-slate-800"
                  >
                    {s.school_name} ({s.moet_school_code})
                  </span>
                ))}
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title="Liên kết công dân số VNeID"
            subtitle="Số định danh được mã hóa riêng theo khóa từng trường trước khi lưu"
            moduleTag="M2.2"
          >
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-sm mb-4">
              <span className="text-slate-600">Trạng thái hiện tại:</span>
              {vneidVerified ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#065F46] text-xs">
                  <CheckCircle2 className="w-4 h-4" /> Đã xác minh mức 2
                </span>
              ) : (
                <StatusBadge code="PENDING" customLabel="Chưa liên kết" />
              )}
            </div>

            <form onSubmit={(e) => handleVneidVerify(e, false)} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Số định danh cá nhân (12 chữ số)
                </label>
                <input
                  type="text"
                  required
                  pattern="[0-9]{12}"
                  value={citizenNumber}
                  onChange={(e) => setCitizenNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                />
              </div>
              <div className="p-2.5 rounded-xl bg-[#EEF7FF] border-2 border-[#93C5FD] space-y-2">
                <button
                  type="submit"
                  disabled={verifyingVneid}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2584DB] hover:bg-[#1B70C0] border-2 border-[#1B70C0] text-white text-sm font-bold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {verifyingVneid ? "Đang xác minh..." : "Xác minh VNeID mức 2"}
                </button>
                <button
                  type="button"
                  disabled={verifyingVneid}
                  onClick={(e) => handleVneidVerify(e, true)}
                  className="w-full py-2 px-4 rounded-lg border-2 border-[#3898EC] bg-white hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Kiểm thử dự phòng khi cổng VNeID bận (Graceful Fallback)
                </button>
              </div>
            </form>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
