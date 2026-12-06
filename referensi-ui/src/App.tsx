import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { CourierView } from './components/CourierView';
import { CustomerView } from './components/CustomerView';
import { HeaderAndRoleBar } from './components/HeaderAndRoleBar';
import { AppProvider, useAppState } from './context/AppContext';

const MainShell: React.FC = () => {
  const { state, toastMessage, dismissToast } = useAppState();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1E293B]">
      <HeaderAndRoleBar onOpenAuthModal={() => setAuthModalOpen(true)} />

      <main className="flex-1 pb-8">
        {state.activeRole === 'CUSTOMER' && <CustomerView />}
        {state.activeRole === 'ADMIN' && <AdminView />}
        {state.activeRole === 'COURIER' && <CourierView />}
      </main>

      <footer className="border-t border-slate-200 bg-[#0B1F3A] text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-4 py-4 sm:px-6 text-xs">
          <div>
            <span className="font-display font-bold text-white">
              Ikan Asap Nusa Pesisir
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span>{state.outlet.address}</span>
          </div>
          <div className="font-mono text-slate-400">
            Telp/WA Outlet: {state.outlet.phone_number} · Jam Asap{' '}
            {state.outlet.operating_hours}
          </div>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Non-blocking Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-[#D97706]/40 bg-[#0B1F3A] px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-[#F59E0B] shrink-0" />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Tutup notifikasi"
            className="text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
