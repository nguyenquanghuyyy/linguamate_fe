'use client';

import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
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
import {
  AZURE_ERROR_TYPE_LABELS,
  type DailyQuotaStatus,
  type PronunciationAttempt,
} from '@/lib/types';
import { cn } from '@/lib/utils';

function scoreColorClass(score: number): string {
  if (score >= 90) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (score >= 75) return 'text-amber-700 bg-amber-50 border-amber-200';
  return 'text-red-700 bg-red-50 border-red-200';
}

function barColorClass(score: number): string {
  if (score >= 90) return 'bg-emerald-600';
  if (score >= 75) return 'bg-amber-500';
  return 'bg-red-600';
}

function getEffectiveWordScore(w: PronunciationAttempt['words'][number]): number {
  if (!w.phonemes || w.phonemes.length === 0) return w.accuracyScore;
  const minPhoneme = Math.min(...w.phonemes.map((p) => p.accuracyScore));
  return Math.min(w.accuracyScore, minPhoneme);
}

function wordBoxColorClass(w: PronunciationAttempt['words'][number]): string {
  const effective = getEffectiveWordScore(w);
  if (w.errorType !== 'None' || effective < 75) {
    return 'text-red-800 bg-red-50/90 border-red-300';
  }
  if (w.isProblem || effective < 90) {
    return 'text-amber-800 bg-amber-50/90 border-amber-300';
  }
  return 'text-emerald-700 bg-emerald-50 border-emerald-200';
}

function phonemeChipClass(score: number, isProblem: boolean): string {
  if (score < 75) {
    return 'bg-red-200/80 font-semibold text-red-950';
  }
  if (isProblem || score < 90) {
    return 'bg-amber-200/80 font-semibold text-amber-950';
  }
  return 'bg-emerald-200/50 text-emerald-900';
}

function ScoreMetricBox({ label, score }: { label: string; score: number }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="font-semibold text-foreground">{score}/100</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={cn('h-full transition-all', barColorClass(score))}
          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
        />
      </div>
    </div>
  );
}

function renderInlineBold(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{seg}</React.Fragment>;
  });
}

