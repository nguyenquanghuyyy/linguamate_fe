'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  User,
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
  AI_TUTOR_CATEGORY_LABELS,
  type AiTutorAskResponse,
  type AiTutorCategory,
  type AiTutorMessageItem,
  type AiTutorThreadDetail,
  type AiTutorThreadSummary,
  type DailyQuotaStatus,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const QUICK_PROMPTS: Array<{ category: AiTutorCategory; text: string }> = [
  {
    category: 'VOCABULARY',
    text: 'Phân biệt cách dùng "schedule", "agenda" và "itinerary" trong tiếng Anh Mỹ?',
  },
  {
    category: 'GRAMMAR',
    text: 'Khi nào nên dùng Hiện tại hoàn thành thay vì Quá khứ đơn khi báo cáo công việc?',
  },
  {
    category: 'EXPRESSION',
    text: 'Có những cách nói lịch sự nào để xin dời lịch họp bằng tiếng Anh Mỹ tự nhiên?',
  },
];

function renderFormattedText(content: string) {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const isBullet = line.startsWith('- ') || line.startsWith('* ');
        const clean = isBullet ? line.slice(2) : line;
        const segments = clean.split(/(\*\*[^*]+\*\*)/g);
        const rendered = segments.map((seg, i) => {
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
              <strong key={i} className="font-semibold">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={i}>{seg}</React.Fragment>;
        });

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <p>{rendered}</p>
            </div>
          );
        }
        return <p key={idx}>{rendered}</p>;
      })}
    </div>
  );
}

