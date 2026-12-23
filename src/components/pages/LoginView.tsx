import React from 'react';
import { AlertCircle, Database, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePPOB } from '../../context/PPOBContext';

export const LoginView: React.FC = () => {
  const { signInWithGoogle, isSigningIn, authError } = useAuth();
  const { isDarkMode, toggleDarkMode } = usePPOB();

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-[#f4f7fb] dark:bg-slate-950 select-none relative transition-colors">
      {/* Dark mode toggle top right */}
      <div className="absolute top-5 right-5 z-30">
        <button
          type="button"
          onClick={toggleDarkMode}
          className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shadow-sm cursor-pointer"
          title={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          aria-label={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
        >
          {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
        </button>
      </div>

      {/* Left Column: Vivid Blue Branding Panel */}
      <div className="w-full md:w-[44%] lg:w-[42%] bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#3730a3] text-white flex flex-col justify-center px-8 sm:px-12 lg:px-16 xl:px-20 py-12 md:py-20 shadow-xl relative overflow-hidden">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-400/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-lg mx-auto md:mx-0 w-full space-y-5 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white text-xs font-semibold uppercase tracking-wider mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Firebase Firestore & Google Auth
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-none">
            PPOB PLN
          </h1>

          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-tight tracking-tight pt-1">
            Manajemen aset <br className="hidden sm:inline" />
            & penerimaan kas.
          </h2>

          <p className="text-white/90 text-sm sm:text-base lg:text-lg font-normal leading-relaxed pt-2 max-w-md">
            Seluruh data aset dan penerimaan kas tersimpan real-time di Firebase Firestore dalam satu workspace bersama untuk seluruh tim.
          </p>

          <div className="pt-4 space-y-2.5 text-xs sm:text-sm text-white/85">
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Database cloud real-time (tanpa localStorage)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Semua pengguna Google yang login melihat data tim yang sama</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Dilindungi Firestore Security Rules ketat</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Google Login Card */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 md:p-14 lg:p-16 bg-[#f4f7fb] dark:bg-slate-950 min-h-screen transition-colors">
        <div className="w-full max-w-[460px] bg-white dark:bg-slate-900 rounded-3xl shadow-md border border-slate-200/80 dark:border-slate-800 p-8 sm:p-10">
          <div className="mb-7">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-black text-base flex items-center justify-center shadow-md shadow-blue-500/25 mb-5">
              PP
            </div>
            <h3 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
              Masuk ke workspace
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium mt-1.5 leading-relaxed">
              Gunakan akun Google Anda untuk mengakses dan mengelola data aset secara aman di Firestore.
            </p>
          </div>

          {authError && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void signInWithGoogle()}
            className="w-full flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-800 dark:text-white font-bold text-sm sm:text-base shadow-sm transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSigningIn ? (
              <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            <span>{isSigningIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
          </button>

          <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Hanya akun Google yang sudah login yang dapat mengakses dan memperbarui data bersama di <code className="font-semibold">workspace/main</code> secara real-time.
          </div>
        </div>

        <div className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-7 text-center font-medium">
          Sistem Informasi Akuntansi Penerimaan Kas PPOB PLN
        </div>
      </div>
    </div>
  );
};
