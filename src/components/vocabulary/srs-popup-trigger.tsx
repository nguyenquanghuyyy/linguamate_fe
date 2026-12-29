'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';
import type { SrsSummaryResponse } from '@/lib/types';
import { cn } from '@/lib/utils';

export const SRS_LIMIT_STORAGE_KEY = 'linguamate_srs_session_limit';
export const SRS_OPEN_EVENT = 'linguamate:open-srs-popup';
export const SRS_UPDATED_EVENT = 'linguamate:srs-updated';

const QUICK_LIMIT_PRESETS = [5, 10, 20, 30, 50];

const LEVEL_ACCENTS: Record<
  number,
  { pill: string; bar: string }
> = {
  1: { pill: 'bg-amber-100 text-amber-800 border-amber-200', bar: 'bg-amber-500' },
  2: { pill: 'bg-orange-100 text-orange-800 border-orange-200', bar: 'bg-orange-500' },
  3: { pill: 'bg-sky-100 text-sky-800 border-sky-200', bar: 'bg-sky-500' },
  4: { pill: 'bg-blue-100 text-blue-800 border-blue-200', bar: 'bg-blue-500' },
  5: { pill: 'bg-indigo-100 text-indigo-800 border-indigo-200', bar: 'bg-indigo-500' },
  6: { pill: 'bg-violet-100 text-violet-800 border-violet-200', bar: 'bg-violet-500' },
  7: { pill: 'bg-purple-100 text-purple-800 border-purple-200', bar: 'bg-purple-500' },
  8: { pill: 'bg-emerald-100 text-emerald-800 border-emerald-200', bar: 'bg-emerald-500' },
};

export function readStoredSrsLimit(): number {
  if (typeof window === 'undefined') return 10;
  const raw = window.localStorage.getItem(SRS_LIMIT_STORAGE_KEY);
  const parsed = raw !== null ? Number(raw) : NaN;
  if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 50) {
    return parsed;
  }
  return 10;
}

export function saveStoredSrsLimit(limit: number) {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(50, Math.round(limit)));
  window.localStorage.setItem(SRS_LIMIT_STORAGE_KEY, String(clamped));
}

function formatNextReviewRelative(iso: string | null): string {
  if (!iso) return 'Chưa có lịch ôn tiếp theo';
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return 'Sẵn sàng ôn ngay';
  const diffMin = Math.ceil(diffMs / 60000);
  if (diffMin < 60) return `Lần ôn tiếp theo sau ${diffMin} phút`;
  const diffHours = Math.ceil(diffMin / 60);
  if (diffHours < 24) return `Lần ôn tiếp theo sau ${diffHours} giờ`;
  const diffDays = Math.ceil(diffHours / 24);
  return `Lần ôn tiếp theo sau ${diffDays} ngày`;
}

