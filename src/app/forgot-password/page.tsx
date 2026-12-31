'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  PasswordInput,
  PasswordRulesChecklist,
  validatePasswordMessage,
} from '@/components/auth/password-input';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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

type ForgotStep = 'EMAIL' | 'OTP' | 'NEW_PASSWORD';

interface ForgotPasswordApiResponse {
  message: string;
  expiresInMinutes: number;
  cooldownSeconds: number;
}

function ForgotPasswordContent() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';

  const [step, setStep] = useState<ForgotStep>('EMAIL');
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    if (!loading && user) {
      router.replace('/dashboard');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Vui lòng nhập địa chỉ email của bạn.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<ForgotPasswordApiResponse>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          skipRefresh: true,
          body: JSON.stringify({ email: cleanEmail }),
        },
      );
      setEmail(cleanEmail);
      setOtp('');
      setInfoMessage(res.message);
      setCooldownLeft(res.cooldownSeconds || 60);
      setStep('OTP');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể gửi mã OTP lúc này. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownLeft > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      const res = await apiFetch<ForgotPasswordApiResponse>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          skipRefresh: true,
          body: JSON.stringify({ email: email.trim() }),
        },
      );
      setOtp('');
      setInfoMessage(res.message);
      setCooldownLeft(res.cooldownSeconds || 60);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể gửi lại mã OTP lúc này.',
      );
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Vui lòng nhập đủ mã xác thực OTP gồm 6 chữ số.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ valid: boolean; message: string }>(
        '/api/auth/verify-reset-otp',
        {
          method: 'POST',
          skipRefresh: true,
          body: JSON.stringify({
            email: email.trim(),
            otp: cleanOtp,
          }),
        },
      );
      setOtp(cleanOtp);
      setInfoMessage(res.message);
      setStep('NEW_PASSWORD');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Mã xác thực OTP không hợp lệ hoặc đã hết hạn.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pwdError = validatePasswordMessage(
      newPassword,
      email,
      'Mật khẩu mới',
    );
    if (pwdError) {
      setError(pwdError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        skipRefresh: true,
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        }),
      });
      router.replace(
        `/login?reason=password_reset&email=${encodeURIComponent(email.trim())}`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể đặt lại mật khẩu mới. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <Link
          href="/"
          className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
        >
          LM
        </Link>
        <div className="flex justify-center">
          <Badge variant="secondary" className="text-[11px]">
            Bước {step === 'EMAIL' ? '1/3' : step === 'OTP' ? '2/3' : '3/3'}
          </Badge>
        </div>
        <CardTitle className="text-2xl">Khôi phục mật khẩu</CardTitle>
        <CardDescription>
          {step === 'EMAIL' &&
            'Nhập email tài khoản Học viên của bạn để nhận mã OTP 6 chữ số qua Gmail.'}
          {step === 'OTP' &&
            'Kiểm tra hộp thư Gmail (kể cả mục Thư rác/Quảng cáo) và nhập mã OTP gồm 6 chữ số.'}
          {step === 'NEW_PASSWORD' &&
            'Thiết lập mật khẩu mới an toàn cho tài khoản học viên của bạn.'}
        </CardDescription>
      </CardHeader>

      {step === 'EMAIL' && (
        <form onSubmit={handleRequestOtp}>
          <CardContent className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email tài khoản đã đăng ký</Label>
              <Input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                placeholder="ban@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Chính sách bảo mật: Chức năng khôi phục qua OTP chỉ áp dụng cho{' '}
                <strong>Tài khoản Học viên (Learner)</strong>. Tài khoản Quản
                trị viên (Admin) chỉ đổi mật khẩu khi đang đăng nhập hoặc qua
                cấu hình máy chủ.
              </span>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              <Mail className="h-4 w-4" />
              {submitting ? 'Đang gửi mã OTP...' : 'Gửi mã OTP về Gmail'}
            </Button>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại trang Đăng nhập
            </Link>
          </CardFooter>
        </form>
      )}

      {step === 'OTP' && (
        <form onSubmit={handleVerifyOtp}>
          <CardContent className="space-y-4">
            {infoMessage && !error && (
              <Alert variant="success">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMessage}</span>
                </div>
              </Alert>
            )}
            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  Email nhận mã: <strong className="text-foreground">{email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('EMAIL');
                  }}
                  className="shrink-0 font-medium text-primary hover:underline"
                >
                  Đổi email
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="otp-code">Mã xác thực OTP (6 chữ số)</Label>
              <Input
                id="otp-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                autoComplete="one-time-code"
                placeholder="123456"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                disabled={submitting}
                className="text-center font-mono text-xl font-bold tracking-[0.45em]"
              />
              <p className="text-[11px] text-muted-foreground">
                Mã có hiệu lực trong 10 phút và tự động hủy nếu nhập sai quá 5 lần.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Chưa nhận được thư?</span>
              <button
                type="button"
                disabled={cooldownLeft > 0 || resending || submitting}
                onClick={() => void handleResendOtp()}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resending
                  ? 'Đang gửi lại...'
                  : cooldownLeft > 0
                    ? `Gửi lại mã sau ${cooldownLeft}s`
                    : 'Gửi lại mã OTP'}
              </button>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button
              type="submit"
              className="w-full"
              disabled={submitting || otp.length !== 6}
            >
              {submitting ? 'Đang kiểm tra mã...' : 'Xác nhận mã OTP'}
            </Button>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại trang Đăng nhập
            </Link>
          </CardFooter>
        </form>
      )}

      {step === 'NEW_PASSWORD' && (
        <form onSubmit={handleResetPassword}>
          <CardContent className="space-y-4">
            {infoMessage && !error && (
              <Alert variant="success">{infoMessage}</Alert>
            )}
            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="space-y-2">
              <Label htmlFor="newPassword">Mật khẩu mới</Label>
              <PasswordInput
                id="newPassword"
                required
                autoFocus
                autoComplete="new-password"
                placeholder="Ít nhất 8 ký tự, gồm chữ và số"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={submitting}
              />
              <PasswordRulesChecklist password={newPassword} email={email} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Xác nhận mật khẩu mới</Label>
              <PasswordInput
                id="confirmPassword"
                required
                autoComplete="new-password"
                placeholder="Nhập lại mật khẩu mới"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
              />
              {confirmMismatch && (
                <p className="text-xs font-medium text-destructive">
                  Mật khẩu mới xác nhận chưa khớp.
                </p>
              )}
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              <KeyRound className="h-4 w-4" />
              {submitting ? 'Đang lưu mật khẩu mới...' : 'Đặt lại mật khẩu'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep('OTP');
              }}
              className="text-xs text-muted-foreground hover:text-primary"
            >
              ← Nhập lại mã OTP khác
            </button>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-sky-50/70 to-background px-4 py-10">
      <Suspense
        fallback={
          <Card className="w-full max-w-md p-8 text-center text-sm text-muted-foreground">
            Đang tải biểu mẫu khôi phục mật khẩu...
          </Card>
        }
      >
        <ForgotPasswordContent />
      </Suspense>
    </div>
  );
}
