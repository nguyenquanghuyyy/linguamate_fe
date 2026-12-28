'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  GraduationCap,
  Mic,
  Target,
  UserCircle,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';
import { ENGLISH_LEVEL_LABELS, type HealthResponse } from '@/lib/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function checkHealth() {
      try {
        const res = await apiFetch<HealthResponse>('/api/health', {
          skipRefresh: true,
        });
        if (active) {
          setHealth(res);
          setHealthError(null);
        }
      } catch {
        if (active) {
          setHealthError('Không thể kiểm tra trạng thái kết nối máy chủ.');
        }
      } finally {
        if (active) {
          setHealthLoading(false);
        }
      }
    }
    void checkHealth();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Xin chào, {user?.fullName || 'Học viên'}!
            </h1>
            <p className="text-sm text-muted-foreground">
              Tổng quan học tập phát âm tiếng Anh Mỹ (en-US) của bạn.
            </p>
          </div>
          <Link href="/profile">
            <Button variant="outline" size="sm">
              <UserCircle className="h-4 w-4" />
              Cập nhật hồ sơ
            </Button>
          </Link>
        </div>

        {/* Summary cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Trình độ hiện tại
              </CardTitle>
              <GraduationCap className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <p className="text-xl font-semibold">
                {user ? ENGLISH_LEVEL_LABELS[user.englishLevel] : '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Có thể thay đổi bất cứ lúc nào trong trang Hồ sơ.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Mục tiêu học tập
              </CardTitle>
              <Target className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <p className="line-clamp-2 text-sm font-medium">
                {user?.learningGoal || 'Chưa thiết lập mục tiêu học tập.'}
              </p>
              {!user?.learningGoal && (
                <Link
                  href="/profile"
                  className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Đặt mục tiêu ngay →
                </Link>
              )}
            </CardContent>
          </Card>

          <Card className="sm:col-span-2 lg:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Trạng thái hệ thống
              </CardTitle>
              <Activity className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              {healthLoading ? (
                <Skeleton className="h-6 w-32" />
              ) : healthError ? (
                <Badge variant="destructive">Mất kết nối API</Badge>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={health?.status === 'ok' ? 'success' : 'destructive'}>
                    API: {health?.status === 'ok' ? 'Hoạt động' : 'Lỗi'}
                  </Badge>
                  <Badge variant={health?.database === 'up' ? 'success' : 'destructive'}>
                    DB: {health?.database === 'up' ? 'Đã kết nối' : 'Gián đoạn'}
                  </Badge>
                </div>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Kiểm tra trực tiếp qua endpoint <code>/api/health</code>.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Pronunciation progress empty state (GĐ 1 frame -> full stats in GĐ 5) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mic className="h-5 w-5 text-primary" />
              Tiến độ Luyện phát âm
            </CardTitle>
            <CardDescription>
              Thống kê chi tiết và biểu đồ tiến bộ theo ngày/tuần/tháng sẽ được
              tổng hợp tự động sau khi hoàn thiện tính năng Luyện phát âm và Lịch
              sử.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="info">
              Bạn đang ở <strong>Giai đoạn 1 (Nền tảng & Tài khoản)</strong>.
              Hệ thống câu mẫu (≥ 50 câu), ghi âm chấm điểm Azure AI Speech và
              giải thích lỗi tiếng Việt bởi Gemini sẽ được mở ở các giai đoạn
              tiếp theo.
            </Alert>
            <div className="flex flex-wrap gap-3">
              <Link href="/pronunciation">
                <Button variant="secondary" size="sm">
                  Xem khu vực Luyện phát âm
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/profile">
                <Button variant="outline" size="sm">
                  Quản lý hồ sơ & đổi mật khẩu
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
