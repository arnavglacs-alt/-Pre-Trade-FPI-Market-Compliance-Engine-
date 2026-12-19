import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  LogIn,
  LogOut,
  Menu,
  PlayCircle,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import type { AuditEntry, FpiEntity } from '../types/compliance';
import { StatusBadge } from './StatusBadge';

interface TopHeaderBarProps {
  pageTitle: string;
  avgLatencyMs: number;
  entries: AuditEntry[];
  fpis: FpiEntity[];
  tourOpen: boolean;
  onToggleTour: () => void;
  onOpenMobileMenu: () => void;
  onOpenHealthModal: () => void;
  onOpenSignIn: () => void;
  onSelectOrder: (entry: AuditEntry) => void;
  onSelectFpi: (fpi: FpiEntity) => void;
  globalQuery: string;
  onChangeGlobalQuery: (q: string) => void;
}

function getIstClockState(): { timeLabel: string; marketStatus: 'OPEN' | 'CLOSING AUCTION' | 'CLOSED' } {
  const now = new Date();
  const timeLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const [hh, mm] = timeLabel.split(':').map(Number);
  const mins = hh * 60 + mm;
  if (mins >= 15 * 60 + 15 && mins <= 15 * 60 + 30) {
    return { timeLabel, marketStatus: 'CLOSING AUCTION' };
  }
  if (mins >= 9 * 60 + 15 && mins < 15 * 60 + 15) {
    return { timeLabel, marketStatus: 'OPEN' };
  }
  return { timeLabel, marketStatus: 'CLOSED' };
}

