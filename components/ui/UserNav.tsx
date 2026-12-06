'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useAuth } from '@/hooks/useAuth';
import { User, LogOut, LayoutDashboard, ChevronDown, Calendar, Mail, Shirt } from 'lucide-react';

export function UserNav() {
  const { user, isLoading } = useCurrentUser();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownRef]);

  const { signOut, client } = useAuth();

  const handleLogout = async () => {
    await signOut();
    // Supabase mode: /login (as before). Local mode: / (Phase 29).
    router.push(client.afterSignOutPath);
  };

  if (isLoading) {
    return (
      <div className="w-8 h-8 rounded-full bg-muted animate-pulse" />
    );
  }

  if (!user) {
    return (
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Menu akun"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          className="flex items-center gap-2 focus:outline-none group"
        >
          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center border border-border group-hover:border-primary/50 transition-colors">
            <User className="w-4 h-4 text-foreground/70" aria-hidden />
          </div>
          <span className="hidden sm:inline text-sm font-medium text-foreground/80 group-hover:text-foreground transition-colors">
            Guest
          </span>
          <ChevronDown className={`hidden sm:block w-4 h-4 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-44 bg-card rounded-md shadow-lg py-1 border border-border z-50 ring-1 ring-black/5">
            <Link
              href="/login"
              className="block px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors"
              onClick={() => setIsOpen(false)}
            >
              Masuk
            </Link>
            <Link
              href="/signup"
              className="block px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors"
              onClick={() => setIsOpen(false)}
            >
              Daftar
            </Link>
          </div>
        )}
      </div>
    );
  }

  const isAdmin = user?.role === 'admin_kpoti';

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Menu akun ${user?.full_name || user?.email || ''}`.trim()}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="flex items-center gap-2 focus:outline-none group"
      >
        <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center overflow-hidden border border-border group-hover:border-primary/50 transition-colors">
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <User className="w-4 h-4 text-foreground/70" aria-hidden />
          )}
        </div>
        <span className="hidden sm:inline text-sm font-medium text-foreground/80 group-hover:text-foreground transition-colors max-w-[100px] truncate">
          {user?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'User'}
        </span>
        <ChevronDown className={`hidden sm:block w-4 h-4 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-card rounded-md shadow-lg py-1 border border-border z-50 ring-1 ring-black/5">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-medium text-foreground truncate">{user?.full_name || 'User'}</p>
            <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            {user?.role && (
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary-text uppercase tracking-wide">
                {user.role === 'admin_kpoti' ? 'Admin' : user.role === 'pakar' ? 'Pakar' : 'Pengguna'}
              </span>
            )}
          </div>

          <div className="py-1">
            {isAdmin && (
              <Link
                href="/admin/dashboard"
                className="flex items-center gap-2 px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors w-full text-left"
                onClick={() => setIsOpen(false)}
              >
                <LayoutDashboard className="w-4 h-4" />
                Admin Panel
              </Link>
            )}

            <Link
              href="/profile"
              className="flex items-center gap-2 px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors w-full text-left"
              onClick={() => setIsOpen(false)}
            >
              <User className="w-4 h-4" />
              Profil Saya
            </Link>

            <Link
              href="/profile/karakter"
              className="flex items-center gap-2 px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors w-full text-left"
              onClick={() => setIsOpen(false)}
            >
              <Shirt className="w-4 h-4" />
              Karakter
            </Link>

            <Link
              href="/calendar/my"
              className="flex items-center gap-2 px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors w-full text-left"
              onClick={() => setIsOpen(false)}
            >
              <Calendar className="w-4 h-4" />
              Jadwal Saya
            </Link>

            <Link
              href="/calendar/invites"
              className="flex items-center gap-2 px-4 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/50 transition-colors w-full text-left"
              onClick={() => setIsOpen(false)}
            >
              <Mail className="w-4 h-4" />
              Undangan Kalender
            </Link>
          </div>

          <div className="py-1 border-t border-border">
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 w-full text-left transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
