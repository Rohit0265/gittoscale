import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUpRight,
  Home,
  MessageSquareText,
  UsersRound,
  User,
  History,
  LogOut,
  LogIn,
  UserPlus,
  Sun,
  Moon,
  Settings,
  CreditCard,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';

export interface LandingHeaderProps {
  isDark?: boolean;
  onToggleTheme?: () => void;
  onGoHome?: () => void;
  onOpenAuth?: () => void;
  onOpenSignUp?: () => void;
  onOpenHistory?: () => void;
  onSignOut?: () => void;
  onNavigate?: (view: any) => void;
  isApp?: boolean;
  variant?: 'default' | 'collab';
}

export const LandingHeader: React.FC<LandingHeaderProps> = ({
  isDark = true,
  onToggleTheme,
  onGoHome,
  onOpenAuth,
  onOpenSignUp,
  onOpenHistory,
  onSignOut,
  onNavigate,
  isApp = false,
  variant = 'default',
}) => {
  const { user, signOut } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(true);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close profile dropdown on outside click or escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogoClick = () => {
    if (onGoHome) {
      onGoHome();
    } else {
      window.location.href = '/';
    }
  };

  const handleProfileClick = () => {
    setIsProfileOpen(false);
    if (onNavigate) {
      onNavigate('profile');
    } else {
      window.location.href = '/profile';
    }
  };

  const handleHistoryClick = () => {
    setIsProfileOpen(false);
    if (onOpenHistory) {
      onOpenHistory();
    } else if (onNavigate) {
      onNavigate('history');
    } else {
      window.location.href = '/history';
    }
  };

  const handlePaymentHistoryClick = () => {
    setIsProfileOpen(false);
    if (onNavigate) {
      onNavigate('payment/history');
    } else {
      window.location.href = '/payment/history';
    }
  };

  const handleSignOutClick = () => {
    setIsProfileOpen(false);
    if (onSignOut) {
      onSignOut();
    } else {
      signOut();
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 pointer-events-none ${
        isApp
          ? 'border-b border-slate-200/80 dark:border-neutral-800 bg-white/90 dark:bg-[#0b0b0b]/95 backdrop-blur px-3 sm:px-6 md:px-8 h-16 flex items-center justify-between pointer-events-auto'
          : 'pt-3 sm:pt-4 px-3 sm:px-6 flex items-center justify-center gap-2 sm:gap-3'
      }`}
    >
      {/* Centered Floating Pill Navbar */}
      <div
        className={`pointer-events-auto flex items-center justify-between transition-all duration-300 ${
          isApp
            ? 'h-full flex-1 max-w-none'
            : 'h-12 sm:h-13 w-full max-w-6xl px-3 sm:px-5 rounded-full border border-slate-200/90 dark:border-neutral-800 bg-white/85 dark:bg-[#1b1b1b]/95 backdrop-blur-md shadow-md shadow-slate-200/40 dark:shadow-black/50'
        }`}
      >
        {/* Left: Brand Logo */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <img
            src={isDark ? '/logo.png' : '/logo-light.png'}
            alt="GitToScale Logo"
            width="140"
            height="36"
            onClick={handleLogoClick}
            className={`w-auto object-contain cursor-pointer transition-all ${
              isApp ? 'h-8 sm:h-9 md:h-10' : 'h-6 sm:h-7'
            }`}
          />
        </div>

        {/* Primary navigation */}
        <nav aria-label="Primary" className="flex items-center gap-0.5 rounded-full border border-slate-200/80 bg-slate-100/70 p-1 dark:border-neutral-700/70 dark:bg-[#121212]">
          {variant === 'collab' ? (
            <button
              type="button"
              onClick={handleLogoClick}
              className="group inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white sm:px-3.5"
              aria-label="Go to home page"
            >
              <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Home</span>
            </button>
          ) : (
            <a
              href="/collab"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white sm:px-3.5"
              aria-label="Open collaboration in a new tab"
            >
              <UsersRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Collab</span>
              <span className="hidden sm:inline">Collaborate</span>
              <ArrowUpRight className="hidden h-3 w-3 text-slate-400 dark:text-neutral-500 sm:block" aria-hidden="true" />
            </a>
          )}
          <a
            href="/feed"
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white sm:px-3.5"
            aria-label="Open community feed in a new tab"
          >
            <MessageSquareText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Feed</span>
            <span className="hidden sm:inline">Community</span>
            <ArrowUpRight className="hidden h-3 w-3 text-slate-400 dark:text-neutral-500 sm:block" aria-hidden="true" />
          </a>
        </nav>
      </div>

      {/* Standalone Profile Button & Dropdown Outside Navbar */}
      <div ref={profileRef} className="pointer-events-auto relative shrink-0">
        <button
          type="button"
          onClick={() => setIsProfileOpen((prev) => !prev)}
          aria-label="Profile, Authentication and Appearance settings"
          title={user ? (user.user_metadata?.full_name || user.email || 'Profile') : 'Profile & Settings'}
          className={`group border border-slate-200/90 dark:border-neutral-800/90 bg-white/85 dark:bg-[#0A0A0A]/85 backdrop-blur-md shadow-md shadow-slate-200/40 dark:shadow-black/50 hover:bg-slate-100 dark:hover:bg-[#141416] text-slate-700 dark:text-neutral-200 transition-all cursor-pointer flex items-center justify-center shrink-0 relative min-h-[44px] min-w-[44px] ${
            isApp ? 'p-2 rounded-lg h-10 w-10' : 'p-2.5 rounded-full h-12 w-12 sm:h-13 sm:w-13'
          }`}
        >
          <User className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700 dark:text-neutral-200 group-hover:text-indigo-500 transition-colors" />
        </button>

        {/* Profile Dropdown Menu */}
        <AnimatePresence>
          {isProfileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200/90 dark:border-neutral-800/90 bg-white/95 dark:bg-[#0C0C0E]/95 backdrop-blur-xl shadow-xl shadow-slate-300/40 dark:shadow-black/70 p-3.5 z-50 flex flex-col gap-3"
            >
              {/* Account / User Section */}
              {user ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-100/70 dark:bg-neutral-900/60 border border-slate-200/60 dark:border-neutral-800/60">
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 flex items-center justify-center font-bold text-sm shrink-0">
                      {(user.user_metadata?.full_name?.[0] || user.email?.[0] || 'U').toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {user.user_metadata?.full_name || user.email?.split('@')[0]}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                        {user.email}
                      </span>
                    </div>
                  </div>

                  {/* Settings Expandable Accordion Menu */}
                  <div className="flex flex-col rounded-xl border border-slate-200/60 dark:border-neutral-800/60 bg-slate-50/50 dark:bg-neutral-900/40 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen((prev) => !prev)}
                      className="group flex items-center justify-between w-full px-3 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Settings className="w-4 h-4 text-slate-500 dark:text-neutral-400 group-hover:text-indigo-500 transition-colors" />
                        <span className="truncate">Settings</span>
                      </div>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 dark:text-neutral-400 transition-transform duration-200 ${
                          isSettingsOpen ? 'rotate-180 text-indigo-500' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isSettingsOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: 'easeOut' }}
                          className="flex flex-col border-t border-slate-200/50 dark:border-neutral-800/50 bg-slate-100/40 dark:bg-black/20"
                        >
                          {/* 1. Your Profile */}
                          <button
                            type="button"
                            onClick={handleProfileClick}
                            className="group flex items-center gap-2.5 w-full pl-6 pr-3 py-2 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer text-left"
                          >
                            <User className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0" />
                            <span className="truncate">Your Profile</span>
                          </button>

                          {/* 2. Plan */}
                          <button
                            type="button"
                            onClick={() => {
                              setIsProfileOpen(false);
                              setIsSettingsOpen(false);
                              if (onNavigate) {
                                onNavigate('payment');
                              } else {
                                window.history.pushState({}, '', '/payment');
                                window.dispatchEvent(new PopStateEvent('popstate'));
                              }
                            }}
                            className="group flex items-center gap-2.5 w-full pl-6 pr-3 py-2 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer text-left"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0" />
                            <span className="truncate">Plan</span>
                          </button>

                          {/* 3. History */}
                          <button
                            type="button"
                            onClick={handleHistoryClick}
                            className="group flex items-center gap-2.5 w-full pl-6 pr-3 py-2 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer text-left"
                          >
                            <History className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0" />
                            <span className="truncate">History</span>
                          </button>

                          {/* 4. Payment History */}
                          <button
                            type="button"
                            onClick={handlePaymentHistoryClick}
                            className="group flex items-center gap-2.5 w-full pl-6 pr-3 py-2 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer text-left"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0" />
                            <span className="truncate">Payment History</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button
                    type="button"
                    onClick={handleSignOutClick}
                    className="group flex items-center gap-2 w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-slate-600 dark:text-neutral-400 group-hover:text-red-500 transition-colors" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 p-1">
                  <div className="px-1 pb-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">Account</p>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                      Sign in to simulate load &amp; save architectures
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Login Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileOpen(false);
                        onOpenAuth?.();
                      }}
                      className="group flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#141416] text-xs font-semibold text-slate-800 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-[#1e1e22] transition-colors cursor-pointer shadow-sm"
                    >
                      <LogIn className="w-3.5 h-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" />
                      <span>Log In</span>
                    </button>

                    {/* Sign Up Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileOpen(false);
                        if (onOpenSignUp) {
                          onOpenSignUp();
                        } else if (onOpenAuth) {
                          onOpenAuth();
                        }
                      }}
                      className="group flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" />
                      <span>Sign Up</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Theme Switcher Section */}
              {onToggleTheme && (
                <div className="border-t border-slate-200/80 dark:border-neutral-800/80 pt-2.5 flex flex-col gap-1.5">
                  <div className="px-1 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600 dark:text-neutral-400">Appearance</span>
                    <span className="text-[11px] font-medium text-slate-400 dark:text-neutral-500">
                      {isDark ? 'Dark Theme' : 'Light Theme'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100/70 dark:bg-neutral-900/60 border border-slate-200/60 dark:border-neutral-800/60">
                    <button
                      type="button"
                      onClick={() => {
                        if (isDark) onToggleTheme();
                      }}
                      className={`group flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        !isDark
                          ? 'bg-white text-slate-900 shadow-sm font-semibold'
                          : 'text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5 text-slate-700 dark:text-neutral-300 group-hover:text-amber-500 transition-colors" />
                      <span>Light</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isDark) onToggleTheme();
                      }}
                      className={`group flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        isDark
                          ? 'bg-[#1e1e22] text-white shadow-sm font-semibold'
                          : 'text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-white'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 text-slate-700 dark:text-neutral-300 group-hover:text-blue-400 transition-colors" />
                      <span>Dark</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
};