export function TopHeaderBar({
  pageTitle,
  avgLatencyMs,
  entries,
  fpis,
  tourOpen,
  onToggleTour,
  onOpenMobileMenu,
  onOpenHealthModal,
  onOpenSignIn,
  onSelectOrder,
  onSelectFpi,
  globalQuery,
  onChangeGlobalQuery,
}: TopHeaderBarProps) {
  const { user, signOutUser } = useAuth();
  const [clock, setClock] = useState(getIstClockState);
  const [focused, setFocused] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const accountWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => setClock(getIstClockState()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { orders: [], matchedFpis: [] };
    const matchedFpis = fpis
      .filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.entity_id.toLowerCase().includes(q) ||
          f.group_id.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const orders = entries
      .filter(
        (e) =>
          e.order_id.toLowerCase().includes(q) ||
          e.ticker.toLowerCase().includes(q) ||
          e.fpi_name.toLowerCase().includes(q) ||
          e.entity_id.toLowerCase().includes(q)
      )
      .slice(0, 5);
    return { orders, matchedFpis };
  }, [globalQuery, entries, fpis]);

  const showDropdown = focused && globalQuery.trim().length > 0;
  const latencyLabel = avgLatencyMs > 0 ? `${avgLatencyMs.toFixed(2)}ms` : '<1ms';

  return (
    <header className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#0B1120]/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-3 px-4 lg:px-6">
        {/* Left: Mobile Menu + View Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg border border-[#1E293B] bg-[#111827] p-2 text-[#CBD5E1] hover:text-white lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <h1 className="truncate font-display text-base font-semibold tracking-tight text-white sm:text-lg">
            {pageTitle}
          </h1>
        </div>

        {/* Center: Global Search */}
        <div ref={searchWrapRef} className="relative hidden flex-1 max-w-md md:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={globalQuery}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              onChangeGlobalQuery(e.target.value);
              setFocused(true);
            }}
            placeholder="Search Order ID, FPI, or Ticker..."
            className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] py-2 pr-8 pl-9 text-xs text-white placeholder-[#64748B] transition focus:border-[#22D3EE] focus:outline-none"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onChangeGlobalQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#64748B] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {showDropdown && (
            <div className="absolute top-full right-0 left-0 mt-1.5 overflow-hidden rounded-xl border border-[#1E293B] bg-[#0D1322] shadow-2xl shadow-black/60">
              {searchResults.matchedFpis.length === 0 && searchResults.orders.length === 0 ? (
                <p className="px-4 py-4 text-xs text-[#64748B]">
                  No matching orders or FPI entities for &ldquo;{globalQuery}&rdquo;.
                </p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#1E293B]">
                  {searchResults.matchedFpis.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 pb-1 text-[10px] font-semibold tracking-[0.12em] text-[#64748B] uppercase">
                        FPI Entities
                      </p>
                      {searchResults.matchedFpis.map((fpi) => (
                        <button
                          key={fpi.entity_id}
                          type="button"
                          onClick={() => {
                            onSelectFpi(fpi);
                            setFocused(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-[#172033]"
                        >
                          <span className="truncate font-medium text-white">{fpi.name}</span>
                          <span className="font-mono text-[10px] text-[#22D3EE]">{fpi.entity_id}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.orders.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 pb-1 text-[10px] font-semibold tracking-[0.12em] text-[#64748B] uppercase">
                        Audit Orders
                      </p>
                      {searchResults.orders.map((ord) => (
                        <button
                          key={ord.order_id}
                          type="button"
                          onClick={() => {
                            onSelectOrder(ord);
                            setFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-[#172033]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-white">{ord.order_id}</span>
                            <span className="ml-2 text-[#94A3B8]">
                              {ord.side} {ord.ticker}
                            </span>
                          </div>
                          <StatusBadge status={ord.status} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Market Clock, Engine Latency, Quick Demo Tour */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-1.5 text-[11px] whitespace-nowrap xl:flex">
            <span
              className={`h-2 w-2 rounded-full ${
                clock.marketStatus === 'OPEN'
                  ? 'bg-emerald-400'
                  : clock.marketStatus === 'CLOSING AUCTION'
                  ? 'bg-amber-400'
                  : 'bg-slate-400'
              }`}
            />
            <span className="font-medium text-[#CBD5E1]">
              NSE/BSE {clock.marketStatus}
            </span>
            <span className="font-mono text-[#22D3EE] tabular-nums">
              {clock.timeLabel} IST
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenHealthModal}
            title="Inspect System Health & SLA"
            aria-label="Inspect System Health and SLA"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap text-emerald-300 tabular-nums transition hover:border-emerald-400/70 hover:bg-emerald-500/18 hover:text-emerald-200"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{latencyLabel}</span>
            <span className="hidden text-[10px] text-emerald-400/80 lg:inline">SLA</span>
          </button>

          <button
            type="button"
            onClick={onToggleTour}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
              tourOpen
                ? 'border-[#22D3EE] bg-[#0E2438] text-[#22D3EE]'
                : 'border-[#22D3EE]/40 bg-[#0E2438]/70 text-[#22D3EE] hover:bg-[#0E2438]'
            }`}
          >
            <PlayCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quick Demo Tour</span>
            <span className="sm:hidden">Tour</span>
          </button>

          {/* Account / Sign In Control */}
          {!user ? (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E3D56] bg-[#111827] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition hover:border-[#22D3EE]/60 hover:bg-[#172033]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#22D3EE]" />
              <span>Sign In</span>
            </button>
          ) : (
            <div ref={accountWrapRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] py-1 pr-2.5 pl-1 text-xs font-medium text-white transition hover:border-[#22D3EE]/50"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 rounded-md object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0E2438] text-[#22D3EE]">
                    <UserIcon className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="hidden max-w-[110px] truncate xl:inline">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
              </button>

              {accountOpen && (
                <div className="absolute top-full right-0 mt-1.5 w-60 overflow-hidden rounded-xl border border-[#1E293B] bg-[#0D1322] shadow-2xl shadow-black/60">
                  <div className="border-b border-[#1E293B] px-3.5 py-3">
                    <p className="truncate text-xs font-semibold text-white">
                      {user.displayName || 'Compliance Officer'}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-[#94A3B8]">
                      {user.email}
                    </p>
                  </div>
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        void signOutUser();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-300 transition hover:bg-rose-950/40"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
