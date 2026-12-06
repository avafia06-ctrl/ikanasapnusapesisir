import React, { useState } from 'react';
import { KeyRound, Phone, UserPlus, X } from 'lucide-react';
import { useAppState } from '../context/AppContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { state, currentUser, loginWithPhone, registerCustomer, switchDemoUser } =
    useAppState();
  const [tab, setTab] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('081234567890');
  const [password, setPassword] = useState('123456');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (tab === 'LOGIN') {
      const res = loginWithPhone(phone, password);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      onClose();
    } else {
      const res = registerCustomer(fullName, phone, password);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-lg font-bold text-[#0B1F3A]"
            >
              {tab === 'LOGIN' ? 'Masuk ke Akun Anda' : 'Daftar Akun Pelanggan'}
            </h2>
            <p className="text-xs text-slate-500">
              Ikan Asap Nusa Pesisir · Dusun Tuing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela masuk"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {/* Segmented Auth Tabs */}
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-[#FAF8F5] p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setTab('LOGIN');
                setErrorMsg(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'LOGIN'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('REGISTER');
                setErrorMsg(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'REGISTER'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Baru
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'REGISTER' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <UserPlus className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Rahmat Hidayat"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-[#1E293B] focus:border-[#D97706] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nomor Telepon
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="081234567890"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 font-mono text-sm text-[#1E293B] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kata Sandi
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-[#1E293B] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-[#D97706] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] transition-colors"
            >
              {tab === 'LOGIN' ? 'Masuk Sekarang' : 'Daftar Akun Pelanggan'}
            </button>
          </form>

          {/* Quick Demo Account Switcher */}
          <div className="mt-5 border-t border-slate-200 pt-4">
            <p className="mb-2 text-xs font-semibold text-slate-600">
              Akses Cepat Akun Contoh (Kata Sandi: <span className="font-mono">123456</span>)
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {state.users.slice(0, 4).map((u) => {
                const isCurrent = u.user_id === currentUser.user_id;
                const roleLabel =
                  u.role === 'CUSTOMER'
                    ? 'Pelanggan'
                    : u.role === 'ADMIN'
                    ? 'Admin Usaha'
                    : 'Kurir';
                return (
                  <button
                    key={u.user_id}
                    type="button"
                    onClick={() => {
                      switchDemoUser(u.user_id);
                      onClose();
                    }}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      isCurrent
                        ? 'border-[#D97706] bg-amber-50/70 text-[#0B1F3A]'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span>
                      <strong className="font-semibold">{u.full_name}</strong>{' '}
                      <span className="text-slate-400">·</span>{' '}
                      <span className="text-slate-500">{roleLabel}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {u.phone_number}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
