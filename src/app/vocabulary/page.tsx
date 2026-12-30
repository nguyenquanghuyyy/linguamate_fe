'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Heart,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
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
  SRS_OPEN_EVENT,
  SRS_UPDATED_EVENT,
} from '@/components/vocabulary/srs-popup-trigger';
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  type SrsSummaryResponse,
  type SrsTransitionInfo,
  type VocabularyCategoriesResponse,
  type VocabularyQuizResponse,
  type VocabularyQuizSource,
  type VocabularyQuizSubmitResponse,
  type VocabularyWordItem,
} from '@/lib/types';
import { cn } from '@/lib/utils';

type ActiveMode = 'browse' | 'flashcards' | 'quiz';
type FilterMode = 'TOPIC' | 'FAVORITES' | 'REVIEW';

const SRS_INTERVAL_LABELS: Record<number, string> = {
  1: '2 phút',
  2: '15 phút',
  3: '1 giờ',
  4: '1 ngày',
  5: '3 ngày',
  6: '7 ngày',
  7: '21 ngày',
  8: '2 tháng',
};

function formatNextReviewRelative(iso: string | null, isDue: boolean): string {
  if (isDue) return 'Sẵn sàng ôn ngay';
  if (!iso) return 'Chưa có lịch ôn';
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return 'Sẵn sàng ôn ngay';
  const diffMin = Math.ceil(diffMs / 60000);
  if (diffMin < 60) return `Ôn sau ${diffMin} phút`;
  const diffHours = Math.ceil(diffMin / 60);
  if (diffHours < 24) return `Ôn sau ${diffHours} giờ`;
  const diffDays = Math.ceil(diffHours / 24);
  return `Ôn sau ${diffDays} ngày`;
}

