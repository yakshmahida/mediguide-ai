import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw, Home, ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('MediGuide AI UI Error Caught by ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  private handleHardReload = () => {
    window.location.reload();
  };

  private handleClearAndHome = () => {
    try {
      localStorage.removeItem('mediguide_auth_token');
      localStorage.removeItem('mediguide_auth_user');
      localStorage.removeItem('mediguide-auth-session');
    } catch {}
    window.location.href = '/login';
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#F4F7F6] text-[#0F172A] font-sans">
          <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-6">
            <div className="w-16 h-16 bg-[#E0ECDE] text-[#125B50] rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
                NovaCare Clinical Workspace
              </h1>
              <p className="text-sm text-[#64748B] leading-relaxed">
                An unexpected view error interrupted this session. Your patient records and security context remain protected.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#125B50] hover:bg-[#0E483F] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Retry View
              </button>
              <button
                type="button"
                onClick={this.handleHardReload}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <button
                type="button"
                onClick={this.handleClearAndHome}
                className="inline-flex items-center justify-center gap-2 text-xs text-[#125B50] hover:text-[#0E483F] font-medium py-1 transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                Return to Login & Reset Cache
              </button>

              <div className="pt-2 text-left">
                <button
                  type="button"
                  onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                  className="w-full flex items-center justify-between text-xs text-[#94A3B8] hover:text-[#64748B] transition-colors py-1 cursor-pointer"
                >
                  <span>Diagnostic Details</span>
                  {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {this.state.showDetails && (
                  <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-rose-700 overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
                    {this.state.error?.toString()}
                    {this.state.errorInfo?.componentStack}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
