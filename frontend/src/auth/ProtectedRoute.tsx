import React from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ShieldAlert, Loader2 } from "lucide-react";
import { getHomeRouteForRole, useAuth } from "./AuthContext";
import { formatRoleName } from "../components/ui/SharedUi";

interface ProtectedRouteProps {
  allowedRoles?: string[];
  routeLabel?: string;
  children?: React.ReactNode;
}

export function ProtectedRoute({ allowedRoles, routeLabel, children }: ProtectedRouteProps) {
  const { claims, profile, loading, isPasswordRecovery } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F9FF] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 flex items-center gap-3.5 text-slate-700">
          <Loader2 className="w-5 h-5 text-[#3898EC] animate-spin shrink-0" />
          <div>
            <div className="text-sm font-semibold text-slate-900">Đang kiểm tra phiên đăng nhập...</div>
            <div className="text-xs text-slate-500 mt-0.5">Đồng bộ quyền truy cập và dữ liệu đơn vị trường học</div>
          </div>
        </div>
      </div>
    );
  }

  if (!claims || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (isPasswordRecovery && location.pathname !== "/reset-password") {
    return <Navigate to="/reset-password" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(profile.primary_role)) {
    const isAdminSodBlock =
      profile.primary_role === "SCHOOL_ADMIN" && location.pathname.startsWith("/sis-transcript");

    return (
      <div className="max-w-xl mx-auto my-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#FEF2F2] border-b border-[#FECACA] px-6 py-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#B91C1C] mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-[#B91C1C]">
              Bạn không có quyền mở phân hệ {routeLabel ? `"${routeLabel}"` : "này"}
            </h2>
            <p className="text-sm text-red-800 mt-0.5">
              Tài khoản đang đăng nhập thuộc nhóm <strong>{formatRoleName(profile.primary_role)}</strong>.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4 text-sm text-slate-700">
          {isAdminSodBlock && (
            <div className="p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs leading-relaxed">
              <strong>Nguyên tắc tách biệt nhiệm vụ:</strong> Quản trị viên CNTT phụ trách vận hành hạ tầng, đồng bộ dữ
              liệu và an toàn thông tin nhưng không được phép truy cập hay chỉnh sửa Sổ điểm và Học bạ số pháp lý.
            </div>
          )}

          <div>
            <div className="text-xs text-slate-500 mb-1.5">Các vai trò được cấp quyền vào phân hệ này:</div>
            <div className="flex flex-wrap gap-1.5">
              {allowedRoles.map((r) => (
                <span
                  key={r}
                  className="px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs text-slate-700 font-medium"
                >
                  {formatRoleName(r)}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate(getHomeRouteForRole(profile.primary_role), { replace: true })}
              className="px-4 py-2 rounded-lg bg-[#3898EC] hover:bg-[#2584DB] text-white text-sm font-medium cursor-pointer"
            >
              Quay về trang làm việc chính
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { claims, profile, loading, isPasswordRecovery } = useAuth();
  const location = useLocation();

  if (loading) {
    return null;
  }

  if (isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (claims && profile) {
    const requestedPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    const target =
      requestedPath && requestedPath !== "/login" && requestedPath !== "/auth/callback"
        ? requestedPath
        : getHomeRouteForRole(profile.primary_role);
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
}
