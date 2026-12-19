import {
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FlaskConical,
  LayoutDashboard,
  LogIn,
  LogOut,
  ScrollText,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from './AuthContext';

export type NavPageId =
  | 'command'
  | 'simulator'
  | 'registry'
  | 'scanner'
  | 'ledger'
  | 'architecture';

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSignIn: () => void;
  badges: {
    ledgerCount: number;
    frozenCount: number;
    fpiCount: number;
    activeRules: number;
    scanCount: number;
  };
}

interface NavItem {
  id: NavPageId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'command', label: 'Command Center', shortLabel: 'Command', icon: LayoutDashboard },
  { id: 'simulator', label: 'Trade Simulator & Stress Lab', shortLabel: 'Stress Lab', icon: FlaskConical },
  { id: 'registry', label: 'FPI Registry & Entity Vault', shortLabel: 'FPI Vault', icon: Building2 },
  { id: 'scanner', label: 'AI Merger Notice Scanner', shortLabel: 'AI Scanner', icon: FileSearch },
  { id: 'ledger', label: 'Regulatory Audit Ledger', shortLabel: 'Audit Ledger', icon: ScrollText },
  { id: 'architecture', label: '3D Architecture & Rule Engine', shortLabel: '3D Pipeline', icon: Boxes },
];

export function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenSignIn,
  badges,
}: SidebarProps) {
  const { user, signOutUser } = useAuth();
  const getBadge = (id: NavPageId): { value: string; tone: string } | null => {
    if (id === 'registry') return { value: String(badges.fpiCount), tone: 'bg-[#1E293B] text-[#CBD5E1]' };
    if (id === 'ledger') return { value: String(badges.ledgerCount), tone: 'bg-[#0E2438] text-[#22D3EE]' };
    if (id === 'scanner' && badges.scanCount > 0) {
      return { value: String(badges.scanCount), tone: 'bg-[#0E2438] text-[#22D3EE]' };
    }
    if (id === 'architecture') {
      return {
        value: `${badges.activeRules}/4`,
        tone: badges.activeRules === 4 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300',
      };
    }
    if (id === 'command' && badges.frozenCount > 0) {
      return { value: `${badges.frozenCount}!`, tone: 'bg-rose-500/15 text-rose-300' };
    }
    return null;
  };

  const renderContent = (isMobile: boolean) => {
    const narrow = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col border-r border-[#1E293B] bg-[#0B1120]">
        {/* Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-[#1E293B] ${
            narrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/35 bg-[#0E2438] text-[#22D3EE]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            {!narrow && (
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold tracking-tight text-white">
                  SEBI Pre-Trade
                </p>
                <p className="truncate font-mono text-[10px] text-[#64748B] uppercase">
                  Compliance Engine
                </p>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg border border-[#1E293B] p-1.5 text-[#94A3B8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Main navigation">
          {!narrow && (
            <p className="mb-2 px-2.5 text-[10px] font-semibold tracking-[0.14em] text-[#64748B] uppercase">
              Workspace
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                title={narrow ? item.label : undefined}
                onClick={() => {
                  onSelectPage(item.id);
                  if (isMobile) onCloseMobile();
                }}
                className={`group flex w-full items-center gap-3 rounded-lg border px-2.5 py-2.5 text-left text-xs font-medium transition ${
                  active
                    ? 'border-[#22D3EE]/40 bg-[#0E2438] text-white'
                    : 'border-transparent text-[#94A3B8] hover:bg-[#111827] hover:text-white'
                } ${narrow ? 'justify-center' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#22D3EE]' : 'text-[#64748B] group-hover:text-[#CBD5E1]'
                  }`}
                />
                {!narrow && (
                  <>
                    <span className="min-w-0 flex-1 truncate">{item.shortLabel}</span>
                    {badge && (
                      <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.tone}`}>
                        {badge.value}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account Section */}
        <div className="border-t border-[#1E293B] p-2.5 space-y-2">
          {!user ? (
            <button
              type="button"
              onClick={() => {
                onOpenSignIn();
                if (isMobile) onCloseMobile();
              }}
              title={narrow ? 'Sign In' : undefined}
              className={`flex w-full items-center gap-2 rounded-lg border border-[#22D3EE]/35 bg-[#0E2438]/70 px-2.5 py-2 text-xs font-semibold text-[#22D3EE] transition hover:bg-[#0E2438] ${
                narrow ? 'justify-center' : ''
              }`}
            >
              <LogIn className="h-4 w-4 shrink-0" />
              {!narrow && <span>Sign In with Google</span>}
            </button>
          ) : (
            <div className="rounded-lg border border-[#1E293B] bg-[#111827] p-2">
              <div className={`flex items-center gap-2 ${narrow ? 'justify-center' : ''}`}>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0E2438] text-[#22D3EE]">
                    <UserIcon className="h-4 w-4" />
                  </span>
                )}
                {!narrow && (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {user.displayName || 'Officer'}
                    </p>
                    <p className="truncate font-mono text-[10px] text-[#64748B]">
                      {user.email}
                    </p>
                  </div>
                )}
                {!narrow && (
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    title="Sign Out"
                    aria-label="Sign Out"
                    className="rounded p-1 text-[#64748B] transition hover:bg-rose-950/50 hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Collapse Control (Desktop) */}
          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`flex w-full items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-2 text-xs font-medium text-[#94A3B8] transition hover:border-[#2E3D56] hover:text-white ${
                narrow ? 'justify-center' : 'justify-between'
              }`}
            >
              {!narrow && <span>Collapse</span>}
              {narrow ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="animate-backdrop-in fixed inset-0 bg-[#05080F]/75"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-[264px] shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