export default function AiTutorPage() {
  const [threads, setThreads] = useState<AiTutorThreadSummary[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiTutorMessageItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const [category, setCategory] = useState<AiTutorCategory>('GENERAL');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const threadReqSeqRef = useRef(0);

  const loadThreads = useCallback(async () => {
    try {
      const res = await apiFetch<{
        items: AiTutorThreadSummary[];
        quota: DailyQuotaStatus;
      }>('/api/ai-tutor/threads');
      setThreads(res.items);
      setQuota(res.quota);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải lịch sử hỏi đáp Gia sư AI.',
      );
    } finally {
      setThreadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const openThread = async (threadId: string) => {
    const reqSeq = ++threadReqSeqRef.current;
    setActiveThreadId(threadId);
    setThreadLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ thread: AiTutorThreadDetail }>(
        `/api/ai-tutor/threads/${threadId}`,
      );
      if (reqSeq !== threadReqSeqRef.current) return;
      setMessages(res.thread.messages);
      setCategory(res.thread.category);
    } catch (err) {
      if (reqSeq !== threadReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải nội dung cuộc hỏi đáp.',
      );
    } finally {
      if (reqSeq === threadReqSeqRef.current) {
        setThreadLoading(false);
      }
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, asking]);

  const handleStartNewThread = () => {
    threadReqSeqRef.current += 1;
    setThreadLoading(false);
    setActiveThreadId(null);
    setMessages([]);
    setQuestion('');
    setError(null);
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await apiFetch(`/api/ai-tutor/threads/${threadId}`, {
        method: 'DELETE',
      });
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        handleStartNewThread();
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể xóa cuộc hỏi đáp.',
      );
    }
  };

  const handleAsk = async (
    customText?: string,
    customCat?: AiTutorCategory,
  ) => {
    const textToAsk = (customText ?? question).trim();
    if (!textToAsk || asking) return;

    const chosenCat = customCat ?? category;
    if (customCat) setCategory(customCat);

    setAsking(true);
    setError(null);
    if (!customText) setQuestion('');

    try {
      const res = await apiFetch<AiTutorAskResponse>('/api/ai-tutor/ask', {
        method: 'POST',
        body: JSON.stringify({
          question: textToAsk,
          threadId: activeThreadId ?? undefined,
          category: chosenCat,
        }),
      });

      setActiveThreadId(res.thread.id);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setQuota(res.quota);
      void loadThreads();
    } catch (err) {
      if (!customText) setQuestion(textToAsk);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gia sư AI tạm thời chưa thể phản hồi. Vui lòng thử lại.',
      );
    } finally {
      setAsking(false);
    }
  };

  const quotaDepleted =
    quota !== null && quota.geminiRemaining <= 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Hỏi đáp với Gia sư AI (AI-01)
              </h1>
              {quota && (
                <Badge variant={quotaDepleted ? 'destructive' : 'secondary'}>
                  Còn {quota.geminiRemaining}/{quota.geminiLimit} lượt AI hôm nay
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Đặt câu hỏi về từ vựng, cấu trúc ngữ pháp và cách diễn đạt tiếng
              Anh Mỹ tự nhiên — nhận giải thích tiếng Việt kèm ví dụ thực tế.
            </p>
          </div>

          <Button type="button" variant="outline" onClick={handleStartNewThread}>
            <MessageSquarePlus className="h-4 w-4" />
            Cuộc hỏi đáp mới
          </Button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left sidebar: Threads History */}
          <Card className="lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Các câu hỏi gần đây</CardTitle>
              <CardDescription className="text-xs">
                Lưu riêng theo tài khoản của bạn để xem lại bất cứ lúc nào.
              </CardDescription>
            </CardHeader>
            <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
              {threadsLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : threads.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có cuộc hỏi đáp nào. Hãy đặt câu hỏi đầu tiên ở khung bên
                  phải!
                </p>
              ) : (
                threads.map((t) => {
                  const active = activeThreadId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        'group flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors',
                        active
                          ? 'border-primary bg-primary/[0.06]'
                          : 'hover:bg-muted/40',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => void openThread(t.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="line-clamp-2 font-semibold text-foreground">
                          {t.title}
                        </p>
                        <span className="mt-1 inline-block text-[10px] text-muted-foreground">
                          {AI_TUTOR_CATEGORY_LABELS[t.category]} ·{' '}
                          {t.messageCount} tin nhắn
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Xóa cuộc hỏi đáp"
                        onClick={() => void handleDeleteThread(t.id)}
                        className="rounded p-1 text-muted-foreground opacity-70 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Right: Q&A Chat Workspace */}
          <Card className="flex flex-col lg:col-span-8">
            <CardHeader className="border-b pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">
                    Gia sư tiếng Anh Mỹ (Google Gemini)
                  </CardTitle>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(
                    Object.keys(AI_TUTOR_CATEGORY_LABELS) as AiTutorCategory[]
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        category === cat
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {AI_TUTOR_CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
              {/* Message Stream */}
              <div className="max-h-[460px] min-h-[320px] space-y-4 overflow-y-auto pr-1">
                {threadLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-3/4" />
                    <Skeleton className="h-28 w-full" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="space-y-4 py-8 text-center">
                    <Sparkles className="mx-auto h-10 w-10 text-primary" />
                    <div>
                      <p className="text-sm font-semibold">
                        Bạn muốn hỏi gì về tiếng Anh hôm nay?
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Chọn một câu hỏi gợi ý bên dưới hoặc tự nhập câu hỏi của
                        bạn.
                      </p>
                    </div>
                    <div className="mx-auto grid max-w-xl gap-2 text-left">
                      {QUICK_PROMPTS.map((qp, i) => (
                        <button
                          key={i}
                          type="button"
                          disabled={asking || quotaDepleted}
                          onClick={() => void handleAsk(qp.text, qp.category)}
                          className="rounded-xl border bg-muted/25 p-3 text-xs transition-colors hover:border-primary/50 hover:bg-primary/[0.04]"
                        >
                          <Badge variant="outline" className="mb-1 text-[10px]">
                            {AI_TUTOR_CATEGORY_LABELS[qp.category]}
                          </Badge>
                          <p className="font-medium text-foreground">
                            {qp.text}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        'flex gap-3',
                        m.role === 'USER' ? 'justify-end' : 'justify-start',
                      )}
                    >
                      {m.role === 'ASSISTANT' && (
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={cn(
                          'max-w-[85%] rounded-2xl px-4 py-3',
                          m.role === 'USER'
                            ? 'bg-primary text-primary-foreground'
                            : 'border bg-muted/35 text-foreground',
                        )}
                      >
                        {m.role === 'USER' ? (
                          <p className="text-sm">{m.content}</p>
                        ) : (
                          renderFormattedText(m.content)
                        )}
                      </div>
                      {m.role === 'USER' && (
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  ))
                )}

                {asking && (
                  <div className="flex items-center gap-2 text-xs text-primary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gia sư AI đang soạn câu trả lời và ví dụ cho bạn...
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAsk();
                }}
                className="flex gap-2 border-t pt-3"
              >
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={asking || quotaDepleted}
                  placeholder="Nhập câu hỏi về từ vựng, ngữ pháp hoặc cách diễn đạt..."
                  className="flex-1"
                />
                <Button
                  type="submit"
                  disabled={asking || !question.trim() || quotaDepleted}
                >
                  <Send className="h-4 w-4" />
                  Gửi
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
