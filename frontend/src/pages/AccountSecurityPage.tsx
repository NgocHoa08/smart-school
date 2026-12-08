import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, Building2, CheckCircle2, GraduationCap, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { PageHeader, SectionCard, StatusBadge, formatRoleName } from "../components/ui/SharedUi";

export function AccountSecurityPage({
  notify,
  sisData,
}: {
  notify: (msg: string, isError?: boolean) => void;
  sisData?: any;
}) {
  const { claims, profile, vneidVerified, signOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [directRlsSchools, setDirectRlsSchools] = useState<any[]>([]);
  const [citizenNumber, setCitizenNumber] = useState("001085019923");
  const [verifyingVneid, setVerifyingVneid] = useState(false);
  const [studentRecords, setStudentRecords] = useState<any[]>(() =>
    Array.isArray(sisData?.students) ? sisData.students : []
  );
  const [loadingStudentProfile, setLoadingStudentProfile] = useState(false);

  const isStudentOrParent =
    profile?.primary_role === "STUDENT" || profile?.primary_role === "PARENT";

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

  useEffect(() => {
    if (!profile?.sub || !isStudentOrParent) {
      setStudentRecords([]);
      return;
    }
    if (Array.isArray(sisData?.students) && sisData.students.length > 0) {
      setStudentRecords(sisData.students);
      setLoadingStudentProfile(false);
      return;
    }
    let cancelled = false;
    setLoadingStudentProfile(true);
    api
      .request("/sis/overview")
      .then((res: any) => {
        if (!cancelled) {
          setStudentRecords(Array.isArray(res?.students) ? res.students : []);
        }
      })
      .catch(() => {
        if (!cancelled) setStudentRecords([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingStudentProfile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.sub, isStudentOrParent, sisData?.students]);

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
        description={
          isStudentOrParent
            ? "Thông tin hồ sơ học sinh, gia đình (Bố · Mẹ), phiên đăng nhập hiện tại và liên kết định danh VNeID mức 2."
            : "Quản lý thông tin phiên đăng nhập hiện tại, kiểm tra cô lập dữ liệu đơn vị và liên kết định danh VNeID mức 2."
        }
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

      {isStudentOrParent && (
        <div className="mb-6">
          <SectionCard
            title={
              profile.primary_role === "STUDENT"
                ? "Hồ sơ Học sinh & Thông tin Gia đình (Bố · Mẹ)"
                : "Hồ sơ Con em & Thông tin Gia đình (Bố · Mẹ)"
            }
            subtitle="Dữ liệu hồ sơ gốc (SSoT SIS) đồng bộ mã định danh Bộ GDĐT, lớp theo học, giáo viên chủ nhiệm và thông tin Bố · Mẹ"
            moduleTag="M3.1 · Hồ sơ SIS"
          >
            {loadingStudentProfile ? (
              <div className="text-sm text-slate-500">Đang tải hồ sơ học sinh và thông tin gia đình...</div>
            ) : studentRecords.length === 0 ? (
              <div className="text-sm text-slate-500">
                Chưa tìm thấy hồ sơ học sinh liên kết trực tiếp với tài khoản hiện tại.
              </div>
            ) : (
              <div className="space-y-6">
                {studentRecords.map((st: any) => (
                  <div key={st.student_id} className="space-y-4">
                    <div className="p-4 rounded-2xl bg-[#EEF7FF] border-2 border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-[#2584DB] text-white flex items-center justify-center shrink-0">
                          <GraduationCap className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-slate-900">{st.full_name}</span>
                            {st.class_name && (
                              <span className="px-2.5 py-0.5 rounded-md bg-white text-[#0284C7] border border-[#7DD3FC] text-xs font-bold">
                                Lớp {st.class_name}
                              </span>
                            )}
                            <StatusBadge code="ACTIVE" customLabel="Đang theo học chính khóa" />
                          </div>
                          <div className="text-xs font-mono text-slate-600 mt-0.5">
                            Mã Bộ GDĐT: <strong>{st.moet_student_code}</strong>
                            {st.room_code ? ` · Phòng học: ${st.room_code}` : ""}
                          </div>
                        </div>
                      </div>
                      {Number(st.policy_exemption_pct || 0) > 0 && (
                        <StatusBadge code="APPROVED" customLabel={`Miễn giảm CS ${st.policy_exemption_pct}%`} />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-xs text-slate-500">Ngày sinh &amp; Giới tính</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          <span className="font-mono">{String(st.date_of_birth || "").slice(0, 10) || "—"}</span> ·{" "}
                          {st.gender || "—"}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-xs text-slate-500">Lớp &amp; Giáo viên chủ nhiệm</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {st.homeroom_teacher_name || "Đang cập nhật GVCN"}
                        </div>
                        {st.homeroom_teacher_email && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">{st.homeroom_teacher_email}</div>
                        )}
                      </div>
                      <div className="sm:col-span-2 p-3 rounded-xl bg-[#F8FBFF] border border-[#BAE6FD] flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs text-slate-500">Địa chỉ thường trú gia đình</div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {st.family_address || "Đang cập nhật địa chỉ gia đình"}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Khối Thông tin Bố & Mẹ song song */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-[#F0F9FF] border-2 border-[#7DD3FC] space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#BAE6FD]">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#2584DB] text-white text-xs font-bold">
                            Thông tin Bố
                          </span>
                          <span className="text-[11px] font-medium text-[#0369A1]">Cha / Phụ huynh</span>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Họ và tên Bố</div>
                          <div className="text-sm font-bold text-slate-900 mt-0.5">
                            {st.father_full_name || "Chưa cập nhật"}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 text-xs pt-1">
                          <div className="flex items-center gap-2 text-slate-700">
                            <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                            <span>Số điện thoại:</span>
                            <strong className="font-mono text-slate-900">{st.father_phone || "Chưa cập nhật"}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-slate-700">
                            <Briefcase className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                            <span>Nghề nghiệp:</span>
                            <strong className="text-slate-900">{st.father_occupation || "Chưa cập nhật"}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-slate-700">
                            <Mail className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                            <span>Email:</span>
                            <strong className="font-mono text-slate-900 break-all">
                              {st.father_email || "Chưa cập nhật"}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-[#ECFDF5]/80 border-2 border-[#6EE7B7] space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#A7F3D0]">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#059669] text-white text-xs font-bold">
                            Thông tin Mẹ
                          </span>
                          <span className="text-[11px] font-medium text-[#065F46]">Mẹ / Phụ huynh</span>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Họ và tên Mẹ</div>
                          <div className="text-sm font-bold text-slate-900 mt-0.5">
                            {st.mother_full_name || "Chưa cập nhật"}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 text-xs pt-1">
                          <div className="flex items-center gap-2 text-slate-700">
                            <Phone className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span>Số điện thoại:</span>
                            <strong className="font-mono text-slate-900">{st.mother_phone || "Chưa cập nhật"}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-slate-700">
                            <Briefcase className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span>Nghề nghiệp:</span>
                            <strong className="text-slate-900">{st.mother_occupation || "Chưa cập nhật"}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-slate-700">
                            <Mail className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span>Email:</span>
                            <strong className="font-mono text-slate-900 break-all">
                              {st.mother_email || "Chưa cập nhật"}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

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
