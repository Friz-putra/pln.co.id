import React from 'react';
import { Menu, Moon, Sun, LogOut, Database, ShieldCheck } from 'lucide-react';
import { usePPOB } from '../../context/PPOBContext';
import { useAuth } from '../../context/AuthContext';

export const Header: React.FC<{ onToggleSidebar?: () => void }> = ({ onToggleSidebar }) => {
  const { isDarkMode, toggleDarkMode } = usePPOB();
  const { user, signOutUser } = useAuth();

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Pengguna Google';
  const displayEmail = user?.email || '';
  const avatarInitial = (displayName.charAt(0) || 'G').toUpperCase();

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print transition-colors">
      {/* Left: Hamburger menu toggle & Firestore status badge */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-2xs cursor-pointer shrink-0"
          title="Toggle menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60">
          <Database className="w-3.5 h-3.5" />
          <span>Firebase Firestore • Data Bersama Satu Tim</span>
        </span>
      </div>

      {/* Right side: Theme toggle, Google profile, Logout */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleDarkMode}
          className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-2xs cursor-pointer"
          title={isDarkMode ? 'Beralih ke Mode Terang (Light Mode)' : 'Beralih ke Mode Gelap (Dark Mode)'}
          aria-label={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
        >
          {isDarkMode ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {/* Signed-in Google profile */}
        <div className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-xs"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white text-sm shadow-xs">
              {avatarInitial}
            </div>
          )}
          <div className="hidden sm:block text-left">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight truncate max-w-[160px] flex items-center gap-1">
              <span className="truncate">{displayName}</span>
              <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate max-w-[180px]">
              {displayEmail}
            </div>
          </div>
        </div>

        {/* Logout button */}
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-rose-500 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shadow-2xs cursor-pointer"
          title="Keluar dari akun Google"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
};
