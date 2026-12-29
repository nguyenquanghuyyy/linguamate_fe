'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Headphones,
  HelpCircle,
  PenLine,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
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
import {
  readStoredSrsLimit,
  saveStoredSrsLimit,
  SRS_UPDATED_EVENT,
} from '@/components/vocabulary/srs-popup-trigger';
import { ApiError, apiFetch } from '@/lib/api';
import type {
  SrsDistractorItem,
  SrsSessionResponse,
  SrsTransitionInfo,
  VocabularyWordItem,
} from '@/lib/types';
import { cn } from '@/lib/utils';

type ChallengePreference = 'MIXED' | 'LISTEN_CHOOSE' | 'LISTEN_TYPE' | 'MEANING_QUIZ' | 'FILL_BLANK';
type ConcreteChallengeKind = 'LISTEN_CHOOSE' | 'LISTEN_TYPE' | 'MEANING_QUIZ' | 'FILL_BLANK';
type WordStep = 'study' | 'challenge' | 'result';

interface ChallengePayload {
  kind: ConcreteChallengeKind;
  options: string[];
  correctAnswer: string;
  maskedExample?: string;
}

interface ReviewRecord {
  word: VocabularyWordItem;
  kind: ConcreteChallengeKind;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  transition: SrsTransitionInfo;
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function maskWordInSentence(exampleEn: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}(s|es|ed|ing|d)?\\b`, 'gi');
  if (regex.test(exampleEn)) {
    return exampleEn.replace(regex, '______');
  }
  return exampleEn.replace(new RegExp(escaped, 'gi'), '______');
}

function buildMiniChallenge(
  word: VocabularyWordItem,
  pool: SrsDistractorItem[],
  index: number,
  preference: ChallengePreference,
): ChallengePayload {
  const rotation: ConcreteChallengeKind[] = [
    'LISTEN_CHOOSE',
    'MEANING_QUIZ',
    'LISTEN_TYPE',
    'FILL_BLANK',
  ];
  const kind: ConcreteChallengeKind =
    preference === 'MIXED' ? rotation[index % rotation.length] : preference;

  const others = deterministicShuffle(
    pool.filter((p) => p.id !== word.id),
    `${word.id}-${index}`,
  ).slice(0, 3);

  if (kind === 'LISTEN_CHOOSE') {
    const options = deterministicShuffle(
      [word.word, ...others.map((o) => o.word)],
      `lc-${word.id}-${index}`,
    );
    return {
      kind,
      options,
      correctAnswer: word.word,
    };
  }

  if (kind === 'MEANING_QUIZ') {
    const options = deterministicShuffle(
      [word.meaningVi, ...others.map((o) => o.meaningVi)],
      `mq-${word.id}-${index}`,
    );
    return {
      kind,
      options,
      correctAnswer: word.meaningVi,
    };
  }

  if (kind === 'LISTEN_TYPE') {
    return {
      kind,
      options: [],
      correctAnswer: word.word,
    };
  }

  return {
    kind: 'FILL_BLANK',
    options: [],
    correctAnswer: word.word,
    maskedExample: maskWordInSentence(word.exampleEn, word.word),
  };
}

function challengeKindLabel(kind: ConcreteChallengeKind): string {
  switch (kind) {
    case 'LISTEN_CHOOSE':
      return 'Nghe phát âm & chọn từ';
    case 'LISTEN_TYPE':
      return 'Nghe phát âm & gõ từ';
    case 'MEANING_QUIZ':
      return 'Quiz chọn nghĩa tiếng Việt';
    case 'FILL_BLANK':
      return 'Điền từ vào câu ví dụ';
  }
}

function SrsReviewWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialLimit = useMemo(() => {
    const param = searchParams.get('limit');
    if (param !== null) {
      const n = Number(param);
      if (Number.isInteger(n) && n >= 0 && n <= 50) return n;
    }
    return readStoredSrsLimit();
  }, [searchParams]);

  const initialSrsLevel = useMemo(() => {
    const param = searchParams.get('srsLevel');
    if (param !== null) {
      const n = Number(param);
      if (Number.isInteger(n) && n >= 1 && n <= 8) return n;
    }
    return null;
  }, [searchParams]);

  // Settings
  const [sessionLimit, setSessionLimit] = useState<number>(initialLimit);
  const [srsLevelFilter, setSrsLevelFilter] = useState<number | null>(
    initialSrsLevel,
  );
  const [challengePref, setChallengePref] =
    useState<ChallengePreference>('MIXED');
  const [showSettings, setShowSettings] = useState(false);

  // Session data
  const [session, setSession] = useState<SrsSessionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Step state per word
  const [currentIndex, setCurrentIndex] = useState(0);
  const [step, setStep] = useState<WordStep>('study');
  const [studyRevealed, setStudyRevealed] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [typedAnswer, setTypedAnswer] = useState<string>('');
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<ReviewRecord | null>(null);
  const [history, setHistory] = useState<ReviewRecord[]>([]);
  const [completed, setCompleted] = useState(false);

  // Audio player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const playAudio = useCallback(async (audioUrl: string, rate = 1.0) => {
    try {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.src = audioUrl;
      audio.playbackRate = rate;
      audio.currentTime = 0;
      setIsPlayingAudio(true);
      audio.onended = () => setIsPlayingAudio(false);
      audio.onerror = () => setIsPlayingAudio(false);
      await audio.play();
    } catch {
      setIsPlayingAudio(false);
    }
  }, []);

  const loadSession = useCallback(
    async (limit: number, levelFilter: number | null) => {
      setLoading(true);
      setError(null);
      setCompleted(false);
      setHistory([]);
      setCurrentIndex(0);
      setStep('study');
      setStudyRevealed(false);
      setCurrentRecord(null);
      setSelectedOption('');
      setTypedAnswer('');
      setShowHint(false);

      try {
        const params = new URLSearchParams();
        params.set('limit', String(limit));
        if (levelFilter) {
          params.set('srsLevel', String(levelFilter));
        }
        const res = await apiFetch<SrsSessionResponse>(
          `/api/vocabulary/srs/session?${params.toString()}`,
        );
        setSession(res);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Không thể tải phiên ôn luyện Spaced Repetition.',
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    setSessionLimit(initialLimit);
    setSrsLevelFilter(initialSrsLevel);
    void loadSession(initialLimit, initialSrsLevel);
  }, [initialLimit, initialSrsLevel, loadSession]);

  const currentWord = session?.items[currentIndex] ?? null;

  const challenge = useMemo(() => {
    if (!currentWord || !session) return null;
    return buildMiniChallenge(
      currentWord,
      session.distractorPool,
      currentIndex,
      challengePref,
    );
  }, [currentWord, session, currentIndex, challengePref]);

  // Tự động phát audio khi bước sang thử thách Nghe phát âm đoán từ
  useEffect(() => {
    if (
      step === 'challenge' &&
      currentWord &&
      challenge &&
      (challenge.kind === 'LISTEN_CHOOSE' || challenge.kind === 'LISTEN_TYPE')
    ) {
      void playAudio(currentWord.audioUrl, 1.0);
    }
  }, [step, currentWord, challenge, playAudio]);

  const handleApplySettings = () => {
    const clamped = Math.max(0, Math.min(50, Math.round(sessionLimit)));
    setSessionLimit(clamped);
    saveStoredSrsLimit(clamped);
    setShowSettings(false);
    const params = new URLSearchParams();
    params.set('limit', String(clamped));
    if (srsLevelFilter) params.set('srsLevel', String(srsLevelFilter));
    router.replace(`/vocabulary/review?${params.toString()}`);
    void loadSession(clamped, srsLevelFilter);
  };

  const handleSubmitChallenge = async (
    forcedAnswer?: string,
    forcedRemembered?: boolean,
  ) => {
    if (!currentWord || !challenge || submitting) return;

    const rawAnswer =
      forcedAnswer !== undefined
        ? forcedAnswer
        : challenge.kind === 'LISTEN_CHOOSE' || challenge.kind === 'MEANING_QUIZ'
          ? selectedOption
          : typedAnswer;

    const trimmed = rawAnswer.trim();
    const isCorrect =
      forcedRemembered !== undefined
        ? forcedRemembered
        : trimmed.toLowerCase() ===
          challenge.correctAnswer.trim().toLowerCase();

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{
        wordId: string;
        transition: SrsTransitionInfo;
        progress: VocabularyWordItem['progress'];
      }>(`/api/vocabulary/words/${currentWord.id}/flashcard`, {
        method: 'POST',
        body: JSON.stringify({ remembered: isCorrect }),
      });

      const record: ReviewRecord = {
        word: { ...currentWord, progress: res.progress },
        kind: challenge.kind,
        isCorrect,
        userAnswer: trimmed,
        correctAnswer: challenge.correctAnswer,
        transition: res.transition,
      };
      setCurrentRecord(record);
      setHistory((prev) => [...prev, record]);
      setStep('result');
      window.dispatchEvent(new Event(SRS_UPDATED_EVENT));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu kết quả ôn tập từ vựng.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextWord = () => {
    if (!session) return;
    if (currentIndex + 1 < session.items.length) {
      setCurrentIndex((i) => i + 1);
      setStep('study');
      setStudyRevealed(false);
      setSelectedOption('');
      setTypedAnswer('');
      setShowHint(false);
      setCurrentRecord(null);
    } else {
      setCompleted(true);
    }
  };

  const totalItems = session?.items.length ?? 0;
  const progressPercent =
    totalItems > 0
      ? Math.round(
          ((completed ? totalItems : currentIndex + (step === 'result' ? 1 : 0)) /
            totalItems) *
            100,
        )
      : 0;

  const correctTotal = history.filter((h) => h.isCorrect).length;
  const accuracyPercent =
    history.length > 0 ? Math.round((correctTotal / history.length) * 100) : 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/vocabulary"
              className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Từ vựng
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                Phiên ôn luyện Spaced Repetition
              </h1>
              {session && session.stats.total > 0 && (
                <p className="text-xs text-muted-foreground">
                  {session.stats.srsLevelFilter
                    ? `Đang lọc riêng Cấp ${session.stats.srsLevelFilter} (${session.stats.total} từ)`
                    : `${session.stats.dueIncluded} từ đến hạn ôn + ${session.stats.newIncluded} từ mới`}
                </p>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings2 className="h-4 w-4" />
            Cài đặt ({sessionLimit} từ)
          </Button>
        </div>

        {/* Inline Settings Card (0 ~ 50 words + Challenge Mode) */}
        {showSettings && (
          <Card className="border-primary/30 bg-primary/[0.02]">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                Cài đặt phiên ôn luyện (0 ~ 50 từ / lần)
              </CardTitle>
              <CardDescription>
                Chọn số lượng từ và dạng bài kiểm tra ngay sau mỗi từ vựng.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Số từ mỗi phiên:</span>
                  <Badge variant="secondary">{sessionLimit} từ</Badge>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={1}
                    value={sessionLimit}
                    onChange={(e) => setSessionLimit(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-primary"
                  />
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={sessionLimit}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setSessionLimit(
                        Number.isNaN(n) ? 0 : Math.max(0, Math.min(50, n)),
                      );
                    }}
                    className="h-8 w-20 text-center text-xs font-semibold"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 10, 20, 30, 50].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSessionLimit(v)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        sessionLimit === v
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      {v} từ
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium">
                  Bài kiểm tra sau mỗi từ vựng:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['MIXED', 'Tự động xen kẽ (Khuyên dùng)'],
                      ['LISTEN_CHOOSE', '🎧 Nghe đoán từ (Chọn 4 đáp án)'],
                      ['LISTEN_TYPE', '🎧 Nghe đoán từ (Gõ từ)'],
                      ['MEANING_QUIZ', '📝 Quiz chọn nghĩa'],
                      ['FILL_BLANK', '✍️ Điền từ vào ví dụ'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setChallengePref(key)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                        challengePref === key
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowSettings(false)}
                >
                  Đóng
                </Button>
                <Button type="button" size="sm" onClick={handleApplySettings}>
                  Áp dụng &amp; tạo phiên mới
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {error && <Alert variant="destructive">{error}</Alert>}

        {/* Progress Bar */}
        {!loading && totalItems > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Tiến độ phiên:{' '}
                <strong className="text-foreground">
                  {completed ? totalItems : currentIndex + 1} / {totalItems} từ
                </strong>
              </span>
              <span>{progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Main Content Area */}
        {loading ? (
          <Card>
            <CardContent className="space-y-4 py-10">
              <Skeleton className="mx-auto h-8 w-48" />
              <Skeleton className="mx-auto h-32 w-full max-w-md" />
            </CardContent>
          </Card>
        ) : totalItems === 0 ? (
          <Card>
            <CardContent className="space-y-4 py-12 text-center">
              <Sparkles className="mx-auto h-10 w-10 text-primary" />
              <h2 className="text-lg font-bold">
                {sessionLimit === 0
                  ? 'Bạn đang cài đặt 0 từ cho phiên ôn luyện'
                  : 'Hiện không có từ nào cần ôn trong nhóm đã chọn'}
              </h2>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                {sessionLimit === 0
                  ? 'Hãy mở nút Cài đặt phía trên để chọn số từ mong muốn trong khoảng 1 ~ 50 từ rồi bắt đầu.'
                  : 'Bạn đã ôn hết các từ đến hạn ở bậc này. Hãy bỏ lọc bậc hoặc quay lại khi tới lịch hẹn tiếp theo.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <Button
                  type="button"
                  onClick={() => setShowSettings(true)}
                >
                  <Settings2 className="h-4 w-4" />
                  Mở cài đặt (0 ~ 50 từ)
                </Button>
                {srsLevelFilter && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSrsLevelFilter(null);
                      const target = Math.max(1, sessionLimit);
                      setSessionLimit(target);
                      void loadSession(target, null);
                    }}
                  >
                    Ôn tổng hợp 80/20
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : completed ? (
          /* SESSION SUMMARY SCREEN */
          <Card>
            <CardHeader className="border-b bg-primary/[0.03] text-center">
              <Trophy className="mx-auto h-12 w-12 text-amber-500" />
              <CardTitle className="mt-2 text-2xl">
                Hoàn thành phiên ôn luyện!
              </CardTitle>
              <CardDescription>
                Bạn đã hoàn thành {history.length} từ · Chính xác{' '}
                <strong>
                  {correctTotal}/{history.length} ({accuracyPercent}%)
                </strong>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-6">
              <div className="space-y-2.5">
                {history.map((item, idx) => (
                  <div
                    key={`${item.word.id}-${idx}`}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs',
                      item.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-amber-200 bg-amber-50/50',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {item.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <span className="font-semibold text-foreground">
                          {item.word.word}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          — {item.word.meaningVi}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[11px]">
                        Cấp {item.transition.previousLevel} → Cấp{' '}
                        {item.transition.nextLevel} ({item.transition.levelNameVi}
                        )
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {item.transition.intervalLabelVi}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <Button
                  type="button"
                  onClick={() => void loadSession(sessionLimit, srsLevelFilter)}
                >
                  <Sparkles className="h-4 w-4" />
                  Ôn thêm phiên mới ({sessionLimit} từ)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push('/vocabulary')}
                >
                  Quay lại Từ vựng
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : currentWord && challenge ? (
          /* ACTIVE WORD FLOW: STEP 1 (STUDY) -> STEP 2 (MINI-CHALLENGE) -> STEP 3 (RESULT) */
          <Card className="overflow-hidden">
            {/* Step indicator strip */}
            <div className="flex items-center justify-between border-b bg-muted/30 px-5 py-3 text-xs">
              <div className="flex items-center gap-2">
                <Badge
                  variant={step === 'study' ? 'default' : 'secondary'}
                  className="text-[11px]"
                >
                  1. Ôn thẻ từ
                </Badge>
                <span className="text-muted-foreground">→</span>
                <Badge
                  variant={step === 'challenge' ? 'default' : 'secondary'}
                  className="text-[11px]"
                >
                  2. {challengeKindLabel(challenge.kind)}
                </Badge>
              </div>
              <Badge variant="outline">
                {currentWord.progress.srsLevel > 0
                  ? `Cấp ${currentWord.progress.srsLevel} · ${currentWord.progress.srsLevelNameVi}`
                  : 'Từ mới (Cấp 0)'}
              </Badge>
            </div>

            <CardContent className="p-6">
              {/* STEP 1: STUDY THE WORD */}
              {step === 'study' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border bg-gradient-to-b from-card to-muted/25 p-6 text-center">
                    <Badge variant="outline">
                      {currentWord.topic.category.nameVi} ·{' '}
                      {currentWord.topic.nameVi}
                    </Badge>
                    <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
                      {currentWord.word}
                    </h2>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      <code className="rounded bg-muted px-2 py-0.5 text-foreground">
                        {currentWord.phoneticIpa}
                      </code>{' '}
                      · <em>{currentWord.partOfSpeech}</em>
                    </p>

                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void playAudio(currentWord.audioUrl, 1.0)}
                      >
                        <Volume2 className="h-4 w-4" />
                        {isPlayingAudio ? 'Đang phát...' : 'Nghe chuẩn (1.0x)'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void playAudio(currentWord.audioUrl, 0.8)}
                      >
                        <Headphones className="h-4 w-4" />
                        Nghe chậm (0.8x)
                      </Button>
                    </div>

                    {studyRevealed ? (
                      <div className="mt-5 space-y-2 border-t pt-4 text-left">
                        <p className="text-base font-bold text-foreground">
                          {currentWord.meaningVi}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {currentWord.explanationVi}
                        </p>
                        <div className="rounded-lg bg-card p-3 text-xs">
                          <p className="font-medium text-foreground">
                            &ldquo;{currentWord.exampleEn}&rdquo;
                          </p>
                          <p className="mt-1 text-muted-foreground">
                            → {currentWord.exampleVi}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setStudyRevealed(true)}
                        >
                          Xem nghĩa &amp; câu ví dụ
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Thử thách tiếp theo:{' '}
                      <strong className="text-foreground">
                        {challengeKindLabel(challenge.kind)}
                      </strong>
                    </p>
                    <Button
                      type="button"
                      onClick={() => setStep('challenge')}
                    >
                      Kiểm tra từ này
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2: MINI-CHALLENGE (QUIZ HOẶC NGHE PHÁT ÂM ĐOÁN TỪ) */}
              {step === 'challenge' && (
                <div className="space-y-5">
                  {/* Audio Listening Challenges */}
                  {(challenge.kind === 'LISTEN_CHOOSE' ||
                    challenge.kind === 'LISTEN_TYPE') && (
                    <div className="rounded-2xl border bg-primary/[0.03] p-6 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Headphones className="h-6 w-6" />
                      </div>
                      <h3 className="mt-3 text-base font-bold">
                        {challenge.kind === 'LISTEN_CHOOSE'
                          ? 'Nghe phát âm tiếng Anh Mỹ và chọn đúng từ bạn nghe được'
                          : 'Nghe phát âm tiếng Anh Mỹ và gõ lại từ chính xác'}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Từ loại: <em>{currentWord.partOfSpeech}</em>
                        {showHint && (
                          <>
                            {' '}
                            · Gợi ý nghĩa:{' '}
                            <strong className="text-foreground">
                              {currentWord.meaningVi}
                            </strong>
                          </>
                        )}
                      </p>

                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            void playAudio(currentWord.audioUrl, 1.0)
                          }
                        >
                          <Volume2 className="h-4 w-4" />
                          Phát lại (1.0x)
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void playAudio(currentWord.audioUrl, 0.8)
                          }
                        >
                          Phát chậm (0.8x)
                        </Button>
                        {!showHint && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowHint(true)}
                          >
                            <HelpCircle className="h-4 w-4" />
                            Gợi ý nghĩa
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Meaning Quiz Prompt */}
                  {challenge.kind === 'MEANING_QUIZ' && (
                    <div className="rounded-2xl border bg-muted/25 p-5 text-center">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Chọn nghĩa tiếng Việt đúng nhất
                      </p>
                      <h3 className="mt-2 text-2xl font-extrabold text-primary">
                        {currentWord.word}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        <code>{currentWord.phoneticIpa}</code> ·{' '}
                        <em>{currentWord.partOfSpeech}</em>
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="mt-2"
                        onClick={() =>
                          void playAudio(currentWord.audioUrl, 1.0)
                        }
                      >
                        <Volume2 className="h-4 w-4" />
                        Nghe lại
                      </Button>
                    </div>
                  )}

                  {/* Fill Blank Prompt */}
                  {challenge.kind === 'FILL_BLANK' && (
                    <div className="rounded-2xl border bg-muted/25 p-5">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <PenLine className="h-3.5 w-3.5 text-primary" />
                        Điền từ tiếng Anh còn thiếu vào chỗ trống
                      </p>
                      <p className="mt-3 rounded-xl bg-card p-4 text-base font-semibold text-foreground">
                        &ldquo;{challenge.maskedExample}&rdquo;
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Gợi ý: <strong>{currentWord.meaningVi}</strong> (
                        {currentWord.partOfSpeech}, bắt đầu bằng chữ &ldquo;
                        {currentWord.word[0].toUpperCase()}&rdquo;)
                      </p>
                    </div>
                  )}

                  {/* Answer Controls */}
                  {challenge.kind === 'LISTEN_CHOOSE' ||
                  challenge.kind === 'MEANING_QUIZ' ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {challenge.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            setSelectedOption(opt);
                            void handleSubmitChallenge(opt);
                          }}
                          className={cn(
                            'rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all hover:border-primary hover:bg-primary/[0.04]',
                            selectedOption === opt &&
                              'border-primary bg-primary/10 text-primary',
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSubmitChallenge();
                      }}
                      className="flex flex-col gap-2 sm:flex-row"
                    >
                      <Input
                        autoFocus
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        placeholder="Gõ từ tiếng Anh bạn vừa học..."
                        className="flex-1"
                      />
                      <Button
                        type="submit"
                        disabled={submitting || !typedAnswer.trim()}
                      >
                        {submitting ? 'Đang kiểm tra...' : 'Kiểm tra đáp án'}
                      </Button>
                    </form>
                  )}

                  <div className="flex items-center justify-between border-t pt-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep('study')}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Xem lại thẻ từ
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={() => void handleSubmitChallenge('', false)}
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                      Tôi chưa nhớ từ này (Về Cấp 1)
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3: INSTANT RESULT & SRS LEVEL TRANSITION */}
              {step === 'result' && currentRecord && (
                <div className="space-y-5">
                  <div
                    className={cn(
                      'rounded-2xl border p-5',
                      currentRecord.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-amber-200 bg-amber-50/70',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {currentRecord.isCorrect ? (
                          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                        ) : (
                          <XCircle className="h-6 w-6 text-amber-600" />
                        )}
                        <h3 className="text-base font-bold text-foreground">
                          {currentRecord.isCorrect
                            ? 'Chính xác! Đã nâng bậc Spaced Repetition'
                            : 'Chưa đúng — Đưa về Cấp 1 để ôn lại sớm'}
                        </h3>
                      </div>

                      <Badge
                        variant={
                          currentRecord.isCorrect ? 'success' : 'warning'
                        }
                      >
                        Cấp {currentRecord.transition.previousLevel} → Cấp{' '}
                        {currentRecord.transition.nextLevel} (
                        {currentRecord.transition.levelNameVi} ·{' '}
                        {currentRecord.transition.intervalLabelVi})
                      </Badge>
                    </div>

                    {!currentRecord.isCorrect && (
                      <p className="mt-2 text-xs text-amber-900">
                        Bạn trả lời:{' '}
                        <strong>
                          {currentRecord.userAnswer || '(Chưa nhớ)'}
                        </strong>{' '}
                        · Đáp án đúng:{' '}
                        <strong>{currentRecord.correctAnswer}</strong>
                      </p>
                    )}

                    <div className="mt-4 rounded-xl border bg-card p-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-lg font-bold text-primary">
                            {currentRecord.word.word}
                          </span>{' '}
                          <code className="text-xs text-muted-foreground">
                            {currentRecord.word.phoneticIpa}
                          </code>{' '}
                          <em className="text-xs text-muted-foreground">
                            ({currentRecord.word.partOfSpeech})
                          </em>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void playAudio(currentRecord.word.audioUrl, 1.0)
                          }
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Nghe lại
                        </Button>
                      </div>
                      <p className="mt-1.5 font-semibold text-foreground">
                        {currentRecord.word.meaningVi}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {currentRecord.word.explanationVi}
                      </p>
                      <p className="mt-2 text-xs italic text-muted-foreground">
                        &ldquo;{currentRecord.word.exampleEn}&rdquo; —{' '}
                        {currentRecord.word.exampleVi}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button type="button" size="lg" onClick={handleNextWord}>
                      {currentIndex + 1 < totalItems
                        ? 'Từ tiếp theo'
                        : 'Xem tổng kết phiên ôn'}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}

export default function VocabularyReviewPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="mx-auto max-w-3xl space-y-4">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-72 w-full" />
          </div>
        </AppShell>
      }
    >
      <SrsReviewWorkspace />
    </Suspense>
  );
}
