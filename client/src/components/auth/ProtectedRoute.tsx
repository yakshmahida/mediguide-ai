import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import type { UserRole } from '../../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated, logout } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  // If not logged in, redirect to login page
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If role is not allowed, show unauthorized message
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const roleRedirect =
      user.role === 'doctor' ? '/doctor' :
      user.role === 'admin' ? '/admin' :
      '/assistant';

    return (
      <div className="h-full flex items-center justify-center p-6 bg-surface-50">
        <div className="card max-w-md w-full text-center space-y-4 p-8 border-red-200 shadow-elevated">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-3xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-gray-900">Access Restricted (RBAC)</h2>
            <p className="text-xs text-gray-500 mt-2 leading-relaxed">
              This portal requires <strong className="capitalize">{allowedRoles.join(' or ')}</strong> role permissions.
              You are currently logged in as <strong>{user.name}</strong> (<span className="capitalize font-semibold text-primary-600">{user.role}</span>).
            </p>
          </div>

          <div className="bg-gray-50 rounded-2xl p-3 text-xs text-gray-600">
            Patients cannot access Doctor/Admin controls. Doctors can only view their own clinical workspace.
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => navigate(roleRedirect)}
              className="btn-primary justify-center text-xs py-2.5"
            >
              Go to Your {user.role === 'doctor' ? 'Doctor Dashboard' : user.role === 'admin' ? 'Admin Portal' : 'Patient Workspace'}
            </button>
            <button
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="btn-secondary justify-center text-xs py-2.5"
            >
              <LogIn className="w-3.5 h-3.5" /> Switch User / Role
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