function FormattedVietnameseExplanation({ content }: { content: string }) {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return (
    <div className="space-y-2 text-sm leading-relaxed text-foreground">
      {lines.map((line, idx) => {
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <p>{renderInlineBold(line.slice(2))}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

interface AssessmentResultCardProps {
  attempt: PronunciationAttempt;
  quota?: DailyQuotaStatus | null;
  explaining?: boolean;
  explanationError?: string | null;
  onRetryExplain?: () => void;
}

export function AssessmentResultCard({
  attempt,
  quota,
  explaining = false,
  explanationError = null,
  onRetryExplain,
}: AssessmentResultCardProps) {
  const { scores, words, problemWords, aiExplanation } = attempt;
  const effectiveError = explanationError || aiExplanation.errorMessage;
  const geminiQuotaDepleted =
    quota !== null && quota !== undefined && quota.geminiRemaining <= 0;

  return (
    <Card className="border-primary/30 shadow-sm">
      <CardHeader className="space-y-2 border-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            Kết quả đánh giá Azure AI Speech
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Rất khắt khe (≥ 90đ/âm)</Badge>
            <Badge variant="success">
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
              Đã lưu kết quả
            </Badge>
            <Badge variant="outline">
              <Clock className="mr-1 h-3.5 w-3.5" />
              {(attempt.processingTimeMs / 1000).toFixed(2)}s
            </Badge>
          </div>
        </div>
        <CardDescription>
          Văn bản nhận diện được:{' '}
          <strong className="text-foreground">
            &ldquo;{attempt.recognizedText || '—'}&rdquo;
          </strong>
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {/* Overall Pronunciation Score + 3 sub-metrics */}
        <div className="grid gap-3 sm:grid-cols-4">
          <div
            className={cn(
              'flex flex-col items-center justify-center rounded-xl border p-4 text-center',
              scoreColorClass(scores.pronunciationScore),
            )}
          >
            <span className="text-xs font-medium uppercase tracking-wide">
              Tổng điểm Phát âm
            </span>
            <span className="mt-1 text-3xl font-extrabold">
              {scores.pronunciationScore}
            </span>
            <span className="text-[11px] opacity-80">Pronunciation Score</span>
          </div>

          <div className="grid gap-2.5 sm:col-span-3 sm:grid-cols-3">
            <ScoreMetricBox
              label="Độ chính xác (Accuracy)"
              score={scores.accuracyScore}
            />
            <ScoreMetricBox
              label="Độ trôi chảy (Fluency)"
              score={scores.fluencyScore}
            />
            <ScoreMetricBox
              label="Độ đầy đủ (Completeness)"
              score={scores.completenessScore}
            />
          </div>
        </div>

        {/* Word-level breakdown (Strict Phoneme-aware coloring) */}
        {words.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-sm font-semibold">
                Chi tiết từng từ &amp; âm vị IPA (Azure AI Speech):
              </h4>
              <span className="text-[11px] text-muted-foreground">
                Xanh: mọi âm ≥ 90 · Vàng: có âm 75–89 · Đỏ: có âm &lt; 75
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {words.map((w, idx) => {
                const minPhoneme =
                  w.phonemes.length > 0
                    ? Math.min(...w.phonemes.map((p) => p.accuracyScore))
                    : null;
                const hasHiddenWeakPhoneme =
                  minPhoneme !== null &&
                  w.accuracyScore >= 90 &&
                  minPhoneme < 90;

                return (
                  <div
                    key={`${w.word}-${idx}`}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-sm',
                      wordBoxColorClass(w),
                    )}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{w.word}</span>
                      <span className="text-xs opacity-85">
                        ({w.accuracyScore})
                      </span>
                    </div>
                    {hasHiddenWeakPhoneme && (
                      <p className="text-[10px] font-medium opacity-90">
                        Âm yếu nhất: {minPhoneme}đ
                      </p>
                    )}
                    {w.errorType !== 'None' && (
                      <p className="text-[11px]">
                        {AZURE_ERROR_TYPE_LABELS[w.errorType] ?? w.errorType}
                      </p>
                    )}
                    {w.phonemes.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {w.phonemes.map((p, pIdx) => (
                          <span
                            key={`${p.phoneme}-${pIdx}`}
                            className={cn(
                              'rounded px-1.5 py-0.5 font-mono text-[10px]',
                              phonemeChipClass(p.accuracyScore, p.isProblem),
                            )}
                          >
                            /{p.phoneme}/ {p.accuracyScore}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Problem words highlight */}
        {problemWords.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Từ / âm chưa đạt chuẩn khắt khe &lt; 90đ ({problemWords.length}{' '}
              từ):
            </div>
            <ul className="mt-1 space-y-1 leading-relaxed">
              {problemWords.map((w, idx) => {
                const weakPhones = w.phonemes
                  .filter((p) => p.isProblem || p.accuracyScore < 90)
                  .map((p) => `/${p.phoneme}/ (${p.accuracyScore}đ)`)
                  .join(', ');
                return (
                  <li key={`${w.word}-${idx}`}>
                    <strong>{w.word}</strong> (từ {w.accuracyScore}đ
                    {w.errorType !== 'None'
                      ? ` · ${AZURE_ERROR_TYPE_LABELS[w.errorType] ?? w.errorType}`
                      : ''}
                    )
                    {weakPhones ? ` — âm cần sửa: ${weakPhones}` : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <Alert variant="success">
            Xuất sắc! Tất cả các từ và từng âm vị IPA trong câu đều đạt chuẩn
            rất khắt khe (≥ 90 điểm).
          </Alert>
        )}

        {/* Phase 4: Independent Gemini Vietnamese Explanation Section */}
        <div className="space-y-3 rounded-xl border bg-muted/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              Giải thích lỗi bằng tiếng Việt (Google Gemini)
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {aiExplanation.status === 'COMPLETED' && (
                <Badge variant="success">Đã giải thích</Badge>
              )}
              {quota && (
                <Badge
                  variant={geminiQuotaDepleted ? 'destructive' : 'outline'}
                >
                  Lượt giải thích AI: {quota.geminiRemaining}/{quota.geminiLimit}
                </Badge>
              )}
            </div>
          </div>

          {explaining ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2 text-xs text-primary">
                <Loader2 className="h-4 w-4 animate-spin" />
                Google Gemini đang phân tích kết quả Azure và soạn hướng dẫn
                bằng tiếng Việt...
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : aiExplanation.status === 'COMPLETED' &&
            aiExplanation.contentVi ? (
            <div className="space-y-2">
              <FormattedVietnameseExplanation
                content={aiExplanation.contentVi}
              />
              <p className="border-t pt-2 text-[11px] text-muted-foreground">
                Nhận xét được Google Gemini diễn giải dựa hoàn toàn trên điểm số
                chính thức của Azure AI Speech.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <Alert variant="info">
                <p className="font-medium">
                  Phần giải thích AI tạm thời không khả dụng
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {effectiveError ||
                    'Hệ thống chưa nhận được giải thích từ Gemini. Điểm đánh giá phát âm Azure của bạn vẫn đã được lưu nguyên vẹn.'}
                </p>
              </Alert>

              {onRetryExplain && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onRetryExplain}
                  disabled={geminiQuotaDepleted}
                >
                  <RefreshCw className="h-4 w-4" />
                  Thử lại giải thích AI (không cần ghi âm lại)
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
