import React, { useState } from 'react';
import { PPOBProvider, usePPOB } from './context/PPOBContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { AsetView } from './components/pages/AsetView';
import { DashboardView } from './components/pages/DashboardView';
import { PembayaranView } from './components/pages/PembayaranView';
import { StatusBuktiView } from './components/pages/StatusBuktiView';
import { SettlementView } from './components/pages/SettlementView';
import { RekonsiliasiView } from './components/pages/RekonsiliasiView';
import { InvestigasiView } from './components/pages/InvestigasiView';
import { JurnalLaporanView } from './components/pages/JurnalLaporanView';
import { WorkflowView } from './components/pages/WorkflowView';
import { ErdView } from './components/pages/ErdView';
import { AuditLogView } from './components/pages/AuditLogView';
import { PelangganPortalView } from './components/pages/PelangganPortalView';
import { LoginView } from './components/pages/LoginView';
import { UserManagementView } from './components/pages/UserManagementView';

const MainLayout: React.FC = () => {
  const { activePage, currentRole } = usePPOB();
  const { user, authReady } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  if (!authReady) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#f4f7fb] dark:bg-slate-950 gap-3 text-slate-600 dark:text-slate-300">
        <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <div className="text-xs font-semibold">Memeriksa sesi akun Google...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#f4f7fb] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      {/* Sidebar with toggle */}
      {sidebarOpen && <Sidebar />}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#f4f7fb] dark:bg-slate-950 transition-colors">
        <Header onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        <main className="flex-1 p-6 lg:p-8">
          {activePage === 'aset' && <AsetView />}
          {(activePage === 'portal_pelanggan' || (currentRole === 'PELANGGAN' && activePage === 'dashboard')) && (
            <PelangganPortalView />
          )}
          {activePage === 'dashboard' && currentRole !== 'PELANGGAN' && <DashboardView />}
          {activePage === 'pembayaran' && <PembayaranView />}
          {activePage === 'bukti' && <StatusBuktiView />}
          {activePage === 'settlement' && <SettlementView />}
          {activePage === 'rekonsiliasi' && <RekonsiliasiView />}
          {activePage === 'investigasi' && <InvestigasiView />}
          {activePage === 'jurnal' && <JurnalLaporanView />}
          {activePage === 'workflow' && <WorkflowView />}
          {activePage === 'erd' && <ErdView />}
          {activePage === 'audit' && <AuditLogView />}
          {activePage === 'user_management' && <UserManagementView />}
        </main>

        <footer className="px-8 py-5 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500 flex flex-wrap items-center justify-between gap-2 no-print bg-white/50 dark:bg-slate-900/50">
          <div className="font-medium">
            SIA PPOB PLN • Firebase Firestore & Google Auth
          </div>
          <div className="font-medium text-slate-400 dark:text-slate-500">
            Data terisolasi per pengguna
          </div>
        </footer>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PPOBProvider>
          <MainLayout />
        </PPOBProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
