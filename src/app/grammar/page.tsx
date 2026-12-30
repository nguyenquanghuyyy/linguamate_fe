'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Lightbulb,
  RotateCcw,
  Sparkles,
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
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  type GrammarExercisesResponse,
  type GrammarExerciseType,
  type GrammarGroupsResponse,
  type GrammarLessonDetail,
  type GrammarMasteryStatus,
  type GrammarSubmitResponse,
} from '@/lib/types';
import { cn } from '@/lib/utils';

type ActiveTab = 'lesson' | 'practice';
type MasteryFilter = 'ALL' | GrammarMasteryStatus;

function masteryBadge(status: GrammarMasteryStatus) {
  switch (status) {
    case 'MASTERED':
      return <Badge variant="success">Đã nắm vững</Badge>;
    case 'IN_PROGRESS':
      return <Badge variant="secondary">Đang củng cố</Badge>;
    case 'NEEDS_REVIEW':
      return <Badge variant="warning">Cần học lại</Badge>;
    default:
      return <Badge variant="outline">Chưa học</Badge>;
  }
}

function questionTypeBadge(type: GrammarExerciseType) {
  switch (type) {
    case 'MULTIPLE_CHOICE':
      return <Badge variant="secondary">Trắc nghiệm</Badge>;
    case 'FILL_BLANK':
      return <Badge variant="outline">Điền từ</Badge>;
    case 'ERROR_CORRECTION':
      return <Badge variant="warning">Sửa lỗi sai</Badge>;
  }
}

