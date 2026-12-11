import React, { useState, useRef, useEffect } from 'react';
import { ArrowUpRight, ChevronDown, Home, LogIn, UserPlus, UsersRound } from 'lucide-react';
import { UserDropdownMenu } from '../../components/UserDropdownMenu';
import { extractAccountAvatar } from '../utils/avatarUtils';
import { UserAvatar } from './UserAvatar';

interface FeedHeaderProps {
  user?: any;
  token?: string | null;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onGoHome: () => void;
  onOpenAuth?: () => void;
  onOpenSignUp?: () => void;
  onSignOut?: () => void;
  onNavigateToProfile?: (userId: string) => void;
  onViewLikes?: () => void;
  onViewSaved?: () => void;
}

export const FeedHeader: React.FC<FeedHeaderProps> = ({
  user,
  token,
  isDark = true,
  onToggleTheme,
  onGoHome,
  onOpenAuth,
  onOpenSignUp,
  onSignOut,
  onNavigateToProfile,
  onViewLikes,
  onViewSaved,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
  const avatarUrl = extractAccountAvatar(user);

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-slate-200 dark:border-neutral-800 bg-white/95 dark:bg-[#0b0b0b]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between transition-colors">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <button
          onClick={onGoHome}
          className="flex items-center text-left group hover:opacity-85 transition-opacity cursor-pointer"
          title="Return to Landing Page"
        >
          <img
            src={isDark ? '/logo.png' : '/logo-light.png'}
            alt="GitToScale"
            className="h-7 sm:h-8 w-auto object-contain transition-transform group-hover:scale-105"
          />
        </button>
      </div>

      {/* Right Controls: navigation and account */}
      <div className="flex items-center gap-2 sm:gap-3">
        <nav aria-label="Primary" className="flex items-center gap-0.5 rounded-full border border-slate-200/80 bg-slate-100/70 p-1 dark:border-neutral-700/70 dark:bg-[#121212]">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white sm:px-3.5"
            aria-label="Go to home page"
          >
            <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <a
            href="/collab"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white sm:px-3.5"
            aria-label="Open collaboration in a new tab"
          >
            <UsersRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Collaborate</span>
            <ArrowUpRight className="hidden h-3 w-3 text-slate-400 dark:text-neutral-500 sm:block" aria-hidden="true" />
          </a>
        </nav>
        {/* User Auth Info & Interactive Profile Menu */}
        {user ? (
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 p-1 sm:pl-2 rounded-full sm:rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer focus:outline-none"
              title="Account and navigation options"
              aria-expanded={isMenuOpen}
            >
              <UserAvatar
                src={avatarUrl}
                name={displayName}
                seed={user?.id || displayName}
                className="w-8 h-8 rounded-full border border-indigo-500/30"
                fallbackClassName="w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-bold uppercase shadow-sm"
              />
              <span className="hidden lg:inline text-xs font-medium text-slate-800 dark:text-neutral-200 max-w-[120px] truncate text-left">
                {displayName}
              </span>
              <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-slate-400 dark:text-neutral-500" />
            </button>

            {/* Profile Dropdown Menu */}
            {isMenuOpen && (
              <div className="absolute right-0 mt-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <UserDropdownMenu
                  user={user}
                  token={token}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onNavigateToProfile={onNavigateToProfile}
                  onViewLikes={onViewLikes}
                  onViewSaved={onViewSaved}
                  onSignOut={onSignOut}
                  onClose={() => setIsMenuOpen(false)}
                  onOpenAuth={onOpenAuth}
                  onOpenSignUp={onOpenSignUp}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {onOpenAuth && (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
            {onOpenSignUp && (
              <button
                onClick={onOpenSignUp}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 shadow-sm transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sign Up</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
