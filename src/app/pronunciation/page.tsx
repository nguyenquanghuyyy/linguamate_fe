'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { AssessmentResultCard } from '@/components/pronunciation/assessment-result-card';
import { AudioRecorderCard } from '@/components/pronunciation/audio-recorder-card';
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
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  SENTENCE_TOPIC_LABELS,
  type DailyQuotaStatus,
  type EnglishLevel,
  type PaginatedSampleSentences,
  type PronunciationAttempt,
  type SampleSentence,
  type SampleSentencesSummary,
  type SentenceTopic,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const PAGE_LIMIT = 15;

export default function PronunciationPage() {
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
  const [selectedSentence, setSelectedSentence] =
    useState<SampleSentence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Phase 3 & 4: Quota, Latest Assessment result & Gemini Explanation state
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [latestAttempt, setLatestAttempt] =
    useState<PronunciationAttempt | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explanationError, setExplanationError] = useState<string | null>(null);

  // Audio player states (PRON-02)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.8>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Fetch summary & daily quota once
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
      setSentences(res.items);
      setTotal(res.meta.total);
      setTotalPages(res.meta.totalPages);

      setSelectedSentence((prev) => {
        if (res.items.length === 0) return null;
        if (prev) {
          const stillInPage = res.items.find((s) => s.id === prev.id);
          if (stillInPage) return stillInPage;
        }
        return res.items[0];
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh sách câu mẫu lúc này. Vui lòng thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, topicFilter, levelFilter, appliedSearch]);

  useEffect(() => {
    void loadSentences();
  }, [loadSentences]);

  // Clear previous attempt display when switching to a different sentence
  useEffect(() => {
    setLatestAttempt((prev) =>
      prev && prev.sentenceId === selectedSentence?.id ? prev : null,
    );
    setExplaining(false);
    setExplanationError(null);
  }, [selectedSentence?.id]);

  // Phase 4: Luồng bắt buộc - chỉ gọi Gemini SAU KHI điểm Azure đã lưu DB và hiển thị
  const requestAiExplanation = useCallback(async (attemptId: string) => {
    setExplaining(true);
    setExplanationError(null);
    try {
      const res = await apiFetch<{
        attempt: PronunciationAttempt;
        quota: DailyQuotaStatus;
      }>(`/api/pronunciation/attempts/${attemptId}/explain`, {
        method: 'POST',
      });
      setLatestAttempt((prev) =>
        prev && prev.id === attemptId ? res.attempt : prev,
      );
      setQuota(res.quota);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Phần giải thích AI tạm thời không khả dụng. Điểm phát âm Azure của bạn vẫn được lưu nguyên vẹn.';
      setExplanationError(msg);
      setLatestAttempt((prev) =>
        prev && prev.id === attemptId
          ? {
              ...prev,
              aiExplanation: {
                ...prev.aiExplanation,
                status: 'FAILED',
                errorMessage: msg,
              },
            }
          : prev,
      );
    } finally {
      setExplaining(false);
    }
  }, []);

  // Reset audio state ONLY when switching to a different sentence
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setAudioLoading(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
  }, [selectedSentence?.id]);

  // Apply playback speed smoothly without stopping or resetting duration
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, selectedSentence?.id]);

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !selectedSentence) return;

    setAudioError(null);
    if (isPlaying) {
      audio.pause();
      return;
    }

    try {
      setAudioLoading(true);
      audio.playbackRate = playbackRate;
      await audio.play();
    } catch {
      setAudioLoading(false);
      setIsPlaying(false);
      setAudioError(
        'Không thể phát tệp audio mẫu. Vui lòng kiểm tra loa hoặc nhấn Nghe lại.',
      );
    }
  };

  const handleReplay = async () => {
    const audio = audioRef.current;
    if (!audio || !selectedSentence) return;

    setAudioError(null);
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.playbackRate = playbackRate;
      setAudioLoading(true);
      await audio.play();
    } catch {
      setAudioLoading(false);
      setIsPlaying(false);
      setAudioError('Không thể phát lại audio mẫu lúc này.');
    }
  };

  const handleToggleRate = (rate: 1 | 0.8) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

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

  const selectedIndex = selectedSentence
    ? sentences.findIndex((s) => s.id === selectedSentence.id)
    : -1;

  const progressPercent =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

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
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Chọn câu mẫu theo chủ đề hoặc trình độ, nghe phát âm chuẩn và xem
              hướng dẫn khẩu hình trước khi luyện đọc.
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
              {/* Search */}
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

              {/* Topic select */}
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

              {/* Level select */}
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

        {/* Error state */}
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

        {/* Main Master-Detail Content */}
        {loading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-24 w-full" />
              ))}
            </div>
            <div className="lg:col-span-7">
              <Skeleton className="h-[420px] w-full" />
            </div>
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
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Sentence list */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Trang {page}/{totalPages} ({total} câu)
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

              <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
                {sentences.map((item) => {
                  const active = selectedSentence?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedSentence(item)}
                      className={cn(
                        'w-full rounded-xl border p-3.5 text-left transition-all',
                        active
                          ? 'border-primary bg-accent/50 shadow-sm ring-1 ring-primary'
                          : 'bg-card hover:border-primary/40 hover:bg-accent/20',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-primary">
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
                      <p className="mt-2 text-sm font-medium leading-snug text-foreground">
                        {item.content}
                      </p>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                        {item.vietnameseMeaning}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right column: Active Practice Workspace */}
            <div className="lg:col-span-7">
              {selectedSentence && (
                <Card className="sticky top-20">
                  <CardHeader className="space-y-3 border-b pb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge>{selectedSentence.code}</Badge>
                        <Badge variant="outline">
                          {SENTENCE_TOPIC_LABELS[selectedSentence.topic]}
                        </Badge>
                        <Badge variant="secondary">
                          {ENGLISH_LEVEL_LABELS[selectedSentence.level]}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={selectedIndex <= 0}
                          onClick={() => {
                            if (selectedIndex > 0) {
                              setSelectedSentence(sentences[selectedIndex - 1]);
                            }
                          }}
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Câu trước
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={
                            selectedIndex === -1 ||
                            selectedIndex >= sentences.length - 1
                          }
                          onClick={() => {
                            if (selectedIndex < sentences.length - 1) {
                              setSelectedSentence(sentences[selectedIndex + 1]);
                            }
                          }}
                        >
                          Câu tiếp
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div>
                      <CardDescription className="mb-1 text-xs uppercase tracking-wider">
                        Câu tiếng Anh cần đọc (en-US)
                      </CardDescription>
                      <CardTitle className="text-xl leading-relaxed sm:text-2xl">
                        {selectedSentence.content}
                      </CardTitle>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <code className="rounded-md bg-muted px-2.5 py-1 text-sm text-primary">
                        {selectedSentence.phoneticIpa}
                      </code>
                      <Badge variant="warning">
                        Âm trọng tâm: {selectedSentence.focusSounds}
                      </Badge>
                    </div>

                    <p className="text-sm text-muted-foreground">
                      <strong className="text-foreground">Nghĩa:</strong>{' '}
                      {selectedSentence.vietnameseMeaning}
                    </p>
                  </CardHeader>

                  <CardContent className="space-y-5 pt-5">
                    {/* PRON-02: Sample Audio Player */}
                    <div className="rounded-xl border bg-muted/40 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Volume2 className="h-4 w-4 text-primary" />
                          Nghe phát âm mẫu (Chuẩn Anh Mỹ)
                        </div>

                        <div className="inline-flex rounded-md border bg-card p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleRate(1)}
                            className={cn(
                              'rounded px-2.5 py-1 font-medium transition-colors',
                              playbackRate === 1
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            1.0x Chuẩn
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleRate(0.8)}
                            className={cn(
                              'rounded px-2.5 py-1 font-medium transition-colors',
                              playbackRate === 0.8
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            0.8x Chậm
                          </button>
                        </div>
                      </div>

                      <audio
                        ref={audioRef}
                        src={selectedSentence.audioUrl}
                        preload="metadata"
                        onPlay={() => {
                          setIsPlaying(true);
                          setAudioLoading(false);
                        }}
                        onPause={() => setIsPlaying(false)}
                        onEnded={() => {
                          setIsPlaying(false);
                          setCurrentTime(duration);
                        }}
                        onLoadedMetadata={(e) => {
                          setDuration(e.currentTarget.duration || 0);
                        }}
                        onTimeUpdate={(e) => {
                          setCurrentTime(e.currentTarget.currentTime || 0);
                        }}
                        onError={() => {
                          setIsPlaying(false);
                          setAudioLoading(false);
                          setAudioError(
                            'Không thể tải tệp audio mẫu cho câu này.',
                          );
                        }}
                      />

                      {/* Progress bar */}
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full bg-primary transition-all duration-150"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleTogglePlay()}
                            disabled={audioLoading}
                          >
                            {isPlaying ? (
                              <>
                                <Pause className="h-4 w-4" />
                                Tạm dừng
                              </>
                            ) : (
                              <>
                                <Play className="h-4 w-4" />
                                {audioLoading
                                  ? 'Đang tải...'
                                  : 'Nghe phát âm mẫu'}
                              </>
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleReplay()}
                            disabled={audioLoading}
                          >
                            <RotateCcw className="h-4 w-4" />
                            Nghe lại
                          </Button>
                        </div>

                        <span className="text-xs tabular-nums text-muted-foreground">
                          {currentTime.toFixed(1)}s /{' '}
                          {duration > 0 ? `${duration.toFixed(1)}s` : '--'}
                        </span>
                      </div>

                      {audioError && (
                        <Alert variant="destructive" className="mt-3">
                          {audioError}
                        </Alert>
                      )}
                    </div>

                    {/* Vietnamese Pronunciation Coaching Tip */}
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
                      <div className="mb-1 flex items-center gap-2 font-semibold text-amber-900">
                        <Lightbulb className="h-4 w-4 text-amber-600" />
                        Hướng dẫn phát âm cho người Việt
                      </div>
                      <p className="leading-relaxed">
                        {selectedSentence.pronunciationTip}
                      </p>
                    </div>

                    {/* PRON-03 & PRON-04: Microphone Recorder & Azure Assessment */}
                    <AudioRecorderCard
                      sentence={selectedSentence}
                      quota={quota}
                      onAssessed={(res) => {
                        // 1. Hiển thị điểm Azure NGAY LẬP TỨC
                        setLatestAttempt(res.attempt);
                        setQuota(res.quota);
                        setExplanationError(null);
                        // 2. Gọi Gemini giải thích tiếng Việt sau khi điểm đã hiển thị
                        void requestAiExplanation(res.attempt.id);
                      }}
                    />

                    {latestAttempt &&
                      latestAttempt.sentenceId === selectedSentence.id && (
                        <AssessmentResultCard
                          attempt={latestAttempt}
                          quota={quota}
                          explaining={explaining}
                          explanationError={explanationError}
                          onRetryExplain={() =>
                            void requestAiExplanation(latestAttempt.id)
                          }
                        />
                      )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