function formatDateVi(iso: string): string {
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

export default function GrammarPage() {
  const [catalog, setCatalog] = useState<GrammarGroupsResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('ALL');

  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('lesson');

  const [lessonDetail, setLessonDetail] = useState<GrammarLessonDetail | null>(
    null,
  );
  const [lessonLoading, setLessonLoading] = useState(false);

  const [exercisesData, setExercisesData] =
    useState<GrammarExercisesResponse | null>(null);
  const [exercisesLoading, setExercisesLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] =
    useState<GrammarSubmitResponse | null>(null);

  const [error, setError] = useState<string | null>(null);
  const lessonReqSeqRef = useRef(0);
  const exercisesReqSeqRef = useRef(0);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await apiFetch<GrammarGroupsResponse>('/api/grammar/groups');
      setCatalog(res);
      setSelectedLessonId((prev) => {
        if (prev) return prev;
        return res.groups[0]?.lessons[0]?.id ?? null;
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh mục chủ điểm ngữ pháp.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadLesson = useCallback(async (lessonId: string) => {
    const reqSeq = ++lessonReqSeqRef.current;
    setLessonLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ lesson: GrammarLessonDetail }>(
        `/api/grammar/lessons/${lessonId}`,
      );
      if (reqSeq !== lessonReqSeqRef.current) return;
      setLessonDetail(res.lesson);
    } catch (err) {
      if (reqSeq !== lessonReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải nội dung bài học ngữ pháp.',
      );
    } finally {
      if (reqSeq === lessonReqSeqRef.current) {
        setLessonLoading(false);
      }
    }
  }, []);

  const loadExercises = useCallback(async (lessonId: string) => {
    const reqSeq = ++exercisesReqSeqRef.current;
    setExercisesLoading(true);
    setError(null);
    setAnswers({});
    setSubmitResult(null);
    try {
      const res = await apiFetch<GrammarExercisesResponse>(
        `/api/grammar/lessons/${lessonId}/exercises`,
      );
      if (reqSeq !== exercisesReqSeqRef.current) return;
      setExercisesData(res);
    } catch (err) {
      if (reqSeq !== exercisesReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải bộ bài tập ngữ pháp.',
      );
    } finally {
      if (reqSeq === exercisesReqSeqRef.current) {
        setExercisesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedLessonId) return;
    void loadLesson(selectedLessonId);
    void loadExercises(selectedLessonId);
  }, [selectedLessonId, loadLesson, loadExercises]);

  const handleSubmitExercises = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLessonId || !exercisesData) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        answers: exercisesData.exercises.map((ex) => ({
          exerciseId: ex.id,
          userAnswer: answers[ex.id] ?? '',
        })),
      };

      const res = await apiFetch<GrammarSubmitResponse>(
        `/api/grammar/lessons/${selectedLessonId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setSubmitResult(res);
      void loadCatalog();
      void loadLesson(selectedLessonId);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể nộp bài tập ngữ pháp.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredGroups =
    catalog?.groups
      .map((g) => ({
        ...g,
        lessons:
          masteryFilter === 'ALL'
            ? g.lessons
            : g.lessons.filter(
                (l) => l.progress.masteryStatus === masteryFilter,
              ),
      }))
      .filter((g) => g.lessons.length > 0) ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Ngữ pháp tiếng Anh ứng dụng
              </h1>
              {catalog && (
                <Badge variant="secondary">
                  {catalog.summary.masteredLessons}/
                  {catalog.summary.totalLessons} chủ điểm đã nắm vững
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Học lý thuyết cô đọng bằng tiếng Việt, tránh lỗi người Việt hay
              mắc, làm bài tập đa dạng và nhận giải thích chi tiết từng đáp án.
            </p>
          </div>

          <div className="inline-flex rounded-lg border bg-card p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('lesson')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'lesson'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              Lý thuyết (GRAM-02)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('practice')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'practice'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Bài tập &amp; Giải thích
            </button>
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: GRAM-01 & GRAM-05 Hierarchy + Mastery Filter */}
          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Lọc theo mức độ nắm vững (GRAM-05)
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['ALL', `Tất cả (${catalog?.summary.totalLessons ?? 0})`],
                    [
                      'NEEDS_REVIEW',
                      `Cần học lại (${catalog?.summary.needsReviewLessons ?? 0})`,
                    ],
                    [
                      'IN_PROGRESS',
                      `Đang củng cố (${catalog?.summary.inProgressLessons ?? 0})`,
                    ],
                    [
                      'MASTERED',
                      `Đã nắm vững (${catalog?.summary.masteredLessons ?? 0})`,
                    ],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMasteryFilter(val)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                      masteryFilter === val
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Chủ điểm ngữ pháp (GRAM-01)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {catalogLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : filteredGroups.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Không có bài học nào khớp bộ lọc trạng thái này.
                  </p>
                ) : (
                  filteredGroups.map((group) => (
                    <div key={group.id} className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>{group.nameVi}</span>
                        <span className="text-muted-foreground">
                          {group.masteredCount}/{group.totalLessons}
                        </span>
                      </div>
                      <div className="space-y-1.5 pl-1">
                        {group.lessons.map((lesson) => {
                          const isSelected = selectedLessonId === lesson.id;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => {
                                setSelectedLessonId(lesson.id);
                                setActiveTab('lesson');
                              }}
                              className={cn(
                                'w-full rounded-xl border p-2.5 text-left transition-all',
                                isSelected
                                  ? 'border-primary bg-primary/[0.05] ring-1 ring-primary'
                                  : 'bg-card hover:border-primary/40 hover:bg-muted/30',
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold text-foreground">
                                    {lesson.titleVi}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {lesson.titleEn}
                                  </p>
                                </div>
                                {masteryBadge(lesson.progress.masteryStatus)}
                              </div>
                              {lesson.progress.attemptsCount > 0 && (
                                <p className="mt-1.5 text-[10px] text-muted-foreground">
                                  Gần nhất: {lesson.progress.latestScorePercent}
                                  % · Cao nhất:{' '}
                                  {lesson.progress.bestScorePercent}%
                                </p>
                              )}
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

          {/* Right column: Lesson Theory OR Practice & Explanation */}
          <div className="space-y-4 lg:col-span-8">
            {lessonLoading || !lessonDetail ? (
              <Skeleton className="h-[460px] w-full" />
            ) : activeTab === 'lesson' ? (
              /* TAB 1: GRAM-02 LESSON THEORY */
              <Card>
                <CardHeader className="space-y-3 border-b pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">
                        {lessonDetail.group.nameVi}
                      </Badge>
                      <Badge variant="secondary">
                        {ENGLISH_LEVEL_LABELS[lessonDetail.level]}
                      </Badge>
                      {masteryBadge(lessonDetail.progress.masteryStatus)}
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab('practice')}
                    >
                      Làm bài tập ({lessonDetail.exerciseCount} câu)
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>

                  <div>
                    <CardTitle className="text-2xl font-bold text-primary">
                      {lessonDetail.titleVi}{' '}
                      <span className="text-base font-medium text-muted-foreground">
                        ({lessonDetail.titleEn})
                      </span>
                    </CardTitle>
                    <CardDescription className="mt-1.5 text-sm leading-relaxed text-foreground/85">
                      {lessonDetail.summaryVi}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-6 pt-6">
                  {/* Công thức & Cấu trúc */}
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-primary">
                      <BookOpenCheck className="h-4 w-4" />
                      1. Công thức &amp; Cấu trúc chuẩn
                    </h2>
                    <div className="space-y-2.5">
                      {lessonDetail.formulas.map((f, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border bg-muted/25 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              {f.label}
                            </span>
                            <code className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                              {f.structure}
                            </code>
                          </div>
                          <p className="mt-2 text-sm font-medium text-foreground">
                            &ldquo;{f.exampleEn}&rdquo;
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            → {f.exampleVi}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Cách dùng chi tiết */}
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-primary">
                      <Lightbulb className="h-4 w-4" />
                      2. Cách dùng &amp; Dấu hiệu nhận biết
                    </h2>
                    <div className="space-y-2.5">
                      {lessonDetail.usages.map((u, idx) => (
                        <div key={idx} className="rounded-xl border p-4">
                          <h3 className="text-sm font-semibold text-foreground">
                            {u.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {u.detailVi}
                          </p>
                          <div className="mt-2.5 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                            <p className="font-medium text-foreground">
                              &ldquo;{u.exampleEn}&rdquo;
                            </p>
                            <p className="mt-0.5 text-muted-foreground">
                              → {u.exampleVi}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Lỗi người Việt hay mắc */}
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-amber-700">
                      <AlertTriangle className="h-4 w-4" />
                      3. Lỗi thường gặp cần tránh
                    </h2>
                    <div className="space-y-2.5">
                      {lessonDetail.commonMistakes.map((m, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-xs"
                        >
                          <p className="text-red-700 line-through">
                            ✕ {m.wrongEn}
                          </p>
                          <p className="mt-1 font-semibold text-emerald-700">
                            ✓ {m.rightEn}
                          </p>
                          <p className="mt-1.5 text-muted-foreground">
                            {m.noteVi}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Lịch sử làm bài gần nhất trên chủ điểm này */}
                  {lessonDetail.recentAttempts.length > 0 && (
                    <section className="space-y-2 border-t pt-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Các lần làm bài gần nhất của bạn
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {lessonDetail.recentAttempts.map((att) => (
                          <div
                            key={att.id}
                            className="rounded-lg border bg-card px-3 py-1.5 text-xs"
                          >
                            <strong>{att.scorePercent}%</strong> (
                            {att.correctAnswers}/{att.totalQuestions}) ·{' '}
                            <span className="text-muted-foreground">
                              {formatDateVi(att.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="flex justify-end border-t pt-4">
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => setActiveTab('practice')}
                    >
                      Bắt đầu làm bài tập ngay ({lessonDetail.exerciseCount}{' '}
                      câu)
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* TAB 2: GRAM-03 & GRAM-04 EXERCISES + DETAILED EXPLANATIONS */
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-4">
                  <div>
                    <CardTitle className="text-lg">
                      Bài tập: {lessonDetail.titleVi}
                    </CardTitle>
                    <CardDescription>
                      Bao gồm Trắc nghiệm, Điền từ và Sửa lỗi sai. Đạt ≥ 80% để
                      đánh dấu Đã nắm vững.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (selectedLessonId) {
                        void loadExercises(selectedLessonId);
                      }
                    }}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Làm lại
                  </Button>
                </CardHeader>

                <CardContent className="pt-6">
                  {exercisesLoading || !exercisesData ? (
                    <div className="space-y-3">
                      <Skeleton className="h-24 w-full" />
                      <Skeleton className="h-24 w-full" />
                    </div>
                  ) : submitResult ? (
                    /* GRAM-04: DETAILED EXPLANATION AFTER SUBMISSION */
                    <div className="space-y-5">
                      <div className="flex flex-col items-center gap-2 rounded-xl border bg-primary/[0.04] p-5 text-center">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Kết quả bài tập ngữ pháp
                        </p>
                        <p className="text-3xl font-extrabold text-primary">
                          {submitResult.scorePercent}% (
                          {submitResult.correctAnswers}/
                          {submitResult.totalQuestions} câu đúng)
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <span>Mức độ nắm vững:</span>
                          {masteryBadge(submitResult.progress.masteryStatus)}
                        </div>
                      </div>

                      <div className="space-y-3">
                        {submitResult.results.map((r, idx) => (
                          <div
                            key={r.exerciseId}
                            className={cn(
                              'space-y-2 rounded-xl border p-4 text-sm',
                              r.isCorrect
                                ? 'border-emerald-200 bg-emerald-50/50'
                                : 'border-red-200 bg-red-50/50',
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                  Câu {idx + 1}
                                </span>
                                {questionTypeBadge(r.questionType)}
                              </div>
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

                            <p className="font-medium text-foreground">
                              {r.sentenceEn}
                            </p>

                            <div className="text-xs">
                              <span>
                                Bạn trả lời:{' '}
                                <strong>{r.userAnswer || '(Bỏ trống)'}</strong>
                              </span>
                              {!r.isCorrect && (
                                <span className="ml-3 text-emerald-800">
                                  Đáp án chuẩn:{' '}
                                  <strong>{r.correctAnswer}</strong>
                                </span>
                              )}
                            </div>

                            <div className="space-y-1.5 rounded-lg bg-card p-3 text-xs">
                              <p className="text-foreground">
                                <strong>Giải thích:</strong> {r.explanationVi}
                              </p>
                              <p className="text-primary">
                                <strong>Quy tắc liên quan:</strong>{' '}
                                {r.relatedRuleVi}
                              </p>
                              <p className="italic text-muted-foreground">
                                Ví dụ bổ sung: &ldquo;{r.extraExampleEn}&rdquo;
                                — {r.extraExampleVi}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap justify-between gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setActiveTab('lesson')}
                        >
                          Xem lại lý thuyết
                        </Button>
                        <Button
                          type="button"
                          onClick={() => {
                            if (selectedLessonId) {
                              void loadExercises(selectedLessonId);
                            }
                          }}
                        >
                          <Sparkles className="h-4 w-4" />
                          Làm lại bài tập này
                        </Button>
                      </div>
                    </div>
                  ) : (
                    /* GRAM-03: EXERCISE FORM */
                    <form onSubmit={handleSubmitExercises} className="space-y-5">
                      {exercisesData.exercises.map((ex, idx) => (
                        <div
                          key={ex.id}
                          className="space-y-3 rounded-xl border p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">
                              Câu {idx + 1} / {exercisesData.totalQuestions}
                            </span>
                            {questionTypeBadge(ex.questionType)}
                          </div>

                          <p className="text-xs font-medium text-muted-foreground">
                            {ex.promptVi}
                          </p>

                          <p className="rounded-lg bg-muted/50 px-3.5 py-2.5 text-sm font-semibold text-foreground">
                            {ex.sentenceEn}
                          </p>

                          {ex.questionType === 'MULTIPLE_CHOICE' &&
                          ex.options ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {ex.options.map((opt) => {
                                const chosen = answers[ex.id] === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setAnswers((prev) => ({
                                        ...prev,
                                        [ex.id]: opt,
                                      }))
                                    }
                                    className={cn(
                                      'rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors',
                                      chosen
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'bg-card hover:bg-accent/50',
                                    )}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <Input
                              value={answers[ex.id] ?? ''}
                              onChange={(e) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [ex.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                ex.questionType === 'ERROR_CORRECTION'
                                  ? 'Nhập từ hoặc cụm từ đúng thay thế...'
                                  : 'Nhập đáp án điền vào chỗ trống...'
                              }
                            />
                          )}
                        </div>
                      ))}

                      <Button
                        type="submit"
                        size="lg"
                        className="w-full"
                        disabled={submitting}
                      >
                        {submitting
                          ? 'Đang chấm điểm & giải thích...'
                          : 'Nộp bài tập ngữ pháp'}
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
