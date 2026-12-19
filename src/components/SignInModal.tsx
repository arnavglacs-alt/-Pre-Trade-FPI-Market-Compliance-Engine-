import { useEffect } from 'react';
import { Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from './AuthContext';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn?: (name: string) => void;
}

export function SignInModal({ open, onClose, onSignedIn }: SignInModalProps) {
  const { signingIn, authError, signInWithGoogle, clearAuthError } = useAuth();

  useEffect(() => {
    if (!open) return;
    clearAuthError();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, clearAuthError]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    const signedUser = await signInWithGoogle();
    if (signedUser) {
      onSignedIn?.(signedUser.displayName || signedUser.email || 'Compliance Officer');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to SEBI Pre-Trade Compliance Engine"
    >
      <div
        className="animate-backdrop-in fixed inset-0 bg-[#05080F]/80 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0D1322] shadow-2xl shadow-black/70">
        <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#111827] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#22D3EE]/35 bg-[#0E2438] text-[#22D3EE]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Compliance Desk Sign In
              </h2>
              <p className="font-mono text-[10px] text-[#64748B]">
                Authenticated Officer Attribution
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg border border-[#1E293B] bg-[#090D16] p-1.5 text-[#94A3B8] transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="space-y-1.5 text-center">
            <p className="font-display text-lg font-semibold text-white">
              Verify your identity
            </p>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              Sign in with Google to attribute manual compliance overrides and audit actions directly to your verified officer profile.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#2E3D56] bg-white px-4 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-100 disabled:opacity-60"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#0F172A]" />
            ) : (
              <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-[11px] text-[#64748B]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
            <span>Your email is stored privately under your own verified account only.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
