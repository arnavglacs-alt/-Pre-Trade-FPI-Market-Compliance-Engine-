import {
  Clock,
  FileSearch,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from './AuthContext';

export function SignInGate() {
  const { signingIn, authError, signInWithGoogle } = useAuth();

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#090D16] px-4 py-10 text-[#E5EDF7]">
      {/* Subtle radial cyan atmospheric accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-[#06B6D4]/8 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-[340px] w-[480px] rounded-full bg-emerald-500/5 blur-3xl"
      />

      <div className="relative mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Institutional Intro */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[#22D3EE]/30 bg-[#0E2438]/70 px-3 py-1.5">
            <ShieldCheck className="h-4 w-4 text-[#22D3EE]" />
            <span className="font-mono text-xs font-semibold tracking-wide text-[#22D3EE]">
              SEBI PRE-TRADE ENGINE
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Institutional FPI &amp; Market Compliance Control
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              Validate orders before execution against license gates, Type I merger freezes, group concentration caps, and closing auction surveillance—with AI notice scanning and full audit integrity.
            </p>
          </div>

          {/* 4 Rule Pills */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {[
              { code: 'R01', name: 'License Gate', detail: 'Home regulator & SEBI expiry' },
              { code: 'R02', name: 'Merger Freeze', detail: 'Type I material change lock' },
              { code: 'R04', name: 'Group Cap (₹50 Cr)', detail: 'BUY exposure aggregation' },
              { code: 'R03', name: 'Closing Auction Guard', detail: '15:15–15:30 IST spike check' },
            ].map((rule) => (
              <div
                key={rule.code}
                className="flex items-start gap-3 rounded-xl border border-[#1E293B] bg-[#111827]/80 px-3.5 py-3"
              >
                <span className="shrink-0 rounded bg-[#0E2438] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#22D3EE]">
                  {rule.code}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{rule.name}</p>
                  <p className="truncate text-[11px] text-[#64748B]">{rule.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Key Highlights */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              Sub-10ms rule evaluation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileSearch className="h-3.5 w-3.5 text-[#22D3EE]" />
              Gemini AI merger notice scanner
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              SHA-256 audit integrity chain
            </span>
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#111827] shadow-2xl shadow-black/60">
            <div className="border-b border-[#1E293B] bg-[#0D1322] px-6 py-5">
              <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[#22D3EE] uppercase">
                Authorized Desk Access
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-white">
                Sign in to continue
              </h2>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Verify your Google account to unlock the compliance command center and officer overrides.
              </p>
            </div>

            <div className="space-y-5 p-6">
              {authError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#0F172A] shadow-md transition hover:bg-slate-100 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin text-[#0F172A]" />
                ) : (
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                <span>{signingIn ? 'Verifying account...' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-start gap-2 rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                <span>
                  Your verified officer profile is stored privately in your own account. Manual overrides and audit actions are automatically attributed to you.
                </span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-[#64748B]">
            Pre-Trade FPI &amp; Market Compliance Engine · Simulated SEBI Dataset
          </p>
        </div>
      </div>
    </div>
  );
}
