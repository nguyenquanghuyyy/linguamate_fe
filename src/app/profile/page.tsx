'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Save, ShieldCheck, UserCheck } from 'lucide-react';
import {
  PasswordInput,
  PasswordRulesChecklist,
  validatePasswordMessage,
} from '@/components/auth/password-input';
import { AppShell } from '@/components/layout/app-shell';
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
import { Textarea } from '@/components/ui/textarea';
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  type EnglishLevel,
  type UserProfile,
} from '@/lib/types';

export default function ProfilePage() {
  const { user, setUser, markIntentionalSignOut } = useAuth();
  const router = useRouter();

  // AUTH-04: Profile state
  const [fullName, setFullName] = useState('');
  const [englishLevel, setEnglishLevel] = useState<EnglishLevel>('BEGINNER');
  const [learningGoal, setLearningGoal] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // AUTH-05: Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName ?? '');
      setEnglishLevel(user.englishLevel);
      setLearningGoal(user.learningGoal ?? '');
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileSaving(true);

    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>(
        '/api/users/me',
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            englishLevel,
            learningGoal: learningGoal.trim(),
          }),
        },
      );
      setUser(res.user);
      setProfileSuccess(res.message || 'Cập nhật hồ sơ thành công.');
    } catch (err) {
      setProfileError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật hồ sơ lúc này.',
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);

    if (!currentPassword) {
      setPwdError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (currentPassword === newPassword) {
      setPwdError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    const validationMsg = validatePasswordMessage(
      newPassword,
      user?.email,
      'Mật khẩu mới',
    );
    if (validationMsg) {
      setPwdError(validationMsg);
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPwdError('Mật khẩu mới xác nhận không khớp.');
      return;
    }

    setPwdSaving(true);
    try {
      const currentEmail = user?.email ?? '';
      await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        skipRefresh: true,
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      // Đánh dấu đăng xuất chủ động để AppShell không ghi đè URL thành ?next=/profile,
      // xóa ngay trạng thái phiên trên client khớp với cookie đã xóa và đưa sang /login kèm thông báo.
      markIntentionalSignOut();
      setUser(null);
      const emailParam = currentEmail
        ? `&email=${encodeURIComponent(currentEmail)}`
        : '';
      router.replace(`/login?reason=password_changed${emailParam}`);
    } catch (err) {
      setPwdError(
        err instanceof ApiError
          ? err.message
          : 'Không thể đổi mật khẩu lúc này.',
      );
      setPwdSaving(false);
    }
  };

  const confirmMismatch =
    confirmNewPassword.length > 0 && newPassword !== confirmNewPassword;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hồ sơ &amp; Bảo mật</h1>
          <p className="text-sm text-muted-foreground">
            Cập nhật thông tin cá nhân, trình độ tiếng Anh, mục tiêu học và bảo
            mật mật khẩu đăng nhập.
          </p>
        </div>

        {/* AUTH-04: Quản lý hồ sơ */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-primary" />
                  Thông tin hồ sơ
                </CardTitle>
                <CardDescription>
                  Email tài khoản: <strong>{user?.email}</strong>
                </CardDescription>
              </div>
              <Badge variant={user?.role === 'ADMIN' ? 'default' : 'secondary'}>
                Vai trò:{' '}
                {user?.role === 'ADMIN' ? 'Quản trị viên (Admin)' : 'Người học (Learner)'}
              </Badge>
            </div>
          </CardHeader>

          <form onSubmit={handleSaveProfile}>
            <CardContent className="space-y-4">
              {profileError && <Alert variant="destructive">{profileError}</Alert>}
              {profileSuccess && <Alert variant="success">{profileSuccess}</Alert>}

              <div className="space-y-1.5">
                <Label htmlFor="fullName">Họ và tên</Label>
                <Input
                  id="fullName"
                  type="text"
                  maxLength={100}
                  placeholder="Nhập họ tên của bạn"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={profileSaving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="englishLevel">Trình độ tiếng Anh hiện tại</Label>
                <select
                  id="englishLevel"
                  value={englishLevel}
                  onChange={(e) => setEnglishLevel(e.target.value as EnglishLevel)}
                  disabled={profileSaving}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {(Object.keys(ENGLISH_LEVEL_LABELS) as EnglishLevel[]).map(
                    (level) => (
                      <option key={level} value={level}>
                        {ENGLISH_LEVEL_LABELS[level]}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="learningGoal">Mục tiêu học tập</Label>
                <Textarea
                  id="learningGoal"
                  maxLength={300}
                  placeholder="Ví dụ: Luyện phát âm chuẩn Anh Mỹ để phỏng vấn công việc trong 3 tháng tới."
                  value={learningGoal}
                  onChange={(e) => setLearningGoal(e.target.value)}
                  disabled={profileSaving}
                />
                <p className="text-right text-xs text-muted-foreground">
                  {learningGoal.length}/300 ký tự
                </p>
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" disabled={profileSaving}>
                <Save className="h-4 w-4" />
                {profileSaving ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* AUTH-05: Đổi mật khẩu */}
        <Card>
          <CardHeader className="space-y-2">
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Đổi mật khẩu đăng nhập
            </CardTitle>
            <CardDescription>
              Sau khi đổi mật khẩu thành công, toàn bộ phiên đăng nhập cũ trên
              mọi thiết bị (bao gồm cả access token đang còn hạn) sẽ bị thu hồi
              ngay lập tức.
            </CardDescription>
            {user?.role === 'ADMIN' && (
              <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <span>
                  <strong>Chế độ bảo vệ tài khoản Quản trị viên:</strong> Tài
                  khoản Admin không cho phép đặt lại mật khẩu qua biểu mẫu Quên
                  mật khẩu công khai trên web. Vui lòng ghi nhớ mật khẩu mới sau
                  khi cập nhật.
                </span>
              </div>
            )}
          </CardHeader>

          <form onSubmit={handleChangePassword}>
            <CardContent className="space-y-4">
              {pwdError && <Alert variant="destructive">{pwdError}</Alert>}

              <div className="space-y-1.5">
                <Label htmlFor="currentPassword">Mật khẩu hiện tại</Label>
                <PasswordInput
                  id="currentPassword"
                  required
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu đang sử dụng"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={pwdSaving}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newPassword">Mật khẩu mới</Label>
                <PasswordInput
                  id="newPassword"
                  required
                  autoComplete="new-password"
                  placeholder="Ít nhất 8 ký tự, gồm chữ cái và chữ số"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={pwdSaving}
                />
                <PasswordRulesChecklist
                  password={newPassword}
                  email={user?.email}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmNewPassword">Xác nhận mật khẩu mới</Label>
                <PasswordInput
                  id="confirmNewPassword"
                  required
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  disabled={pwdSaving}
                />
                {confirmMismatch && (
                  <p className="text-xs font-medium text-destructive">
                    Mật khẩu mới xác nhận chưa khớp.
                  </p>
                )}
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" variant="secondary" disabled={pwdSaving}>
                <KeyRound className="h-4 w-4" />
                {pwdSaving ? 'Đang cập nhật & thu hồi phiên cũ...' : 'Đổi mật khẩu'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
