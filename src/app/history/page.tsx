'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Mic,
  TrendingUp,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { AssessmentResultCard } from '@/components/pronunciation/assessment-result-card';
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
  type AiExplanationStatus,
  type DailyQuotaStatus,
  type EnglishLevel,
  type HistoryDetailResponse,
  type HistoryListItem,
  type HistoryPeriodFilter,
  type PaginatedHistoryResponse,
  type PronunciationAttempt,
  type SentenceTopic,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const PAGE_LIMIT = 12;

const PERIOD_OPTIONS: Array<{ value: HistoryPeriodFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả thời gian' },
  { value: 'TODAY', label: 'Hôm nay' },
  { value: '7D', label: '7 ngày gần nhất' },
  { value: '30D', label: '30 ngày gần nhất' },
];

function formatDateTimeVi(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function scoreBadgeVariant(score: number): 'success' | 'warning' | 'destructive' {
  if (score >= 80) return 'success';
  if (score >= 60) return 'warning';
  return 'destructive';
}

function aiStatusBadge(status: AiExplanationStatus) {
  switch (status) {
    case 'COMPLETED':
      return <Badge variant="success">Đã có giải thích AI</Badge>;
    case 'FAILED':
      return <Badge variant="warning">AI lỗi (có thể thử lại)</Badge>;
    default:
      return <Badge variant="outline">Chưa giải thích AI</Badge>;
  }
}

export default function HistoryPage() {
  // Filters & pagination
  const [period, setPeriod] = useState<HistoryPeriodFilter>('ALL');
  const [topicFilter, setTopicFilter] = useState<SentenceTopic | 'ALL'>('ALL');
  const [levelFilter, setLevelFilter] = useState<EnglishLevel | 'ALL'>('ALL');
  const [page, setPage] = useState(1);

  // List states
  const [items, setItems] = useState<HistoryListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Detail & retry AI states
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<HistoryDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [retryingAi, setRetryingAi] = useState(false);
  const [retryAiError, setRetryAiError] = useState<string | null>(null);
  const detailReqSeqRef = useRef(0);

  // Pick initial attemptId from URL query string if navigated from Dashboard
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qsId = new URLSearchParams(window.location.search).get('attemptId');
      if (qsId) {
        setSelectedId(qsId);
      }
    }
    apiFetch<{ quota: DailyQuotaStatus }>('/api/pronunciation/quota')
      .then((res) => setQuota(res.quota))
      .catch(() => {});
  }, []);

  const loadHistoryList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const params = new URLSearchParams();
      params.set('period', period);
      params.set('page', String(page));
      params.set('limit', String(PAGE_LIMIT));
      if (topicFilter !== 'ALL') params.set('topic', topicFilter);
      if (levelFilter !== 'ALL') params.set('level', levelFilter);

      const res = await apiFetch<PaginatedHistoryResponse>(
        `/api/learning-history/pronunciation?${params.toString()}`,
      );
      setItems(res.items);
      setTotal(res.meta.total);
      setTotalPages(res.meta.totalPages);

      setSelectedId((prev) => {
        if (prev) return prev;
        return res.items[0]?.id ?? null;
      });
    } catch (err) {
      setListError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải lịch sử luyện phát âm lúc này.',
      );
    } finally {
      setListLoading(false);
    }
  }, [period, topicFilter, levelFilter, page]);

  useEffect(() => {
    void loadHistoryList();
  }, [loadHistoryList]);

  const loadAttemptDetail = useCallback(async (attemptId: string) => {
    const reqSeq = ++detailReqSeqRef.current;
    setDetailLoading(true);
    setDetailError(null);
    setRetryAiError(null);
    try {
      const res = await apiFetch<HistoryDetailResponse>(
        `/api/learning-history/pronunciation/${attemptId}`,
      );
      if (reqSeq !== detailReqSeqRef.current) return;
      setDetail(res);
    } catch (err) {
      if (reqSeq !== detailReqSeqRef.current) return;
      setDetail(null);
      setDetailError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải chi tiết lần luyện tập này.',
      );
    } finally {
      if (reqSeq === detailReqSeqRef.current) {
        setDetailLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadAttemptDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId, loadAttemptDetail]);

  const handleRetryAiExplanation = async () => {
    if (!detail) return;
    const attemptId = detail.attempt.id;
    setRetryingAi(true);
    setRetryAiError(null);
    try {
      const res = await apiFetch<{
        attempt: PronunciationAttempt;
        quota: DailyQuotaStatus;
      }>(`/api/pronunciation/attempts/${attemptId}/explain`, {
        method: 'POST',
      });
      setDetail((prev) =>
        prev && prev.attempt.id === attemptId
          ? { ...prev, attempt: res.attempt }
          : prev,
      );
      setQuota(res.quota);
      // Đồng bộ trạng thái AI trên danh sách bên trái
      setItems((prev) =>
        prev.map((item) =>
          item.id === attemptId
            ? {
                ...item,
                aiExplanation: {
                  status: res.attempt.aiExplanation.status,
                  hasContent: Boolean(res.attempt.aiExplanation.contentVi),
                  explainedAt: res.attempt.aiExplanation.explainedAt,
                  errorMessage: res.attempt.aiExplanation.errorMessage,
                },
              }
            : item,
        ),
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Phần giải thích AI tạm thời không khả dụng. Vui lòng thử lại sau.';
      setRetryAiError(msg);
    } finally {
      setRetryingAi(false);
    }
  };

  const handleResetFilters = () => {
    setPeriod('ALL');
    setTopicFilter('ALL');
    setLevelFilter('ALL');
    setPage(1);
    setSelectedId(null);
  };

  const hasFilters =
    period !== 'ALL' || topicFilter !== 'ALL' || levelFilter !== 'ALL';

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Lịch sử luyện phát âm
              </h1>
              <Badge variant="secondary">{total} lần luyện</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Xem lại toàn bộ điểm Azure, giải thích tiếng Việt từ Gemini và so
              sánh sự tiến bộ giữa các lần đọc cùng câu mẫu.
            </p>
          </div>

          <Link href="/pronunciation">
            <Button size="sm">
              <Mic className="h-4 w-4" />
              Luyện câu mới
            </Button>
          </Link>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <select
                  aria-label="Lọc theo thời gian"
                  value={period}
                  onChange={(e) => {
                    setPeriod(e.target.value as HistoryPeriodFilter);
                    setPage(1);
                    setSelectedId(null);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  aria-label="Lọc theo chủ đề"
                  value={topicFilter}
                  onChange={(e) => {
                    setTopicFilter(e.target.value as SentenceTopic | 'ALL');
                    setPage(1);
                    setSelectedId(null);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="ALL">Tất cả chủ đề</option>
                  {(Object.keys(SENTENCE_TOPIC_LABELS) as SentenceTopic[]).map(
                    (t) => (
                      <option key={t} value={t}>
                        {SENTENCE_TOPIC_LABELS[t]}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div>
                <select
                  aria-label="Lọc theo cấp độ"
                  value={levelFilter}
                  onChange={(e) => {
                    setLevelFilter(e.target.value as EnglishLevel | 'ALL');
                    setPage(1);
                    setSelectedId(null);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="ALL">Tất cả cấp độ</option>
                  {(Object.keys(ENGLISH_LEVEL_LABELS) as EnglishLevel[]).map(
                    (l) => (
                      <option key={l} value={l}>
                        {ENGLISH_LEVEL_LABELS[l]}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            {hasFilters && (
              <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                <span>
                  Đang lọc: <strong className="text-foreground">{total}</strong>{' '}
                  kết quả
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {listError && (
          <Alert
            variant="destructive"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>{listError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadHistoryList()}
            >
              Thử lại
            </Button>
          </Alert>
        )}

        {/* Main Content */}
        {listLoading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
            <div className="lg:col-span-7">
              <Skeleton className="h-[460px] w-full" />
            </div>
          </div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <History className="mb-3 h-10 w-10 text-muted-foreground" />
              <h3 className="text-base font-semibold">
                {hasFilters
                  ? 'Không có lần luyện nào trong bộ lọc này'
                  : 'Bạn chưa có lịch sử luyện phát âm nào'}
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {hasFilters
                  ? 'Hãy thử mở rộng khoảng thời gian hoặc xóa bộ lọc chủ đề/cấp độ.'
                  : 'Hãy chọn một câu mẫu tiếng Anh Mỹ, ghi âm và chấm điểm với Azure AI Speech để bắt đầu ghi lại tiến bộ của bạn.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {hasFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Xem toàn bộ lịch sử
                  </Button>
                )}
                <Link href="/pronunciation">
                  <Button size="sm">
                    Bắt đầu luyện phát âm ngay
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: History list */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Trang {page}/{totalPages} ({total} lần)
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Sau
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
                {items.map((item) => {
                  const active = selectedId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        'w-full rounded-xl border p-3.5 text-left transition-all',
                        active
                          ? 'border-primary bg-accent/50 shadow-sm ring-1 ring-primary'
                          : 'bg-card hover:border-primary/40 hover:bg-accent/20',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-primary">
                            {item.sentence.code}
                          </span>
                          <Badge
                            variant={scoreBadgeVariant(
                              item.scores.pronunciationScore,
                            )}
                          >
                            {item.scores.pronunciationScore} điểm
                          </Badge>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {formatDateTimeVi(item.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm font-medium text-foreground">
                        {item.sentence.content}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-muted-foreground">
                          Acc {item.scores.accuracyScore} · Flu{' '}
                          {item.scores.fluencyScore} · Comp{' '}
                          {item.scores.completenessScore}
                        </span>
                        {aiStatusBadge(item.aiExplanation.status)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right column: Selected Attempt Detail + Comparison */}
            <div className="space-y-4 lg:col-span-7">
              {detailLoading ? (
                <Skeleton className="h-[460px] w-full" />
              ) : detailError ? (
                <Alert variant="destructive">{detailError}</Alert>
              ) : detail ? (
                <>
                  {/* Sentence context header */}
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge>{detail.attempt.sentence.code}</Badge>
                          <Badge variant="outline">
                            {
                              SENTENCE_TOPIC_LABELS[
                                detail.attempt.sentence.topic
                              ]
                            }
                          </Badge>
                          <Badge variant="secondary">
                            {
                              ENGLISH_LEVEL_LABELS[
                                detail.attempt.sentence.level
                              ]
                            }
                          </Badge>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDateTimeVi(detail.attempt.createdAt)}
                        </span>
                      </div>
                      <CardTitle className="pt-1 text-lg leading-relaxed">
                        {detail.attempt.sentence.content}
                      </CardTitle>
                      <CardDescription>
                        <code className="text-primary">
                          {detail.attempt.sentence.phoneticIpa}
                        </code>{' '}
                        — {detail.attempt.sentence.vietnameseMeaning}
                      </CardDescription>
                    </CardHeader>
                  </Card>

                  {/* Full Azure scores + Gemini explanation + Retry */}
                  <AssessmentResultCard
                    attempt={detail.attempt}
                    quota={quota}
                    explaining={retryingAi}
                    explanationError={retryAiError}
                    onRetryExplain={() => void handleRetryAiExplanation()}
                  />

                  {/* Same-sentence comparison across attempts */}
                  {detail.sameSentenceComparison.length > 1 && (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <TrendingUp className="h-4 w-4 text-primary" />
                          So sánh các lần luyện trên cùng câu{' '}
                          {detail.attempt.sentence.code} (
                          {detail.sameSentenceComparison.length} lần)
                        </CardTitle>
                        <CardDescription>
                          Chọn một lần bất kỳ để đối chiếu điểm số và lỗi phát
                          âm.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {detail.sameSentenceComparison.map((cmp) => {
                          const isCurrent = cmp.id === detail.attempt.id;
                          return (
                            <button
                              key={cmp.id}
                              type="button"
                              onClick={() => setSelectedId(cmp.id)}
                              className={cn(
                                'flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                                isCurrent
                                  ? 'border-primary bg-accent/50 font-medium'
                                  : 'hover:bg-accent/20',
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={scoreBadgeVariant(
                                    cmp.pronunciationScore,
                                  )}
                                >
                                  {cmp.pronunciationScore}đ
                                </Badge>
                                <span className="text-muted-foreground">
                                  Acc {cmp.accuracyScore} · Flu{' '}
                                  {cmp.fluencyScore} · Comp{' '}
                                  {cmp.completenessScore}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {isCurrent && (
                                  <Badge variant="default">Đang xem</Badge>
                                )}
                                <span className="text-muted-foreground">
                                  {formatDateTimeVi(cmp.createdAt)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </CardContent>
                    </Card>
                  )}
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
