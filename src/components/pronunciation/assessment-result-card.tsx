'use client';

import React from 'react';
import { Award, CheckCircle2, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  AZURE_ERROR_TYPE_LABELS,
  type PronunciationAttempt,
} from '@/lib/types';
import { cn } from '@/lib/utils';

function scoreColorClass(score: number): string {
  if (score >= 80) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (score >= 60) return 'text-amber-700 bg-amber-50 border-amber-200';
  return 'text-red-700 bg-red-50 border-red-200';
}

function barColorClass(score: number): string {
  if (score >= 80) return 'bg-emerald-600';
  if (score >= 60) return 'bg-amber-500';
  return 'bg-red-600';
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

export function AssessmentResultCard({
  attempt,
}: {
  attempt: PronunciationAttempt;
}) {
  const { scores, words, problemWords } = attempt;

  return (
    <Card className="border-primary/30 shadow-sm">
      <CardHeader className="space-y-2 border-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            Kết quả đánh giá Azure AI Speech
          </CardTitle>

          <div className="flex items-center gap-2">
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

        {/* Word-level breakdown */}
        {words.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">
              Chi tiết từng từ theo đánh giá của Azure:
            </h4>
            <div className="flex flex-wrap gap-2">
              {words.map((w, idx) => (
                <div
                  key={`${w.word}-${idx}`}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-sm',
                    scoreColorClass(w.accuracyScore),
                  )}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <span>{w.word}</span>
                    <span className="text-xs opacity-85">
                      ({w.accuracyScore})
                    </span>
                  </div>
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
                            'rounded px-1 py-0.5 font-mono text-[10px]',
                            p.isProblem
                              ? 'bg-red-200/70 text-red-900 font-semibold'
                              : 'bg-black/5 text-current',
                          )}
                        >
                          /{p.phoneme}/ {p.accuracyScore}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Problem words highlight */}
        {problemWords.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Từ / âm cần chú ý cải thiện ({problemWords.length} từ):
            </div>
            <p className="leading-relaxed">
              {problemWords
                .map(
                  (w) =>
                    `${w.word} (${w.accuracyScore}đ – ${AZURE_ERROR_TYPE_LABELS[w.errorType] ?? w.errorType})`,
                )
                .join(', ')}
            </p>
          </div>
        ) : (
          <Alert variant="success">
            Tuyệt vời! Tất cả các từ trong câu đều đạt độ chính xác tốt (≥ 80
            điểm).
          </Alert>
        )}

        {/* Independent AI Explanation slot (Phase 4) */}
        <div className="rounded-lg border bg-muted/40 p-3.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            Giải thích lỗi bằng tiếng Việt (Google Gemini)
          </div>
          {attempt.aiExplanation.contentVi ? (
            <p className="mt-1.5 whitespace-pre-line text-sm text-foreground">
              {attempt.aiExplanation.contentVi}
            </p>
          ) : (
            <p className="mt-1">
              Điểm số Azure của lần luyện này đã được lưu ngay vào cơ sở dữ
              liệu. Phần giải thích chi tiết bằng tiếng Việt từ Google Gemini sẽ
              được tích hợp ở Giai đoạn 4.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
