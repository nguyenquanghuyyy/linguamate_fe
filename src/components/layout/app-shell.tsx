'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AudioLines,
  BookOpen,
  Bot,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SrsPopupTrigger } from '@/components/vocabulary/srs-popup-trigger';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { href: '/pronunciation', label: 'Luyện phát âm', icon: Mic },
  { href: '/conversation', label: 'Hội thoại giọng nói', icon: AudioLines },
  { href: '/vocabulary', label: 'Từ vựng', icon: BookOpen },
  { href: '/grammar', label: 'Ngữ pháp', icon: FileText },
  { href: '/ai-tutor', label: 'Gia sư AI (Hỏi đáp)', icon: Bot },
  { href: '/history', label: 'Lịch sử luyện tập', icon: History },
  { href: '/profile', label: 'Hồ sơ & Bảo mật', icon: UserCircle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, isIntentionalSignOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!loading && !user && !isIntentionalSignOut()) {
      const nextQuery =
        pathname && pathname !== '/dashboard'
          ? `?next=${encodeURIComponent(pathname)}`
          : '';
      router.replace(`/login${nextQuery}`);
    }
  }, [loading, user, pathname, router, isIntentionalSignOut]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await logout();
    router.replace('/login?reason=logged_out');
  };

  const navItems =
    user?.role === 'ADMIN'
      ? [
          ...NAV_ITEMS,
          { href: '/admin', label: 'Quản trị nội dung', icon: ShieldCheck },
        ]
      : NAV_ITEMS;

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          <Skeleton className="h-12 w-56" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Top Navbar: đẩy sát 2 bên trái & phải */}
      <header className="sticky top-0 z-30 w-full border-b bg-card/95 backdrop-blur">
        <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
            <Link
              href="/dashboard"
              className="flex items-center gap-2 font-bold text-primary"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm text-primary-foreground">
                LM
              </span>
              <span className="text-lg tracking-tight">LinguaMate</span>
            </Link>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Icon góc trên bên phải mở Popup Spaced Repetition 8 bậc */}
            <SrsPopupTrigger />

            <div className="hidden h-6 w-px bg-border sm:block" />

            <div className="hidden text-right sm:block">
              <p className="flex items-center justify-end gap-1.5 text-sm font-medium leading-tight">
                {user.role === 'ADMIN' && (
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                    Admin
                  </span>
                )}
                <span>{user.fullName || 'Học viên'}</span>
              </p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">
                {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
              </span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main layout: Sidebar sát mép trái + Nội dung chính */}
      <div className="flex w-full min-h-[calc(100vh-4rem)]">
        {/* Desktop Sidebar sát mép trái */}
        <aside className="hidden w-60 shrink-0 border-r bg-card/70 md:block">
          <nav className="sticky top-16 space-y-1 p-3.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== '/dashboard' &&
                  pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-x-0 top-16 z-20 border-b bg-card p-4 shadow-md md:hidden">
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' &&
                    pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* Page Content */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
