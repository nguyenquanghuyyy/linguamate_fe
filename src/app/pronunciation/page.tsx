'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Mic,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  SENTENCE_TOPIC_LABELS,
  type DailyQuotaStatus,
  type EnglishLevel,
  type PaginatedSampleSentences,
  type SampleSentence,
  type SampleSentencesSummary,
  type SentenceTopic,
} from '@/lib/types';

const PAGE_LIMIT = 18;

export default function PronunciationListPage() {
  const { user } = useAuth();

  // Filter & pagination states
  const [topicFilter, setTopicFilter] = useState<SentenceTopic | 'ALL'>('ALL');
  const [levelFilter, setLevelFilter] = useState<EnglishLevel | 'ALL'>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);

  // Data states
  const [sentences, setSentences] = useState<SampleSentence[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<SampleSentencesSummary | null>(null);
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listReqSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    apiFetch<SampleSentencesSummary>('/api/sample-sentences/summary')
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(() => {});

    apiFetch<{ quota: DailyQuotaStatus }>('/api/pronunciation/quota')
      .then((res) => {
        if (active) setQuota(res.quota);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const loadSentences = useCallback(async () => {
    const reqSeq = ++listReqSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(PAGE_LIMIT));
      if (topicFilter !== 'ALL') params.set('topic', topicFilter);
      if (levelFilter !== 'ALL') params.set('level', levelFilter);
      if (appliedSearch) params.set('search', appliedSearch);

      const res = await apiFetch<PaginatedSampleSentences>(
        `/api/sample-sentences?${params.toString()}`,
      );
      if (reqSeq !== listReqSeqRef.current) return;
      setSentences(res.items);
      setTotal(res.meta.total);
      setTotalPages(res.meta.totalPages);
    } catch (err) {
      if (reqSeq !== listReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh sách câu mẫu lúc này. Vui lòng thử lại.',
      );
    } finally {
      if (reqSeq === listReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, topicFilter, levelFilter, appliedSearch]);

  useEffect(() => {
    void loadSentences();
  }, [loadSentences]);

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setTopicFilter('ALL');
    setLevelFilter('ALL');
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
  };

  const handleFilterMyLevel = () => {
    if (!user) return;
    setLevelFilter(user.englishLevel);
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Luyện phát âm tiếng Anh Mỹ
              </h1>
              <Badge variant="secondary">
                {summary ? `${summary.totalActive} câu mẫu en-US` : 'en-US'}
              </Badge>
              {quota && (
                <Badge variant="outline">
                  Còn {quota.pronunciationRemaining}/{quota.pronunciationLimit}{' '}
                  lượt chấm hôm nay
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Chọn một câu mẫu bên dưới để mở không gian luyện đọc, nghe phát âm
              chuẩn Mỹ và chấm điểm từng âm vị IPA với Azure AI Speech.
            </p>
          </div>

          {user && (
            <Button
              variant={
                levelFilter === user.englishLevel ? 'default' : 'outline'
              }
              size="sm"
              onClick={handleFilterMyLevel}
            >
              <Sparkles className="h-4 w-4" />
              Theo trình độ của tôi ({ENGLISH_LEVEL_LABELS[user.englishLevel]})
            </Button>
          )}
        </div>

        {/* Filters bar */}
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <form
                onSubmit={handleApplySearch}
                className="flex gap-2 md:col-span-5"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Tìm câu tiếng Anh, nghĩa Việt, mã câu..."
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Tìm
                </Button>
              </form>

              <div className="md:col-span-4">
                <select
                  aria-label="Lọc theo chủ đề"
                  value={topicFilter}
                  onChange={(e) => {
                    setTopicFilter(e.target.value as SentenceTopic | 'ALL');
                    setPage(1);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="ALL">Tất cả chủ đề</option>
                  {(Object.keys(SENTENCE_TOPIC_LABELS) as SentenceTopic[]).map(
                    (topic) => (
                      <option key={topic} value={topic}>
                        {SENTENCE_TOPIC_LABELS[topic]}
                        {summary ? ` (${summary.byTopic[topic]})` : ''}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Lọc theo cấp độ"
                  value={levelFilter}
                  onChange={(e) => {
                    setLevelFilter(e.target.value as EnglishLevel | 'ALL');
                    setPage(1);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="ALL">Tất cả cấp độ</option>
                  {(Object.keys(ENGLISH_LEVEL_LABELS) as EnglishLevel[]).map(
                    (lvl) => (
                      <option key={lvl} value={lvl}>
                        {ENGLISH_LEVEL_LABELS[lvl]}
                        {summary ? ` (${summary.byLevel[lvl]})` : ''}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            {(topicFilter !== 'ALL' ||
              levelFilter !== 'ALL' ||
              appliedSearch !== '') && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                <span>
                  Tìm thấy <strong className="text-foreground">{total}</strong>{' '}
                  câu mẫu phù hợp
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Xóa tất cả bộ lọc
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {error && (
          <Alert
            variant="destructive"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <span>{error}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadSentences()}
            >
              Thử tải lại
            </Button>
          </Alert>
        )}

        {/* Full-width Sentence List Grid */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-36 w-full" />
            ))}
          </div>
        ) : sentences.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <BookOpen className="mb-3 h-10 w-10 text-muted-foreground" />
              <h3 className="text-base font-semibold">
                Không tìm thấy câu mẫu phù hợp
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Hãy thử đổi chủ đề, cấp độ hoặc từ khóa khác để tiếp tục luyện
                phát âm.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={handleResetFilters}
              >
                Xem toàn bộ câu mẫu
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Trang <strong className="text-foreground">{page}</strong>/
                {totalPages} ({total} câu mẫu)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Trang trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Trang sau
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {sentences.map((item) => (
                <Link
                  key={item.id}
                  href={`/pronunciation/${item.id}`}
                  className="group flex flex-col justify-between rounded-xl border bg-card p-4 transition-all hover:border-primary hover:bg-primary/[0.02] hover:shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-primary">
                        {item.code}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="outline" className="text-[11px]">
                          {SENTENCE_TOPIC_LABELS[item.topic]}
                        </Badge>
                        <Badge variant="secondary" className="text-[11px]">
                          {ENGLISH_LEVEL_LABELS[item.level]}
                        </Badge>
                      </div>
                    </div>

                    <p className="text-base font-semibold leading-snug text-foreground group-hover:text-primary">
                      {item.content}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {item.vietnameseMeaning}
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <code className="rounded bg-muted px-2 py-0.5 text-[11px] text-primary">
                        {item.phoneticIpa}
                      </code>
                      <span className="text-[11px] text-amber-700">
                        Trọng tâm: {item.focusSounds}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      <Mic className="h-3.5 w-3.5" />
                      Luyện đọc
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Trang trước
                </Button>
                <span className="text-xs text-muted-foreground">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Trang sau
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
