'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Save, UserCheck } from 'lucide-react';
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
  const { user, setUser } = useAuth();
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
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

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
    setPwdSuccess(null);

    if (newPassword.length < 8 || !/(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      setPwdError('Mật khẩu mới phải có ít nhất 8 ký tự, gồm chữ cái và chữ số.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwdError('Mật khẩu mới xác nhận không khớp.');
      return;
    }

    setPwdSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      setPwdSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      // Giữ thông báo thành công hiển thị 1.8s trước khi xóa trạng thái đăng nhập và chuyển về /login
      redirectTimerRef.current = setTimeout(() => {
        setUser(null);
        router.replace('/login');
      }, 1800);
    } catch (err) {
      setPwdError(
        err instanceof ApiError
          ? err.message
          : 'Không thể đổi mật khẩu lúc này.',
      );
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hồ sơ & Bảo mật</h1>
          <p className="text-sm text-muted-foreground">
            Cập nhật thông tin cá nhân, trình độ tiếng Anh, mục tiêu học và mật
            khẩu đăng nhập.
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
              <Badge variant="secondary">
                Vai trò: {user?.role === 'ADMIN' ? 'Quản trị viên' : 'Người học'}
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
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Đổi mật khẩu
            </CardTitle>
            <CardDescription>
              Sau khi đổi mật khẩu thành công, toàn bộ phiên đăng nhập cũ sẽ bị
              thu hồi để đảm bảo an toàn.
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleChangePassword}>
            <CardContent className="space-y-4">
              {pwdError && <Alert variant="destructive">{pwdError}</Alert>}
              {pwdSuccess && <Alert variant="success">{pwdSuccess}</Alert>}

              <div className="space-y-1.5">
                <Label htmlFor="currentPassword">Mật khẩu hiện tại</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={pwdSaving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="newPassword">Mật khẩu mới</Label>
                <Input
                  id="newPassword"
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="Ít nhất 8 ký tự, gồm chữ cái và chữ số"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={pwdSaving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmNewPassword">Xác nhận mật khẩu mới</Label>
                <Input
                  id="confirmNewPassword"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  disabled={pwdSaving}
                />
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" variant="secondary" disabled={pwdSaving}>
                {pwdSaving ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
