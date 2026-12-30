'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  AudioLines,
  Award,
  BarChart3,
  BookCheck,
  BookOpen,
  Bot,
  FileText,
  Flame,
  History,
  Mic,
  TrendingDown,
  TrendingUp,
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
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  SENTENCE_TOPIC_LABELS,
  type DashboardOverviewResponse,
  type DashboardProgressPeriod,
  type DashboardProgressResponse,
  type HealthResponse,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const PERIOD_TABS: Array<{ value: DashboardProgressPeriod; label: string }> = [
  { value: 'day', label: '7 ngày' },
  { value: 'week', label: '8 tuần' },
  { value: 'month', label: '6 tháng' },
];

function formatDateTimeVi(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function scoreBarColor(score: number): string {
  if (score >= 80) return 'bg-emerald-600';
  if (score >= 60) return 'bg-amber-500';
  return 'bg-red-500';
}

function scoreBadgeVariant(score: number): 'success' | 'warning' | 'destructive' {
  if (score >= 80) return 'success';
  if (score >= 60) return 'warning';
  return 'destructive';
}

export default function DashboardPage() {
  const { user } = useAuth();

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(
    null,
  );
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [period, setPeriod] = useState<DashboardProgressPeriod>('day');
  const [progress, setProgress] = useState<DashboardProgressResponse | null>(
    null,
  );
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const progressReqSeqRef = useRef(0);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const res = await apiFetch<DashboardOverviewResponse>(
        '/api/dashboard/overview',
      );
      setOverview(res);
    } catch (err) {
      setOverviewError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải dữ liệu tổng quan học tập.',
      );
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadProgress = useCallback(async (selectedPeriod: DashboardProgressPeriod) => {
    const reqId = ++progressReqSeqRef.current;
    setProgressLoading(true);
    setProgressError(null);
    try {
      const res = await apiFetch<DashboardProgressResponse>(
        `/api/dashboard/progress?period=${selectedPeriod}`,
      );
      if (reqId !== progressReqSeqRef.current) return;
      setProgress(res);
    } catch (err) {
      if (reqId !== progressReqSeqRef.current) return;
      setProgressError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải biểu đồ tiến bộ lúc này.',
      );
    } finally {
      if (reqId === progressReqSeqRef.current) {
        setProgressLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    apiFetch<HealthResponse>('/api/health', { skipRefresh: true })
      .then((res) => setHealth(res))
      .catch(() => setHealth(null));
  }, [loadOverview]);

  useEffect(() => {
    void loadProgress(period);
  }, [period, loadProgress]);

  const pron = overview?.pronunciation;
  const coveragePercent =
    pron && pron.totalActiveSentences > 0
      ? Math.round(
        (pron.uniqueSentencesPracticed / pron.totalActiveSentences) * 100,
      )
      : 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Xin chào, {user?.fullName || 'Học viên'}!
            </h1>
            <p className="text-sm text-muted-foreground">
              Tổng quan tiến độ <strong>Luyện phát âm tiếng Anh Mỹ (en-US)</strong>{' '}
              — Trình độ:{' '}
              <strong>
                {user ? ENGLISH_LEVEL_LABELS[user.englishLevel] : '—'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/pronunciation">
              <Button size="sm">
                <Mic className="h-4 w-4" />
                Luyện phát âm
              </Button>
            </Link>
            <Link href="/conversation">
              <Button variant="secondary" size="sm">
                <AudioLines className="h-4 w-4" />
                Hội thoại AI
              </Button>
            </Link>
            <Link href="/ai-tutor">
              <Button variant="secondary" size="sm">
                <Bot className="h-4 w-4" />
                Gia sư AI
              </Button>
            </Link>
            <Link href="/vocabulary">
              <Button variant="secondary" size="sm">
                <BookOpen className="h-4 w-4" />
                Học từ vựng
              </Button>
            </Link>
            <Link href="/grammar">
              <Button variant="secondary" size="sm">
                <FileText className="h-4 w-4" />
                Ngữ pháp
              </Button>
            </Link>
            <Link href="/profile">
              <Button variant="outline" size="sm">
                <UserCircle className="h-4 w-4" />
                Hồ sơ
              </Button>
            </Link>
          </div>
        </div>

        {overviewError && (
          <Alert
            variant="destructive"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>{overviewError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadOverview()}
            >
              Thử tải lại
            </Button>
          </Alert>
        )}

        {/* DASH-01: 4 Real KPI Cards (Pronunciation only in MVP Đợt 1) */}
        {overviewLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tổng lần luyện phát âm
                </CardTitle>
                <Mic className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{pron?.totalAttempts ?? 0}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Hôm nay: <strong>{pron?.attemptsToday ?? 0}</strong> lần luyện
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Điểm phát âm trung bình
                </CardTitle>
                <Award className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {pron?.averageScores
                    ? `${pron.averageScores.pronunciation}/100`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Cao nhất:{' '}
                  <strong>
                    {pron?.bestPronunciationScore !== null &&
                      pron?.bestPronunciationScore !== undefined
                      ? `${pron.bestPronunciationScore}đ`
                      : 'Chưa có'}
                  </strong>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Độ phủ câu mẫu
                </CardTitle>
                <BookCheck className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {pron?.uniqueSentencesPracticed ?? 0}/
                  {pron?.totalActiveSentences ?? 0}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${coveragePercent}%` }}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Chuỗi ngày luyện tập
                </CardTitle>
                <Flame className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {pron?.streakDays ?? 0} ngày
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Còn{' '}
                  <strong>
                    {overview?.quota.pronunciationRemaining ?? 0}/
                    {overview?.quota.pronunciationLimit ?? 20}
                  </strong>{' '}
                  lượt chấm hôm nay
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Sub-metrics average bar (if user has attempts) */}
        {pron?.averageScores && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Chỉ số trung bình các kỹ năng phát âm (từ Azure AI Speech)
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  label: 'Độ chính xác (Accuracy)',
                  value: pron.averageScores.accuracy,
                },
                {
                  label: 'Độ trôi chảy (Fluency)',
                  value: pron.averageScores.fluency,
                },
                {
                  label: 'Độ đầy đủ (Completeness)',
                  value: pron.averageScores.completeness,
                },
              ].map((m) => (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{m.label}</span>
                    <span className="font-semibold">{m.value}/100</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn('h-full', scoreBarColor(m.value))}
                      style={{ width: `${Math.min(100, m.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* DASH-01 Extension: Grammar Progress Card */}
        {overview?.grammar && (
          <Card>
            <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="h-5 w-5 text-primary" />
                  Tiến độ Ngữ pháp tiếng Anh
                </CardTitle>
                <CardDescription>
                  Mức độ nắm vững từng chủ điểm ngữ pháp, bài cần ôn lại và điểm
                  bài tập thực tế.
                </CardDescription>
              </div>
              <Link href="/grammar">
                <Button variant="outline" size="sm">
                  Mở kho Ngữ pháp
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Chủ điểm đã nắm vững
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-700">
                  {overview.grammar.masteredLessons}/
                  {overview.grammar.totalLessons}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Đang củng cố (60–79%)
                </p>
                <p className="mt-1 text-xl font-bold">
                  {overview.grammar.inProgressLessons} bài
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Cần học lại (&lt; 60%)
                </p>
                <p className="mt-1 text-xl font-bold text-amber-600">
                  {overview.grammar.needsReviewLessons} bài
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Bài tập đã nộp ({overview.grammar.attemptCount} lượt)
                </p>
                <p className="mt-1 text-xl font-bold">
                  {overview.grammar.avgScorePercent !== null
                    ? `${overview.grammar.avgScorePercent}%`
                    : '—'}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* DASH-01 Extension: Vocabulary Progress Card */}
        {overview?.vocabulary && (
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="h-5 w-5 text-primary" />
                  Tiến độ Từ vựng tiếng Anh
                </CardTitle>
                <CardDescription>
                  Theo dõi số từ đã thuộc, danh sách cần ôn lại và điểm kiểm tra
                  từ vựng.
                </CardDescription>
              </div>
              <Link href="/vocabulary">
                <Button variant="outline" size="sm">
                  Mở kho Từ vựng
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Từ đã thuộc</p>
                <p className="mt-1 text-xl font-bold">
                  {overview.vocabulary.masteredWords}/
                  {overview.vocabulary.totalWords}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Từ cần ôn lại</p>
                <p className="mt-1 text-xl font-bold text-amber-600">
                  {overview.vocabulary.needsReviewCount} từ
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Từ yêu thích</p>
                <p className="mt-1 text-xl font-bold">
                  {overview.vocabulary.favoriteCount} từ
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Kiểm tra từ vựng ({overview.vocabulary.quizCount} bài)
                </p>
                <p className="mt-1 text-xl font-bold">
                  {overview.vocabulary.avgQuizScore !== null
                    ? `${overview.vocabulary.avgQuizScore}%`
                    : '—'}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* DASH-01 Extension: Voice Conversation Progress Card */}
        {overview?.voiceConversation && (
          <Card>
            <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AudioLines className="h-5 w-5 text-primary" />
                  Tiến độ Hội thoại giọng nói AI (Gemini Live)
                </CardTitle>
                <CardDescription>
                  Số phiên hội thoại đóng vai tiếng Anh Mỹ hai chiều và tổng số
                  lượt trao đổi giọng nói.
                </CardDescription>
              </div>
              <Link href="/conversation">
                <Button variant="outline" size="sm">
                  Bắt đầu hội thoại
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Tổng phiên hội thoại
                </p>
                <p className="mt-1 text-xl font-bold">
                  {overview.voiceConversation.totalSessions} phiên
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Phiên đã hoàn tất
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-700">
                  {overview.voiceConversation.completedSessions} phiên
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Tổng lượt nói hai chiều
                </p>
                <p className="mt-1 text-xl font-bold text-primary">
                  {overview.voiceConversation.totalTurns} lượt
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">
                  Tổng thời lượng đàm thoại
                </p>
                <p className="mt-1 text-xl font-bold">
                  {Math.round(
                    overview.voiceConversation.totalDurationSeconds,
                  )}
                  s
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* DASH-02: Progress Chart by Day / Week / Month */}
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <BarChart3 className="h-5 w-5 text-primary" />
                Thống kê tiến bộ phát âm
              </CardTitle>
              <CardDescription>
                Điểm trung bình và số lượt luyện được tính trực tiếp từ lịch sử
                thực tế trong cơ sở dữ liệu.
              </CardDescription>
            </div>

            <div className="inline-flex rounded-lg border bg-muted/40 p-1">
              {PERIOD_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setPeriod(tab.value)}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    period === tab.value
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {progressError && (
              <Alert variant="destructive">{progressError}</Alert>
            )}

            {progressLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : !progress || progress.totalAttemptsInPeriod === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-12 text-center">
                <BarChart3 className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">
                  Chưa có dữ liệu luyện tập trong khoảng thời gian này
                </p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Hoàn thành ít nhất 1 lần chấm phát âm để xem biểu đồ điểm và xu
                  hướng tiến bộ của bạn.
                </p>
                <Link href="/pronunciation" className="mt-4">
                  <Button size="sm">
                    Bắt đầu luyện phát âm
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      Tổng lượt trong kỳ:{' '}
                      <strong className="text-foreground">
                        {progress.totalAttemptsInPeriod}
                      </strong>
                    </span>
                    <span>
                      Điểm TB trong kỳ:{' '}
                      <strong className="text-foreground">
                        {progress.avgPronunciationInPeriod}/100
                      </strong>
                    </span>
                  </div>

                  <div>
                    {progress.trend.direction === 'up' && (
                      <Badge variant="success">
                        <TrendingUp className="mr-1 h-3.5 w-3.5" />
                        Tiến bộ +{progress.trend.delta} điểm
                      </Badge>
                    )}
                    {progress.trend.direction === 'down' && (
                      <Badge variant="warning">
                        <TrendingDown className="mr-1 h-3.5 w-3.5" />
                        Giảm {progress.trend.delta} điểm
                      </Badge>
                    )}
                    {progress.trend.direction === 'stable' && (
                      <Badge variant="secondary">Phong độ ổn định</Badge>
                    )}
                    {progress.trend.direction === 'insufficient_data' && (
                      <Badge variant="outline">
                        Cần luyện thêm mốc thời gian để tính xu hướng
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Responsive Column Chart */}
                <div className="overflow-x-auto pt-2">
                  <div className="grid min-w-[480px] grid-flow-col auto-cols-fr items-end gap-3 rounded-xl border bg-card p-4">
                    {progress.buckets.map((bucket) => {
                      const score = bucket.avgPronunciation;
                      const heightPx =
                        score !== null ? Math.max(14, Math.round(score * 1.6)) : 6;
                      return (
                        <div
                          key={bucket.key}
                          className="flex flex-col items-center gap-1.5"
                          title={
                            score !== null
                              ? `${bucket.label}: ${score}đ (${bucket.attemptCount} lần) | Acc ${bucket.avgAccuracy} · Flu ${bucket.avgFluency} · Comp ${bucket.avgCompleteness}`
                              : `${bucket.label}: 0 lần luyện`
                          }
                        >
                          <span className="text-[11px] font-semibold tabular-nums text-foreground">
                            {score !== null ? `${score}` : '—'}
                          </span>
                          <div className="flex h-[168px] w-full max-w-[44px] items-end justify-center rounded-md bg-secondary/50 p-1">
                            <div
                              className={cn(
                                'w-full rounded transition-all',
                                score !== null
                                  ? scoreBarColor(score)
                                  : 'bg-muted-foreground/20',
                              )}
                              style={{ height: `${heightPx}px` }}
                            />
                          </div>
                          <span className="text-center text-[11px] font-medium text-muted-foreground">
                            {bucket.label}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {bucket.attemptCount} lần
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Bottom grid: Recent Activities + Goal & Health */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <History className="h-4 w-4 text-primary" />
                  Hoạt động luyện phát âm gần đây
                </CardTitle>
                <CardDescription>
                  5 lần luyện gần nhất được lưu trong tài khoản của bạn.
                </CardDescription>
              </div>
              <Link href="/history">
                <Button variant="ghost" size="sm">
                  Xem tất cả
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {overviewLoading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : !overview || overview.recentActivities.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Chưa có hoạt động nào. Hãy bắt đầu đọc câu mẫu đầu tiên của
                  bạn!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {overview.recentActivities.map((act) => (
                    <Link
                      key={act.id}
                      href={`/history?attemptId=${act.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 transition-colors hover:bg-accent/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-primary">
                            {act.sentenceCode}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {SENTENCE_TOPIC_LABELS[act.topic]}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {formatDateTimeVi(act.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-foreground">
                          {act.sentenceContent}
                        </p>
                      </div>
                      <Badge variant={scoreBadgeVariant(act.pronunciationScore)}>
                        {act.pronunciationScore} điểm
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-primary" />
                Mục tiêu & Hệ thống
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Mục tiêu cá nhân
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {user?.learningGoal || 'Chưa thiết lập mục tiêu học tập.'}
                </p>
                <Link
                  href="/profile"
                  className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Chỉnh sửa mục tiêu →
                </Link>
              </div>

              <div className="border-t pt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Kết nối máy chủ
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge
                    variant={health?.status === 'ok' ? 'success' : 'secondary'}
                  >
                    API: {health?.status === 'ok' ? 'Hoạt động' : 'Đang kiểm tra'}
                  </Badge>
                  <Badge
                    variant={health?.database === 'up' ? 'success' : 'secondary'}
                  >
                    DB: {health?.database === 'up' ? 'Đã kết nối' : '—'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
