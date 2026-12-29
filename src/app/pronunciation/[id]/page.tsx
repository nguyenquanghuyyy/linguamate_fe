'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { AssessmentResultCard } from '@/components/pronunciation/assessment-result-card';
import { AudioRecorderCard } from '@/components/pronunciation/audio-recorder-card';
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
  type DailyQuotaStatus,
  type PaginatedSampleSentences,
  type PronunciationAttempt,
  type SampleSentence,
} from '@/lib/types';
import { cn } from '@/lib/utils';

export default function PronunciationPracticePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sentenceId = params?.id ?? '';

  const [sentence, setSentence] = useState<SampleSentence | null>(null);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quota, Azure Assessment & Gemini Explanation states
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [latestAttempt, setLatestAttempt] =
    useState<PronunciationAttempt | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explanationError, setExplanationError] = useState<string | null>(null);

  // Sample audio player states (PRON-02)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.8>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Load ordered list of sentence IDs once for Previous/Next navigation + quota
  useEffect(() => {
    let active = true;
    apiFetch<PaginatedSampleSentences>('/api/sample-sentences?page=1&limit=100')
      .then((res) => {
        if (active) setOrderedIds(res.items.map((s) => s.id));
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

  // Load target sentence detail
  useEffect(() => {
    if (!sentenceId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setLatestAttempt(null);
    setExplaining(false);
    setExplanationError(null);

    apiFetch<{ sentence: SampleSentence }>(
      `/api/sample-sentences/${sentenceId}`,
    )
      .then((res) => {
        if (active) setSentence(res.sentence);
      })
      .catch((err) => {
        if (active) {
          setSentence(null);
          setError(
            err instanceof ApiError
              ? err.message
              : 'Không tìm thấy câu mẫu luyện phát âm yêu cầu.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sentenceId]);

  // Reset audio ONLY when sentence changes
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
  }, [sentence?.id]);

  // Apply playback rate smoothly without resetting
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, sentence?.id]);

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

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !sentence) return;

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
    if (!audio || !sentence) return;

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

  const currentIdx = orderedIds.indexOf(sentenceId);
  const prevId = currentIdx > 0 ? orderedIds[currentIdx - 1] : null;
  const nextId =
    currentIdx !== -1 && currentIdx < orderedIds.length - 1
      ? orderedIds[currentIdx + 1]
      : null;

  const progressPercent =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Top bar: Back to list + Previous / Next sentence */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/pronunciation"
            className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại danh sách câu mẫu
          </Link>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!prevId}
              onClick={() => {
                if (prevId) router.push(`/pronunciation/${prevId}`);
              }}
            >
              <ChevronLeft className="h-4 w-4" />
              Câu trước
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!nextId}
              onClick={() => {
                if (nextId) router.push(`/pronunciation/${nextId}`);
              }}
            >
              Câu tiếp
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {loading ? (
          <Card>
            <CardContent className="space-y-4 py-10">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-44 w-full" />
            </CardContent>
          </Card>
        ) : error || !sentence ? (
          <Card>
            <CardContent className="space-y-4 py-12 text-center">
              <Alert variant="destructive">
                {error || 'Không tìm thấy câu mẫu luyện phát âm.'}
              </Alert>
              <Link href="/pronunciation">
                <Button variant="outline">Quay lại danh sách câu mẫu</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-sm">
            <CardHeader className="space-y-3 border-b pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{sentence.code}</Badge>
                  <Badge variant="outline">
                    {SENTENCE_TOPIC_LABELS[sentence.topic]}
                  </Badge>
                  <Badge variant="secondary">
                    {ENGLISH_LEVEL_LABELS[sentence.level]}
                  </Badge>
                </div>

                {currentIdx !== -1 && (
                  <span className="text-xs text-muted-foreground">
                    Câu {currentIdx + 1} / {orderedIds.length}
                  </span>
                )}
              </div>

              <div>
                <CardDescription className="mb-1 text-xs uppercase tracking-wider">
                  Câu tiếng Anh cần đọc (en-US)
                </CardDescription>
                <CardTitle className="text-2xl leading-relaxed sm:text-3xl">
                  {sentence.content}
                </CardTitle>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="rounded-md bg-muted px-2.5 py-1 text-sm text-primary">
                  {sentence.phoneticIpa}
                </code>
                <Badge variant="warning">
                  Âm trọng tâm: {sentence.focusSounds}
                </Badge>
              </div>

              <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">Nghĩa:</strong>{' '}
                {sentence.vietnameseMeaning}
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
                  src={sentence.audioUrl}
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
                    setAudioError('Không thể tải tệp audio mẫu cho câu này.');
                  }}
                />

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
                          {audioLoading ? 'Đang tải...' : 'Nghe phát âm mẫu'}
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
                <p className="leading-relaxed">{sentence.pronunciationTip}</p>
              </div>

              {/* PRON-03 & PRON-04: Microphone Recorder & Azure Assessment */}
              <AudioRecorderCard
                sentence={sentence}
                quota={quota}
                onAssessed={(res) => {
                  setLatestAttempt(res.attempt);
                  setQuota(res.quota);
                  setExplanationError(null);
                  void requestAiExplanation(res.attempt.id);
                }}
              />

              {latestAttempt && latestAttempt.sentenceId === sentence.id && (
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
    </AppShell>
  );
}