function srsProgressBadge(progress: VocabularyWordItem['progress']) {
  if (progress.srsLevel <= 0) {
    return <Badge variant="outline">Từ mới</Badge>;
  }
  if (progress.isDue) {
    return (
      <Badge variant="warning">
        Cấp {progress.srsLevel} · {progress.srsLevelNameVi} (Đến hạn)
      </Badge>
    );
  }
  if (progress.srsLevel >= 5) {
    return (
      <Badge variant="success">
        Cấp {progress.srsLevel} · {progress.srsLevelNameVi}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      Cấp {progress.srsLevel} · {progress.srsLevelNameVi}
    </Badge>
  );
}

export default function VocabularyPage() {
  const [catalog, setCatalog] = useState<VocabularyCategoriesResponse | null>(
    null,
  );
  const [srsSummary, setSrsSummary] = useState<SrsSummaryResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [activeMode, setActiveMode] = useState<ActiveMode>('browse');
  const [filterMode, setFilterMode] = useState<FilterMode>('TOPIC');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [words, setWords] = useState<VocabularyWordItem[]>([]);
  const [wordsLoading, setWordsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedWord, setSelectedWord] = useState<VocabularyWordItem | null>(
    null,
  );

  // Audio playback (VOC-03)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingWordId, setPlayingWordId] = useState<string | null>(null);

  // Flashcards state (VOC-05)
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [cardSubmitting, setCardSubmitting] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [lastTransitionNote, setLastTransitionNote] = useState<{
    word: string;
    remembered: boolean;
    transition: SrsTransitionInfo;
  } | null>(null);

  // Quiz state (VOC-06)
  const [quiz, setQuiz] = useState<VocabularyQuizResponse | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizResult, setQuizResult] =
    useState<VocabularyQuizSubmitResponse | null>(null);

  const wordsReqSeqRef = useRef(0);
  const quizReqSeqRef = useRef(0);

  const loadOverviewData = useCallback(async () => {
    try {
      const [catRes, srsRes] = await Promise.all([
        apiFetch<VocabularyCategoriesResponse>('/api/vocabulary/categories'),
        apiFetch<SrsSummaryResponse>('/api/vocabulary/srs/summary'),
      ]);
      setCatalog(catRes);
      setSrsSummary(srsRes);
      setSelectedTopicId((prev) => {
        if (prev) return prev;
        return catRes.categories[0]?.topics[0]?.id ?? null;
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh mục chủ điểm từ vựng.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverviewData();
  }, [loadOverviewData]);

  const loadWords = useCallback(async () => {
    if (filterMode === 'TOPIC' && !selectedTopicId && catalogLoading) {
      return;
    }
    const reqId = ++wordsReqSeqRef.current;
    setWordsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterMode === 'TOPIC' && selectedTopicId) {
        params.set('topicId', selectedTopicId);
      } else if (filterMode === 'FAVORITES') {
        params.set('favoritesOnly', 'true');
      } else if (filterMode === 'REVIEW') {
        params.set('reviewOnly', 'true');
      }
      if (appliedSearch) {
        params.set('search', appliedSearch);
      }

      const res = await apiFetch<{ items: VocabularyWordItem[]; total: number }>(
        `/api/vocabulary/words?${params.toString()}`,
      );
      if (reqId !== wordsReqSeqRef.current) return;
      setWords(res.items);
      setSelectedWord((prev) => {
        if (res.items.length === 0) return null;
        if (prev) {
          const found = res.items.find((w) => w.id === prev.id);
          if (found) return found;
        }
        return res.items[0];
      });
      setCardIndex(0);
      setCardFlipped(false);
    } catch (err) {
      if (reqId !== wordsReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh sách từ vựng.',
      );
    } finally {
      if (reqId === wordsReqSeqRef.current) {
        setWordsLoading(false);
      }
    }
  }, [filterMode, selectedTopicId, appliedSearch, catalogLoading]);

  useEffect(() => {
    void loadWords();
  }, [loadWords]);

  useEffect(() => {
    if (words.length === 0 && cardIndex !== 0) {
      setCardIndex(0);
    } else if (words.length > 0 && cardIndex >= words.length) {
      setCardIndex(words.length - 1);
    }
  }, [words.length, cardIndex]);

  const playWordAudio = async (wordItem: VocabularyWordItem) => {
    try {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.src = wordItem.audioUrl;
      audio.currentTime = 0;
      setPlayingWordId(wordItem.id);
      audio.onended = () => setPlayingWordId(null);
      audio.onerror = () => setPlayingWordId(null);
      await audio.play();
    } catch {
      setPlayingWordId(null);
    }
  };

  // VOC-04: Toggle favorite
  const handleToggleFavorite = async (wordItem: VocabularyWordItem) => {
    const nextFav = !wordItem.progress.isFavorite;
    try {
      await apiFetch(`/api/vocabulary/words/${wordItem.id}/favorite`, {
        method: 'POST',
        body: JSON.stringify({ isFavorite: nextFav }),
      });

      setWords((prev) => {
        const updated = prev.map((w) =>
          w.id === wordItem.id
            ? { ...w, progress: { ...w.progress, isFavorite: nextFav } }
            : w,
        );
        return filterMode === 'FAVORITES'
          ? updated.filter((w) => w.progress.isFavorite)
          : updated;
      });
      setSelectedWord((prev) =>
        prev && prev.id === wordItem.id
          ? { ...prev, progress: { ...prev.progress, isFavorite: nextFav } }
          : prev,
      );
      void loadOverviewData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật danh sách từ yêu thích.',
      );
    }
  };

  // VOC-05 & VOC-07 & SRS
  const handleFlashcardDecision = async (remembered: boolean) => {
    const currentCard = words[cardIndex];
    if (!currentCard) return;

    setCardSubmitting(true);
    try {
      const res = await apiFetch<{
        wordId: string;
        transition: SrsTransitionInfo;
        progress: VocabularyWordItem['progress'];
      }>(`/api/vocabulary/words/${currentCard.id}/flashcard`, {
        method: 'POST',
        body: JSON.stringify({ remembered }),
      });

      setLastTransitionNote({
        word: currentCard.word,
        remembered,
        transition: res.transition,
      });

      setWords((prev) =>
        prev.map((w) =>
          w.id === currentCard.id ? { ...w, progress: res.progress } : w,
        ),
      );
      setSelectedWord((prev) =>
        prev && prev.id === currentCard.id
          ? { ...prev, progress: res.progress }
          : prev,
      );
      setSessionReviewed((n) => n + 1);
      setCardFlipped(false);
      setCardIndex((idx) => (idx + 1 < words.length ? idx + 1 : 0));
      void loadOverviewData();
      window.dispatchEvent(new Event(SRS_UPDATED_EVENT));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu tiến độ thẻ từ vựng.',
      );
    } finally {
      setCardSubmitting(false);
    }
  };

  // VOC-06: Start quiz
  const startQuiz = useCallback(async () => {
    const reqId = ++quizReqSeqRef.current;
    setQuizLoading(true);
    setQuizResult(null);
    setQuizAnswers({});
    setError(null);
    try {
      const source: VocabularyQuizSource = filterMode;
      const params = new URLSearchParams();
      params.set('source', source);
      params.set('count', '8');
      if (source === 'TOPIC' && selectedTopicId) {
        params.set('topicId', selectedTopicId);
      }

      const res = await apiFetch<VocabularyQuizResponse>(
        `/api/vocabulary/quiz?${params.toString()}`,
      );
      if (reqId !== quizReqSeqRef.current) return;
      setQuiz(res);
    } catch (err) {
      if (reqId !== quizReqSeqRef.current) return;
      setQuiz(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tạo bài kiểm tra từ vựng.',
      );
    } finally {
      if (reqId === quizReqSeqRef.current) {
        setQuizLoading(false);
      }
    }
  }, [filterMode, selectedTopicId]);

  useEffect(() => {
    if (activeMode === 'quiz') {
      void startQuiz();
    }
  }, [activeMode, startQuiz]);

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz) return;

    setQuizSubmitting(true);
    setError(null);
    try {
      const payload = {
        source: quiz.source,
        topicId: quiz.topicId ?? undefined,
        answers: quiz.questions.map((q) => ({
          wordId: q.wordId,
          questionType: q.questionType,
          userAnswer: quizAnswers[q.wordId] ?? '',
        })),
      };

      const res = await apiFetch<VocabularyQuizSubmitResponse>(
        '/api/vocabulary/quiz/submit',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setQuizResult(res);
      void loadOverviewData();
      void loadWords();
      window.dispatchEvent(new Event(SRS_UPDATED_EVENT));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể nộp bài kiểm tra từ vựng.',
      );
    } finally {
      setQuizSubmitting(false);
    }
  };

  const currentFlashcard = words[cardIndex] ?? null;
  const nextLevelIfRemembered = currentFlashcard
    ? Math.min(8, currentFlashcard.progress.srsLevel + 1)
    : 1;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header + SRS Popup shortcut + 3 Learning Modes */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Từ vựng tiếng Anh Mỹ
              </h1>
              {srsSummary && (
                <Badge variant="secondary">
                  {srsSummary.learnedTotal}/{srsSummary.totalWords} từ đã đưa vào
                  SRS
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Học từ theo chủ điểm, nghe phát âm chuẩn Mỹ và ôn luyện ngắt quãng
              8 bậc qua biểu tượng <strong>Ôn SRS</strong> ở góc trên bên phải.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.dispatchEvent(new Event(SRS_OPEN_EVENT))}
            >
              <Brain className="h-4 w-4 text-primary" />
              Bảng SRS 8 bậc
              {srsSummary && srsSummary.dueTotal > 0 && (
                <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px]">
                  {srsSummary.dueTotal} ôn
                </Badge>
              )}
            </Button>

            <div className="inline-flex rounded-lg border bg-card p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setActiveMode('browse')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeMode === 'browse'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Từ điển chủ đề
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('flashcards')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeMode === 'flashcards'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                Flashcards
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('quiz')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeMode === 'quiz'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Kiểm tra (Quiz)
              </button>
            </div>
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Personal Lists & Categories -> Topics */}
          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Danh sách cá nhân</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('REVIEW');
                    setAppliedSearch('');
                    setSearchInput('');
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                    filterMode === 'REVIEW'
                      ? 'border-primary bg-accent/60 text-primary'
                      : 'hover:bg-accent/30',
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                    Từ đến hạn cần ôn
                  </span>
                  <Badge variant="warning">
                    {catalog?.summary.needsReviewCount ?? 0}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('FAVORITES');
                    setAppliedSearch('');
                    setSearchInput('');
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                    filterMode === 'FAVORITES'
                      ? 'border-primary bg-accent/60 text-primary'
                      : 'hover:bg-accent/30',
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Heart className="h-4 w-4 text-rose-500" />
                    Từ yêu thích đã lưu
                  </span>
                  <Badge variant="secondary">
                    {catalog?.summary.favoriteCount ?? 0}
                  </Badge>
                </button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Chủ điểm &amp; Chủ đề (VOC-01)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {catalogLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : (
                  catalog?.categories.map((cat) => (
                    <div key={cat.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>{cat.nameVi}</span>
                        <span className="text-muted-foreground">
                          {cat.totalWords} từ
                        </span>
                      </div>
                      <div className="space-y-1 pl-2">
                        {cat.topics.map((top) => {
                          const active =
                            filterMode === 'TOPIC' &&
                            selectedTopicId === top.id;
                          return (
                            <button
                              key={top.id}
                              type="button"
                              onClick={() => {
                                setFilterMode('TOPIC');
                                setSelectedTopicId(top.id);
                              }}
                              className={cn(
                                'flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                                active
                                  ? 'bg-primary font-medium text-primary-foreground'
                                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                              )}
                            >
                              <span className="truncate pr-2">
                                {top.nameVi}
                              </span>
                              <span className="shrink-0 text-[11px] opacity-85">
                                {top.masteredCount}/{top.wordCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right column: Active Mode Workspace */}
          <div className="space-y-4 lg:col-span-8">
            {/* MODE 1: BROWSE & DETAIL (VOC-01..04) */}
            {activeMode === 'browse' && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setAppliedSearch(searchInput.trim());
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
                      className="pl-9"
                    />
                  </div>
                  <Button type="submit" variant="secondary">
                    Tìm
                  </Button>
                </form>

                {wordsLoading ? (
                  <Skeleton className="h-80 w-full" />
                ) : words.length === 0 ? (
                  <Card>
                    <CardContent className="py-12 text-center text-sm text-muted-foreground">
                      {filterMode === 'FAVORITES'
                        ? 'Bạn chưa lưu từ yêu thích nào. Hãy nhấn biểu tượng trái tim trên từ bất kỳ để lưu.'
                        : filterMode === 'REVIEW'
                          ? 'Tuyệt vời! Hiện không có từ nào đến hạn cần ôn lại.'
                          : 'Không tìm thấy từ vựng phù hợp.'}
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-12">
                    <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1 md:col-span-5">
                      {words.map((w) => {
                        const isSelected = selectedWord?.id === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setSelectedWord(w)}
                            className={cn(
                              'w-full rounded-xl border p-3 text-left transition-all',
                              isSelected
                                ? 'border-primary bg-accent/50 ring-1 ring-primary'
                                : 'bg-card hover:border-primary/40',
                            )}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-foreground">
                                {w.word}
                              </span>
                              <span className="text-[11px] italic text-muted-foreground">
                                {w.partOfSpeech}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {w.meaningVi}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-1">
                              {srsProgressBadge(w.progress)}
                              {w.progress.isFavorite && (
                                <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="md:col-span-7">
                      {selectedWord && (
                        <Card className="sticky top-20">
                          <CardHeader className="space-y-3 border-b pb-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline">
                                  {selectedWord.topic.category.nameVi} →{' '}
                                  {selectedWord.topic.nameVi}
                                </Badge>
                                <Badge variant="secondary">
                                  {
                                    ENGLISH_LEVEL_LABELS[
                                      selectedWord.topic.level
                                    ]
                                  }
                                </Badge>
                              </div>

                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  void handleToggleFavorite(selectedWord)
                                }
                              >
                                <Heart
                                  className={cn(
                                    'h-4 w-4',
                                    selectedWord.progress.isFavorite
                                      ? 'fill-rose-500 text-rose-500'
                                      : 'text-muted-foreground',
                                  )}
                                />
                                {selectedWord.progress.isFavorite
                                  ? 'Đã yêu thích'
                                  : 'Lưu yêu thích'}
                              </Button>
                            </div>

                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <CardTitle className="text-2xl font-bold text-primary">
                                  {selectedWord.word}
                                </CardTitle>
                                <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                                  <code className="rounded bg-muted px-2 py-0.5 text-foreground">
                                    {selectedWord.phoneticIpa}
                                  </code>
                                  <span className="italic">
                                    ({selectedWord.partOfSpeech})
                                  </span>
                                </div>
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void playWordAudio(selectedWord)}
                              >
                                <Volume2 className="h-4 w-4" />
                                {playingWordId === selectedWord.id
                                  ? 'Đang phát...'
                                  : 'Nghe phát âm'}
                              </Button>
                            </div>
                          </CardHeader>

                          <CardContent className="space-y-4 pt-4 text-sm">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Nghĩa tiếng Việt
                              </p>
                              <p className="mt-1 text-base font-semibold text-foreground">
                                {selectedWord.meaningVi}
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {selectedWord.explanationVi}
                              </p>
                            </div>

                            <div className="rounded-lg border bg-muted/35 p-3.5">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Ví dụ ngữ cảnh (en-US)
                              </p>
                              <p className="mt-1 font-medium text-foreground">
                                &ldquo;{selectedWord.exampleEn}&rdquo;
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                → {selectedWord.exampleVi}
                              </p>
                            </div>

                            <div className="space-y-2 border-t pt-3 text-xs text-muted-foreground">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span>Bậc SRS:</span>
                                  {srsProgressBadge(selectedWord.progress)}
                                </div>
                                <span>
                                  Đúng {selectedWord.progress.correctCount} ·
                                  Chưa nhớ{' '}
                                  {selectedWord.progress.incorrectCount}
                                </span>
                              </div>
                              {selectedWord.progress.srsLevel > 0 && (
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>
                                    Chu kỳ bậc hiện tại:{' '}
                                    <strong>
                                      {selectedWord.progress.srsIntervalLabelVi}
                                    </strong>{' '}
                                    ·{' '}
                                    {formatNextReviewRelative(
                                      selectedWord.progress.nextReviewAt,
                                      selectedWord.progress.isDue,
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* MODE 2: TWO-SIDED FLASHCARDS (VOC-05) */}
            {activeMode === 'flashcards' && (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-4">
                  <div>
                    <CardTitle className="text-lg">
                      Thẻ học hai mặt theo chủ đề (Flashcards)
                    </CardTitle>
                    <CardDescription>
                      Nhấn vào thẻ để lật xem nghĩa. Đã nhớ sẽ tăng 1 bậc SRS;
                      Chưa nhớ đưa về Cấp 1 (2 phút).
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">
                    Đã ôn phiên này: {sessionReviewed} lượt
                  </Badge>
                </CardHeader>

                <CardContent className="space-y-4 pt-6">
                  {lastTransitionNote && (
                    <div
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs',
                        lastTransitionNote.remembered
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                          : 'border-amber-200 bg-amber-50/70 text-amber-900',
                      )}
                    >
                      <span>
                        <strong>{lastTransitionNote.word}</strong>:{' '}
                        {lastTransitionNote.remembered
                          ? `Cấp ${lastTransitionNote.transition.previousLevel} → Cấp ${lastTransitionNote.transition.nextLevel} (${lastTransitionNote.transition.levelNameVi})`
                          : `Đưa về Cấp ${lastTransitionNote.transition.nextLevel} (${lastTransitionNote.transition.levelNameVi})`}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="h-3.5 w-3.5" />
                        Hẹn ôn sau{' '}
                        {lastTransitionNote.transition.intervalLabelVi}
                      </span>
                    </div>
                  )}

                  {wordsLoading ? (
                    <Skeleton className="h-64 w-full" />
                  ) : !currentFlashcard ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Không có từ nào trong nhóm đang chọn để ôn Flashcards.
                    </p>
                  ) : (
                    <div className="mx-auto max-w-lg space-y-5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          Thẻ {cardIndex + 1} / {words.length}
                        </span>
                        {srsProgressBadge(currentFlashcard.progress)}
                      </div>

                      <div
                        onClick={() => setCardFlipped((f) => !f)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            setCardFlipped((f) => !f);
                          }
                        }}
                        className="flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-primary/30 bg-gradient-to-b from-card to-muted/30 p-6 text-center shadow-sm transition-all hover:border-primary"
                      >
                        {!cardFlipped ? (
                          <div className="space-y-3">
                            <Badge variant="outline">
                              Mặt trước – Tiếng Anh
                            </Badge>
                            <h2 className="text-3xl font-extrabold text-primary">
                              {currentFlashcard.word}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                              <code>{currentFlashcard.phoneticIpa}</code> ·{' '}
                              <em>{currentFlashcard.partOfSpeech}</em>
                            </p>
                            <p className="pt-2 text-xs text-muted-foreground">
                              (Nhấn vào thẻ để lật xem nghĩa &amp; ví dụ)
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <Badge variant="secondary">
                              Mặt sau – Nghĩa &amp; Ví dụ
                            </Badge>
                            <h3 className="text-xl font-bold text-foreground">
                              {currentFlashcard.meaningVi}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {currentFlashcard.explanationVi}
                            </p>
                            <div className="rounded-lg bg-card p-3 text-xs">
                              <p className="font-medium text-foreground">
                                &ldquo;{currentFlashcard.exampleEn}&rdquo;
                              </p>
                              <p className="mt-1 text-muted-foreground">
                                {currentFlashcard.exampleVi}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void playWordAudio(currentFlashcard)}
                        >
                          <Volume2 className="h-4 w-4" />
                          Nghe phát âm
                        </Button>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={cardSubmitting}
                            onClick={() => void handleFlashcardDecision(false)}
                          >
                            <RotateCcw className="h-4 w-4 text-amber-600" />
                            Chưa nhớ (2 phút)
                          </Button>
                          <Button
                            type="button"
                            disabled={cardSubmitting}
                            onClick={() => void handleFlashcardDecision(true)}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Đã nhớ (Cấp {nextLevelIfRemembered} ·{' '}
                            {SRS_INTERVAL_LABELS[nextLevelIfRemembered]})
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* MODE 3: VOCABULARY QUIZ (VOC-06) */}
            {activeMode === 'quiz' && (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-4">
                  <div>
                    <CardTitle className="text-lg">
                      Bài kiểm tra từ vựng (Trắc nghiệm · Ghép nghĩa · Điền từ)
                    </CardTitle>
                    <CardDescription>
                      Trả lời đúng tăng 1 bậc Spaced Repetition; trả lời sai đưa
                      về Cấp 1 (ôn lại sau 2 phút).
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void startQuiz()}
                    disabled={quizLoading}
                  >
                    <Sparkles className="h-4 w-4" />
                    Đề mới
                  </Button>
                </CardHeader>

                <CardContent className="pt-6">
                  {quizLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-24 w-full" />
                      <Skeleton className="h-24 w-full" />
                    </div>
                  ) : quizResult ? (
                    <div className="space-y-5">
                      <div className="rounded-xl border bg-accent/40 p-4 text-center">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Kết quả bài kiểm tra
                        </p>
                        <p className="mt-1 text-3xl font-extrabold text-primary">
                          {quizResult.scorePercent}% ({quizResult.correctAnswers}
                          /{quizResult.totalQuestions} câu đúng)
                        </p>
                      </div>

                      <div className="space-y-3">
                        {quizResult.results.map((r, idx) => (
                          <div
                            key={`${r.wordId}-${idx}`}
                            className={cn(
                              'rounded-xl border p-4 text-sm',
                              r.isCorrect
                                ? 'border-emerald-200 bg-emerald-50/50'
                                : 'border-red-200 bg-red-50/50',
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                Câu {idx + 1}: {r.word}{' '}
                                <code className="text-xs font-normal">
                                  {r.phoneticIpa}
                                </code>
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline" className="text-[11px]">
                                  Cấp {r.previousSrsLevel} → Cấp {r.nextSrsLevel}{' '}
                                  ({r.srsLevelNameVi} · {r.nextIntervalLabelVi})
                                </Badge>
                                {r.isCorrect ? (
                                  <Badge variant="success">
                                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                    Chính xác
                                  </Badge>
                                ) : (
                                  <Badge variant="destructive">
                                    <XCircle className="mr-1 h-3.5 w-3.5" />
                                    Chưa đúng
                                  </Badge>
                                )}
                              </div>
                            </div>

                            {!r.isCorrect && (
                              <p className="mt-1 text-xs text-red-800">
                                Bạn trả lời:{' '}
                                <strong>{r.userAnswer || '(Bỏ trống)'}</strong>{' '}
                                · Đáp án đúng: <strong>{r.correctAnswer}</strong>
                              </p>
                            )}

                            <p className="mt-1.5 text-xs text-muted-foreground">
                              <strong>Giải thích:</strong> {r.meaningVi} —{' '}
                              {r.explanationVi}
                            </p>
                            <p className="mt-1 text-xs italic text-muted-foreground">
                              Ví dụ: &ldquo;{r.exampleEn}&rdquo; ({r.exampleVi})
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : !quiz || quiz.questions.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Chưa đủ từ vựng trong nhóm đang chọn để tạo bài kiểm tra.
                    </p>
                  ) : (
                    <form onSubmit={handleSubmitQuiz} className="space-y-5">
                      {quiz.questions.map((q, idx) => (
                        <div
                          key={q.wordId}
                          className="space-y-3 rounded-xl border p-4"
                        >
                          <p className="text-sm font-semibold">
                            Câu {idx + 1}: {q.prompt}
                          </p>

                          {q.questionType === 'FILL_BLANK' ? (
                            <div className="space-y-2">
                              <p className="rounded-lg bg-muted p-3 text-sm font-medium">
                                &ldquo;{q.maskedExampleEn}&rdquo;
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Gợi ý: {q.hintVi}
                              </p>
                              <Input
                                placeholder="Nhập từ tiếng Anh còn thiếu..."
                                value={quizAnswers[q.wordId] ?? ''}
                                onChange={(e) =>
                                  setQuizAnswers((prev) => ({
                                    ...prev,
                                    [q.wordId]: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {q.options?.map((opt) => {
                                const chosen = quizAnswers[q.wordId] === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [q.wordId]: opt,
                                      }))
                                    }
                                    className={cn(
                                      'rounded-lg border px-3 py-2.5 text-left text-xs transition-colors',
                                      chosen
                                        ? 'border-primary bg-primary font-medium text-primary-foreground'
                                        : 'hover:bg-accent/40',
                                    )}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}

                      <Button
                        type="submit"
                        size="lg"
                        className="w-full"
                        disabled={quizSubmitting}
                      >
                        {quizSubmitting
                          ? 'Đang chấm điểm...'
                          : 'Nộp bài kiểm tra'}
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
