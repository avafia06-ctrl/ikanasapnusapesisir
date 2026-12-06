import React, { useMemo } from 'react';
import {
  Anchor,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { UserRole } from '../types';
import { formatIDR } from '../utils/geo';

interface HeaderAndRoleBarProps {
  onOpenAuthModal: () => void;
}

const ROLE_OPTIONS: { role: UserRole; label: string; icon: React.ReactNode }[] = [
  { role: 'CUSTOMER', label: 'Pelanggan', icon: <UserIcon className="h-3.5 w-3.5" /> },
  { role: 'ADMIN', label: 'Admin Usaha', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  { role: 'COURIER', label: 'Kurir', icon: <Truck className="h-3.5 w-3.5" /> },
];

export const HeaderAndRoleBar: React.FC<HeaderAndRoleBarProps> = ({
  onOpenAuthModal,
}) => {
  const {
    state,
    currentUser,
    setActiveRole,
    setCartDrawerOpen,
    cartDrawerOpen,
    resetDemoData,
  } = useAppState();
  const { activeRole } = state;

  const cartSummary = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    for (const c of state.cart) {
      const item = state.menuItems.find((m) => m.item_id === c.item_id);
      if (item) {
        count += c.quantity;
        subtotal += c.quantity * item.price;
      }
    }
    return { count, subtotal };
  }, [state.cart, state.menuItems]);

  const navLinks =
    activeRole === 'CUSTOMER'
      ? [
          { href: '#menu-katalog', label: 'Menu Ikan Asap' },
          { href: '#lacak-pesanan', label: 'Lacak Pesanan' },
        ]
      : activeRole === 'ADMIN'
      ? [
          { href: '#admin-kpi', label: 'Ringkasan' },
          { href: '#admin-antrean', label: 'Antrean Pesanan' },
          { href: '#admin-stok', label: 'Stok Tangkapan' },
          { href: '#admin-zona', label: 'Zona & Tarif' },
        ]
      : [
          { href: '#kurir-ringkasan', label: 'Penghasilan' },
          { href: '#kurir-tugas', label: 'Tugas Aktif' },
          { href: '#kurir-riwayat', label: 'Riwayat Antar' },
        ];

  return (
    <div className="sticky top-0 z-40">
      {/* Primary Deep Navy Navigation Header */}
      <header className="bg-[#0B1F3A] text-white border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <Anchor className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
            <span>Ikan Asap Nusa Pesisir</span>
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-[#F59E0B] transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Keranjang + Masuk / Daftar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {activeRole === 'CUSTOMER' && (
              <button
                type="button"
                onClick={() => setCartDrawerOpen(!cartDrawerOpen)}
                aria-expanded={cartDrawerOpen}
                className="inline-flex items-center gap-2 rounded-lg border border-[#F59E0B]/50 bg-[#132C4E] px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#1A3963] transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-4 w-4 text-[#F59E0B]" />
                <span>Keranjang</span>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D97706] px-1.5 font-mono text-[11px] font-bold text-white tabular-nums">
                  {cartSummary.count}
                </span>
                <span className="hidden sm:inline font-mono text-xs text-amber-300 tabular-nums">
                  · {formatIDR(cartSummary.subtotal)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAuthModal}
              className="rounded-lg bg-[#D97706] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B]"
            >
              Masuk / Daftar
            </button>
          </div>
        </div>
      </header>

      {/* Role Preview Switcher Toolbar */}
      <div className="bg-[#132C4E] text-slate-100 border-b border-[#0B1F3A]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
              Mode Pratinjau:
            </span>
            <div
              role="tablist"
              aria-label="Pilih peran pratinjau"
              className="inline-flex items-center rounded-lg bg-[#0B1F3A] p-0.5 border border-white/10"
            >
              {ROLE_OPTIONS.map((opt) => {
                const active = activeRole === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveRole(opt.role)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D97706] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="hidden sm:inline whitespace-nowrap">
              Akun aktif:{' '}
              <strong className="font-semibold text-white">
                {currentUser.full_name}
              </strong>{' '}
              <span aria-hidden="true">·</span>{' '}
              <span className="font-mono">{currentUser.phone_number}</span>
            </span>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-[#F59E0B] transition-colors whitespace-nowrap shrink-0"
              title="Kembalikan data contoh Dusun Tuing"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Data</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