export function SrsPopupTrigger() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<SrsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [sessionLimit, setSessionLimit] = useState<number>(10);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<SrsSummaryResponse>(
        '/api/vocabulary/srs/summary',
      );
      setSummary(res);
    } catch {
      // Bỏ qua lỗi mạng nền cho badge góc trên
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSessionLimit(readStoredSrsLimit());
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const onOpen = () => {
      setSessionLimit(readStoredSrsLimit());
      setOpen(true);
      void loadSummary();
    };
    const onUpdated = () => {
      void loadSummary();
    };

    window.addEventListener(SRS_OPEN_EVENT, onOpen);
    window.addEventListener(SRS_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SRS_OPEN_EVENT, onOpen);
      window.removeEventListener(SRS_UPDATED_EVENT, onUpdated);
    };
  }, [loadSummary]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleUpdateLimit = (next: number) => {
    const safe = Number.isNaN(next) ? 0 : Math.max(0, Math.min(50, Math.round(next)));
    setSessionLimit(safe);
    saveStoredSrsLimit(safe);
  };

  const handleStartReview = () => {
    if (sessionLimit <= 0) return;
    const params = new URLSearchParams();
    params.set('limit', String(sessionLimit));
    if (selectedLevel) {
      params.set('srsLevel', String(selectedLevel));
    }
    setOpen(false);
    router.push(`/vocabulary/review?${params.toString()}`);
  };

  const dueTotal = summary?.dueTotal ?? 0;
  const maxBucketCount = Math.max(
    1,
    ...(summary?.levels.map((l) => l.count) ?? [1]),
  );

  const shortTermLevels = summary?.levels.slice(0, 4) ?? [];
  const longTermLevels = summary?.levels.slice(4, 8) ?? [];

  return (
    <>
      {/* Icon mở Popup SRS ở góc trên bên phải */}
      <button
        type="button"
        onClick={() => {
          setSessionLimit(readStoredSrsLimit());
          setOpen(true);
          void loadSummary();
        }}
        title="Ôn luyện ngắt quãng 8 bậc (Spaced Repetition)"
        aria-label="Mở bảng ôn luyện ngắt quãng Spaced Repetition"
        className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/60 hover:text-primary"
      >
        <Brain className="h-4 w-4 text-primary" />
        <span className="hidden text-xs font-semibold lg:inline">Ôn SRS</span>
        {dueTotal > 0 && (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground">
            {dueTotal > 99 ? '99+' : dueTotal}
          </span>
        )}
      </button>

      {/* Popup Modal render qua Portal trực tiếp vào document.body để luôn căn giữa màn hình */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label="Ôn luyện ngắt quãng Spaced Repetition"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border bg-card text-card-foreground shadow-2xl">
            {/* Popup Header */}
            <div className="flex items-start justify-between gap-3 border-b bg-primary/[0.04] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">
                      Ôn luyện ngắt quãng (Spaced Repetition)
                    </h2>
                    <Badge variant="secondary" className="text-[11px]">
                      8 bậc · 2 phút → 2 tháng
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ưu tiên ôn từ đến hạn trước, xen kẽ học từ mới (≈ 80% ôn /
                    20% từ mới).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowSettings((v) => !v)}
                  title="Cài đặt số từ mỗi phiên (0 ~ 50)"
                  className={cn(
                    'rounded-lg border p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                    showSettings && 'border-primary bg-primary/10 text-primary',
                  )}
                >
                  <Settings2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Settings Panel (0 ~ 50 từ mỗi lần ôn) */}
            {showSettings && (
              <div className="border-b bg-muted/40 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                    Cài đặt số từ cần ôn luyện mỗi phiên (0 ~ 50 từ)
                  </div>
                  <Badge variant="outline" className="font-semibold">
                    {sessionLimit} từ / lần
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={1}
                    value={sessionLimit}
                    onChange={(e) => handleUpdateLimit(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-primary"
                    aria-label="Số từ ôn luyện mỗi phiên"
                  />
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={sessionLimit}
                    onChange={(e) => handleUpdateLimit(Number(e.target.value))}
                    className="h-8 w-20 text-center text-xs font-semibold"
                  />
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">
                    Chọn nhanh:
                  </span>
                  {QUICK_LIMIT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleUpdateLimit(preset)}
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
                        sessionLimit === preset
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                      )}
                    >
                      {preset} từ
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Popup Body: 2-column LinguaMate Progression Ladder */}
            <div className="space-y-4 p-5">
              {/* Quick KPI Strip */}
              {summary && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border bg-muted/25 px-3 py-2.5">
                    <p className="text-[11px] text-muted-foreground">
                      Sẵn sàng ôn ngay
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-primary">
                      {summary.dueTotal}{' '}
                      <span className="text-xs font-normal text-muted-foreground">
                        từ
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/25 px-3 py-2.5">
                    <p className="text-[11px] text-muted-foreground">
                      Đang trong 8 bậc
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-foreground">
                      {summary.learnedTotal}/{summary.totalWords}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/25 px-3 py-2.5">
                    <p className="text-[11px] text-muted-foreground">
                      Từ mới chưa học
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-emerald-700">
                      {summary.newWordsCount}{' '}
                      <span className="text-xs font-normal text-muted-foreground">
                        từ
                      </span>
                    </p>
                  </div>
                </div>
              )}

              {/* 8-Level Ladder split into Short-term (1-4) & Long-term (5-8) */}
              {loading && !summary ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Skeleton className="h-44 w-full" />
                  <Skeleton className="h-44 w-full" />
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    {
                      title: 'Giai đoạn ngắn hạn (Cấp 1–4)',
                      items: shortTermLevels,
                    },
                    {
                      title: 'Giai đoạn ghi nhớ dài hạn (Cấp 5–8)',
                      items: longTermLevels,
                    },
                  ].map((group) => (
                    <div key={group.title} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {group.title}
                      </p>
                      <div className="space-y-2">
                        {group.items.map((lvl) => {
                          const accent =
                            LEVEL_ACCENTS[lvl.level] ?? LEVEL_ACCENTS[1];
                          const isSelected = selectedLevel === lvl.level;
                          const pct = Math.round(
                            (lvl.count / maxBucketCount) * 100,
                          );
                          return (
                            <button
                              key={lvl.level}
                              type="button"
                              onClick={() =>
                                setSelectedLevel((prev) =>
                                  prev === lvl.level ? null : lvl.level,
                                )
                              }
                              className={cn(
                                'w-full rounded-xl border bg-card p-2.5 text-left transition-all',
                                isSelected
                                  ? 'border-primary bg-primary/[0.04] ring-1 ring-primary'
                                  : 'hover:border-primary/40 hover:bg-muted/30',
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={cn(
                                      'inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold',
                                      accent.pill,
                                    )}
                                  >
                                    {lvl.level}
                                  </span>
                                  <div>
                                    <p className="text-xs font-semibold text-foreground">
                                      {lvl.nameVi}
                                    </p>
                                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <Clock className="h-2.5 w-2.5" />
                                      Chu kỳ {lvl.intervalLabelVi}
                                    </p>
                                  </div>
                                </div>

                                <div className="text-right">
                                  <span className="text-sm font-bold text-foreground">
                                    {lvl.count}
                                  </span>
                                  {lvl.dueCount > 0 && (
                                    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                      {lvl.dueCount} đến hạn
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  className={cn(
                                    'h-full rounded-full transition-all',
                                    accent.bar,
                                  )}
                                  style={{
                                    width: `${lvl.count > 0 ? Math.max(8, pct) : 0}%`,
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                Mẹo: Bấm chọn 1 bậc bất kỳ để chỉ ôn riêng bậc đó, hoặc để trống
                để ôn trộn 80% từ đến hạn + 20% từ mới. Sau mỗi từ vựng sẽ có
                bài quiz nhanh hoặc nghe phát âm đoán từ.
              </p>
            </div>

            {/* Popup Footer CTA */}
            <div className="flex flex-col gap-3 border-t bg-muted/25 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                {sessionLimit === 0 ? (
                  <span className="font-medium text-amber-700">
                    Đang đặt 0 từ — hãy mở Cài đặt (⚙) để chọn 1 ~ 50 từ.
                  </span>
                ) : summary && summary.dueTotal > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Có {summary.dueTotal} từ sẵn sàng ôn · Phiên {sessionLimit}{' '}
                    từ
                  </span>
                ) : summary && summary.newWordsCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                    <Sparkles className="h-4 w-4" />
                    Bắt đầu học {Math.min(sessionLimit, summary.newWordsCount)}{' '}
                    từ mới vào Cấp 1
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {formatNextReviewRelative(
                      summary?.nextUpcomingReviewAt ?? null,
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedLevel && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedLevel(null)}
                  >
                    Bỏ lọc Cấp {selectedLevel}
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={sessionLimit <= 0}
                  onClick={handleStartReview}
                >
                  {selectedLevel
                    ? `Ôn Cấp ${selectedLevel} (${sessionLimit} từ)`
                    : `Ôn tập ngay (${sessionLimit} từ)`}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
