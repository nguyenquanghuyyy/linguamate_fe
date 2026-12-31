'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { PasswordInput } from '@/components/auth/password-input';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiFetch } from '@/lib/api';
import type { UserProfile } from '@/lib/types';

function resolveSafePostLoginPath(
  nextParam: string | null,
  role: UserProfile['role'],
): string {
  if (
    !nextParam ||
    !nextParam.startsWith('/') ||
    nextParam.startsWith('//') ||
    nextParam.startsWith('/login') ||
    nextParam.startsWith('/register') ||
    nextParam.startsWith('/forgot-password')
  ) {
    return '/dashboard';
  }
  if (nextParam.startsWith('/admin') && role !== 'ADMIN') {
    return '/dashboard';
  }
  return nextParam;
}

function getReasonNotice(reason: string | null): string | null {
  switch (reason) {
    case 'password_changed':
      return 'Đổi mật khẩu thành công. Toàn bộ phiên đăng nhập cũ đã được thu hồi, vui lòng đăng nhập lại bằng mật khẩu mới.';
    case 'password_reset':
      return 'Đặt lại mật khẩu mới thành công! Toàn bộ phiên cũ đã được thu hồi, bạn có thể đăng nhập ngay bên dưới.';
    case 'logged_out':
      return 'Bạn đã đăng xuất an toàn khỏi hệ thống.';
    default:
      return null;
  }
}

function LoginFormContent() {
  const { user, loading, setUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const nextParam = searchParams.get('next');
  const reasonParam = searchParams.get('reason');
  const prefillEmail = searchParams.get('email') ?? '';

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (prefillEmail) {
      setEmail((prev) => prev || prefillEmail);
    }
  }, [prefillEmail]);

  useEffect(() => {
    if (!loading && user) {
      router.replace(resolveSafePostLoginPath(nextParam, user.role));
    }
  }, [loading, user, nextParam, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError('Vui lòng nhập địa chỉ email.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });
      setUser(res.user);
      router.replace(resolveSafePostLoginPath(nextParam, res.user.role));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể đăng nhập lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const reasonNotice = getReasonNotice(reasonParam);
  const forgotHref = email.trim()
    ? `/forgot-password?email=${encodeURIComponent(email.trim())}`
    : '/forgot-password';

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <Link
          href="/"
          className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
        >
          LM
        </Link>
        <CardTitle className="text-2xl">Đăng nhập LinguaMate</CardTitle>
        <CardDescription>
          Tiếp tục lộ trình học tiếng Anh Mỹ hoặc truy cập bảng quản trị của bạn.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {reasonNotice && !error && (
            <Alert variant="success">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{reasonNotice}</span>
              </div>
            </Alert>
          )}

          {error && <Alert variant="destructive">{error}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="ban@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Link
                href={forgotHref}
                className="text-xs font-medium text-primary hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <PasswordInput
              id="password"
              required
              autoComplete="current-password"
              placeholder="Nhập mật khẩu của bạn"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Chưa có tài khoản học viên?{' '}
            <Link
              href="/register"
              className="font-medium text-primary hover:underline"
            >
              Đăng ký miễn phí
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-sky-50/70 to-background px-4 py-10">
      <Suspense
        fallback={
          <Card className="w-full max-w-md p-8 text-center text-sm text-muted-foreground">
            Đang tải biểu mẫu đăng nhập...
          </Card>
        }
      >
        <LoginFormContent />
      </Suspense>
    </div>
  );
}
