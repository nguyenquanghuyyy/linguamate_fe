'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bot,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Mic,
  PhoneOff,
  Play,
  Sparkles,
  Square,
  User,
  Volume2,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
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
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiFetch } from '@/lib/api';
import {
  CONVERSATION_TOPIC_LABELS,
  ENGLISH_LEVEL_LABELS,
  type ConversationScenarioItem,
  type DailyQuotaStatus,
  type EnglishLevel,
  type ExpressionSuggestion,
  type VoiceConversationSessionDetail,
  type VoiceConversationSessionSummary,
  type VoiceTurnResponse,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const MAX_TURN_SECONDS = 30;

function pickSupportedMimeType(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? '';
}

function formatDateTimeVi(iso: string): string {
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

export default function VoiceConversationPage() {
  const { user } = useAuth();

  // Scenarios & History
  const [scenarios, setScenarios] = useState<ConversationScenarioItem[]>([]);
  const [selectedScenarioCode, setSelectedScenarioCode] = useState<string>('');
  const [selectedLevel, setSelectedLevel] =
    useState<EnglishLevel>('ELEMENTARY');
  const [pastSessions, setPastSessions] = useState<
    VoiceConversationSessionSummary[]
  >([]);
  const [quota, setQuota] = useState<DailyQuotaStatus | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);

  // Active / Viewing Session
  const [activeSession, setActiveSession] =
    useState<VoiceConversationSessionDetail | null>(null);
  const [activeScenario, setActiveScenario] =
    useState<ConversationScenarioItem | null>(null);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);

  // Voice recording & Live turn states (CONV-03)
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [latestAiAudioUrl, setLatestAiAudioUrl] = useState<string | null>(null);
  const [suggestingMsgId, setSuggestingMsgId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const aiAudioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (user?.englishLevel) {
      setSelectedLevel(user.englishLevel);
    }
  }, [user?.englishLevel]);

  const loadInitData = useCallback(async () => {
    try {
      const [scenRes, sessRes] = await Promise.all([
        apiFetch<{ scenarios: ConversationScenarioItem[] }>(
          '/api/voice-conversation/scenarios',
        ),
        apiFetch<{
          items: VoiceConversationSessionSummary[];
          quota: DailyQuotaStatus;
        }>('/api/voice-conversation/sessions'),
      ]);
      setScenarios(scenRes.scenarios);
      setSelectedScenarioCode(
        (prev) => prev || scenRes.scenarios[0]?.code || '',
      );
      setPastSessions(sessRes.items);
      setQuota(sessRes.quota);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải danh sách tình huống hội thoại AI.',
      );
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    void loadInitData();
  }, [loadInitData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages, sendingTurn]);

  const cleanupRecorder = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRecording(false);
  }, []);

  /**
   * Hủy bản ghi đang thu MÀ KHÔNG gửi lên server (khi rời trang hoặc chuyển sang phiên khác).
   * Phải gỡ onstop trước khi dừng track, nếu không MediaRecorder sẽ tự kích hoạt onstop
   * và âm thầm gửi audio vào phiên cũ, làm tốn lượt AI của học viên.
   */
  const discardRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }
    chunksRef.current = [];
    cleanupRecorder();
  }, [cleanupRecorder]);

  useEffect(() => {
    return () => {
      discardRecording();
      aiAudioRef.current?.pause();
    };
  }, [discardRecording]);

  const playAiVoice = async (dataUrl: string) => {
    try {
      if (!aiAudioRef.current) {
        aiAudioRef.current = new Audio();
      }
      aiAudioRef.current.pause();
      aiAudioRef.current.src = dataUrl;
      aiAudioRef.current.currentTime = 0;
      await aiAudioRef.current.play();
    } catch {
      // Trình duyệt chặn autoplay thì học viên bấm nút "Phát lại giọng AI"
    }
  };

  // CONV-01 & CONV-02: Start Live Session
  const sessionViewReqSeqRef = useRef(0);

  const handleStartSession = async () => {
    if (!selectedScenarioCode || starting) return;
    const reqId = ++sessionViewReqSeqRef.current;
    setStarting(true);
    setError(null);
    setLatestAiAudioUrl(null);
    try {
      const res = await apiFetch<{
        session: VoiceConversationSessionDetail;
        scenario: ConversationScenarioItem;
        quota: DailyQuotaStatus;
      }>('/api/voice-conversation/sessions', {
        method: 'POST',
        body: JSON.stringify({
          scenarioCode: selectedScenarioCode,
          level: selectedLevel,
        }),
      });
      if (reqId !== sessionViewReqSeqRef.current) return;
      setActiveSession(res.session);
      setActiveScenario(res.scenario);
      setQuota(res.quota);
      void loadInitData();
    } catch (err) {
      if (reqId !== sessionViewReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể khởi tạo phiên hội thoại Gemini Live API.',
      );
    } finally {
      setStarting(false);
    }
  };

  // CONV-06: Open past or active session from history
  const handleOpenSession = async (sessionId: string) => {
    const reqId = ++sessionViewReqSeqRef.current;
    discardRecording();
    setError(null);
    setLatestAiAudioUrl(null);
    try {
      const res = await apiFetch<{
        session: VoiceConversationSessionDetail;
        scenario: ConversationScenarioItem | null;
      }>(`/api/voice-conversation/sessions/${sessionId}`);
      if (reqId !== sessionViewReqSeqRef.current) return;
      setActiveSession(res.session);
      setActiveScenario(res.scenario);
    } catch (err) {
      if (reqId !== sessionViewReqSeqRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể mở lại lịch sử phiên hội thoại.',
      );
    }
  };

  // CONV-03: Send recorded voice turn to Gemini Live API
  const uploadVoiceTurn = useCallback(
    async (blob: Blob) => {
      if (!activeSession) return;
      setSendingTurn(true);
      setError(null);
      try {
        const ext = blob.type.includes('mp4')
          ? 'mp4'
          : blob.type.includes('ogg')
            ? 'ogg'
            : 'webm';
        const formData = new FormData();
        formData.append('audio', blob, `voice-turn.${ext}`);

        const res = await apiFetch<VoiceTurnResponse>(
          `/api/voice-conversation/sessions/${activeSession.id}/voice-turn`,
          {
            method: 'POST',
            body: formData,
          },
        );

        setActiveSession((prev) =>
          prev
            ? {
                ...prev,
                turnCount: res.turnCount,
                messages: [
                  ...prev.messages,
                  res.userMessage,
                  res.assistantMessage,
                ],
              }
            : prev,
        );
        setQuota(res.quota);

        if (res.assistantAudioDataUrl) {
          setLatestAiAudioUrl(res.assistantAudioDataUrl);
          void playAiVoice(res.assistantAudioDataUrl);
        }
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Không thể truyền giọng nói tới Gemini Live API. Vui lòng thử lại.',
        );
      } finally {
        setSendingTurn(false);
      }
    },
    [activeSession],
  );

  const handleStartSpeaking = async () => {
    if (recording || sendingTurn || !activeSession) return;
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        cleanupRecorder();
        if (blob.size > 500) {
          void uploadVoiceTurn(blob);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordSeconds((sec) => {
          if (sec + 1 >= MAX_TURN_SECONDS) {
            if (
              mediaRecorderRef.current &&
              mediaRecorderRef.current.state === 'recording'
            ) {
              mediaRecorderRef.current.stop();
            }
            return MAX_TURN_SECONDS;
          }
          return sec + 1;
        });
      }, 1000);
    } catch {
      cleanupRecorder();
      setError(
        'Trình duyệt chưa được cấp quyền Microphone. Vui lòng cho phép quyền Micro trên thanh địa chỉ trình duyệt.',
      );
    }
  };

  const handleStopAndSendSpeaking = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  // CONV-04: Suggest more natural expression
  const handleSuggestExpression = async (messageId: string) => {
    if (!activeSession || suggestingMsgId) return;
    setSuggestingMsgId(messageId);
    setError(null);
    try {
      const res = await apiFetch<{
        messageId: string;
        suggestion: ExpressionSuggestion;
        quota: DailyQuotaStatus;
      }>(`/api/voice-conversation/sessions/${activeSession.id}/suggest`, {
        method: 'POST',
        body: JSON.stringify({ messageId }),
      });

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === messageId
                  ? { ...m, suggestionJson: res.suggestion }
                  : m,
              ),
            }
          : prev,
      );
      setQuota(res.quota);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lấy gợi ý diễn đạt lúc này.',
      );
    } finally {
      setSuggestingMsgId(null);
    }
  };

  // CONV-05: End & Save session
  const handleEndSession = async () => {
    if (!activeSession || ending) return;
    discardRecording();
    setEnding(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: VoiceConversationSessionDetail }>(
        `/api/voice-conversation/sessions/${activeSession.id}/end`,
        { method: 'POST' },
      );
      setActiveSession(res.session);
      void loadInitData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể kết thúc phiên hội thoại.',
      );
    } finally {
      setEnding(false);
    }
  };

  const quotaDepleted = quota !== null && quota.geminiRemaining <= 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                Hội thoại giọng nói AI (Gemini Live API)
              </h1>
              {quota && (
                <Badge variant={quotaDepleted ? 'destructive' : 'secondary'}>
                  Còn {quota.geminiRemaining}/{quota.geminiLimit} lượt AI hôm nay
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Đóng vai giao tiếp tiếng Anh Mỹ hai chiều bằng giọng nói với{' '}
              <strong>Google Gemini Live API</strong> — tách biệt hoàn toàn với
              chấm điểm phát âm, tập trung vào phản xạ nghe nói tự nhiên.
            </p>
          </div>

          {activeSession && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                discardRecording();
                setActiveSession(null);
                setLatestAiAudioUrl(null);
              }}
            >
              Chọn tình huống mới
            </Button>
          )}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Left/Center Area: Scenario Setup OR Active Conversation Studio */}
          <div className="space-y-4 lg:col-span-8">
            {!activeSession ? (
              /* CONV-01: SCENARIO & LEVEL PICKER */
              <Card>
                <CardHeader className="border-b pb-4">
                  <CardTitle className="text-lg">
                    1. Chọn chủ đề, tình huống đóng vai &amp; mức độ khó (CONV-01)
                  </CardTitle>
                  <CardDescription>
                    Giọng nói của bạn được truyền an toàn qua máy chủ tới Gemini
                    Live API để phản hồi bằng giọng nói tự nhiên, không lưu tệp
                    ghi âm lâu dài.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5 pt-5">
                  {loadingInit ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-32 w-full" />
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {scenarios.map((sc) => {
                          const selected = selectedScenarioCode === sc.code;
                          return (
                            <button
                              key={sc.code}
                              type="button"
                              onClick={() => {
                                setSelectedScenarioCode(sc.code);
                                setSelectedLevel(sc.recommendedLevel);
                              }}
                              className={cn(
                                'rounded-xl border p-4 text-left transition-all',
                                selected
                                  ? 'border-primary bg-primary/[0.05] ring-1 ring-primary'
                                  : 'bg-card hover:border-primary/40 hover:bg-muted/30',
                              )}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <Badge variant="outline" className="text-[10px]">
                                  {CONVERSATION_TOPIC_LABELS[sc.topic]}
                                </Badge>
                                <Badge
                                  variant="secondary"
                                  className="text-[10px]"
                                >
                                  {ENGLISH_LEVEL_LABELS[sc.recommendedLevel]}
                                </Badge>
                              </div>
                              <p className="mt-2 text-sm font-bold text-foreground">
                                {sc.titleVi}
                              </p>
                              <p className="mt-1 text-xs text-primary">
                                Vai AI: {sc.aiRoleVi}
                              </p>
                              <p className="mt-1.5 text-xs text-muted-foreground">
                                {sc.descriptionVi}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-foreground">
                            Mức độ khó hội thoại:
                          </label>
                          <select
                            value={selectedLevel}
                            onChange={(e) =>
                              setSelectedLevel(e.target.value as EnglishLevel)
                            }
                            className="flex h-9 rounded-md border border-input bg-card px-3 text-xs font-medium"
                          >
                            {(
                              Object.keys(
                                ENGLISH_LEVEL_LABELS,
                              ) as EnglishLevel[]
                            ).map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {ENGLISH_LEVEL_LABELS[lvl]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <Button
                          type="button"
                          size="lg"
                          disabled={
                            starting || !selectedScenarioCode || quotaDepleted
                          }
                          onClick={() => void handleStartSession()}
                        >
                          {starting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Đang kết nối Gemini Live...
                            </>
                          ) : (
                            <>
                              <Play className="h-4 w-4" />
                              Bắt đầu hội thoại giọng nói
                            </>
                          )}
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            ) : (
              /* CONV-02..05: LIVE CONVERSATION STUDIO & TRANSCRIPT */
              <Card>
                <CardHeader className="space-y-2 border-b pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          activeSession.status === 'ACTIVE'
                            ? 'success'
                            : 'secondary'
                        }
                      >
                        {activeSession.status === 'ACTIVE'
                          ? '● Đang kết nối Live'
                          : 'Đã kết thúc'}
                      </Badge>
                      <Badge variant="outline">
                        {CONVERSATION_TOPIC_LABELS[activeSession.topic]}
                      </Badge>
                      <Badge variant="secondary">
                        {ENGLISH_LEVEL_LABELS[activeSession.level]}
                      </Badge>
                    </div>

                    {activeSession.status === 'ACTIVE' && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={ending || recording || sendingTurn}
                        onClick={() => void handleEndSession()}
                      >
                        <PhoneOff className="h-4 w-4" />
                        {ending ? 'Đang lưu...' : 'Kết thúc & Lưu phiên'}
                      </Button>
                    )}
                  </div>

                  <div>
                    <CardTitle className="text-lg">
                      {activeSession.scenarioTitleVi}
                    </CardTitle>
                    <CardDescription>
                      Đối tác AI: <strong>{activeSession.aiRoleVi}</strong> · Đã
                      trao đổi <strong>{activeSession.turnCount}</strong> lượt
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-4">
                  {/* Suggested Starter Lines if 0 user turns yet */}
                  {activeSession.status === 'ACTIVE' &&
                    activeSession.turnCount === 0 &&
                    activeScenario && (
                      <div className="rounded-xl border border-primary/20 bg-primary/[0.03] p-3 text-xs">
                        <p className="font-semibold text-primary">
                          Gợi ý câu bạn có thể nói mở đầu bằng tiếng Anh:
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                          {activeScenario.suggestedStartersEn.map((st, idx) => (
                            <li key={idx}>&ldquo;{st}&rdquo;</li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {/* Transcript Stream */}
                  <div className="max-h-[440px] space-y-3 overflow-y-auto pr-1">
                    {activeSession.messages.map((m) => (
                      <div
                        key={m.id}
                        className={cn(
                          'flex gap-2.5',
                          m.role === 'USER' ? 'justify-end' : 'justify-start',
                        )}
                      >
                        {m.role === 'ASSISTANT' && (
                          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Bot className="h-4 w-4" />
                          </div>
                        )}

                        <div className="max-w-[85%] space-y-1.5">
                          <div
                            className={cn(
                              'rounded-2xl px-4 py-2.5 text-sm',
                              m.role === 'USER'
                                ? 'bg-primary text-primary-foreground'
                                : 'border bg-muted/40 text-foreground',
                            )}
                          >
                            <p>{m.transcript}</p>
                          </div>

                          {/* CONV-04: Natural Expression Suggestion Trigger & Card */}
                          {m.role === 'USER' && (
                            <div className="flex flex-col items-end gap-1.5">
                              {!m.suggestionJson && (
                                <button
                                  type="button"
                                  disabled={
                                    suggestingMsgId === m.id || quotaDepleted
                                  }
                                  onClick={() =>
                                    void handleSuggestExpression(m.id)
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  {suggestingMsgId === m.id
                                    ? 'Đang phân tích cách diễn đạt...'
                                    : 'Gợi ý cách nói tự nhiên hơn (CONV-04)'}
                                </button>
                              )}

                              {m.suggestionJson && (
                                <div className="w-full rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-left text-xs text-amber-950">
                                  <p className="font-semibold text-amber-900">
                                    ✨ Cách diễn đạt tự nhiên hơn (en-US):
                                  </p>
                                  <p className="mt-1 font-bold text-emerald-800">
                                    &ldquo;
                                    {m.suggestionJson.naturalExpressionEn}
                                    &rdquo;
                                  </p>
                                  <p className="mt-1 text-muted-foreground">
                                    {m.suggestionJson.explanationVi}
                                  </p>
                                  {m.suggestionJson.alternativesEn.length >
                                    0 && (
                                    <p className="mt-1 text-[11px] text-amber-900">
                                      <strong>Cách nói khác:</strong>{' '}
                                      {m.suggestionJson.alternativesEn.join(
                                        ' · ',
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {m.role === 'USER' && (
                          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                            <User className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                    ))}

                    {sendingTurn && (
                      <div className="flex items-center gap-2 text-xs text-primary">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Đang truyền giọng nói qua Gemini Live API và nhận phản
                        hồi âm thanh...
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </div>

                  {/* Session Summary if Ended */}
                  {activeSession.status === 'ENDED' && (
                    <Alert variant="success">
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4" />
                        Phiên hội thoại đã lưu vào lịch sử
                      </div>
                      {activeSession.summaryVi && (
                        <p className="mt-1 text-xs">
                          {activeSession.summaryVi}
                        </p>
                      )}
                    </Alert>
                  )}

                  {/* Voice Controls Bar (only when ACTIVE) */}
                  {activeSession.status === 'ACTIVE' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/35 p-4">
                      <div className="flex items-center gap-3">
                        {!recording ? (
                          <Button
                            type="button"
                            size="lg"
                            disabled={sendingTurn || quotaDepleted}
                            onClick={() => void handleStartSpeaking()}
                          >
                            <Mic className="h-4 w-4" />
                            Bấm để nói tiếng Anh
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="lg"
                            variant="destructive"
                            onClick={handleStopAndSendSpeaking}
                          >
                            <Square className="h-4 w-4" />
                            Dừng &amp; Gửi lời nói ({recordSeconds}s /{' '}
                            {MAX_TURN_SECONDS}s)
                          </Button>
                        )}
                      </div>

                      {latestAiAudioUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void playAiVoice(latestAiAudioUrl)}
                        >
                          <Volume2 className="h-4 w-4" />
                          Nghe lại giọng AI
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: CONV-06 Conversation History */}
          <Card className="lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-primary" />
                Lịch sử phiên hội thoại (CONV-06)
              </CardTitle>
              <CardDescription className="text-xs">
                Bấm vào phiên bất kỳ để xem lại transcript và gợi ý diễn đạt.
              </CardDescription>
            </CardHeader>
            <CardContent className="max-h-[560px] space-y-2.5 overflow-y-auto">
              {loadingInit ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : pastSessions.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  <AudioLines className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  Chưa có phiên hội thoại nào được lưu.
                </div>
              ) : (
                pastSessions.map((s) => {
                  const isSelected = activeSession?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void handleOpenSession(s.id)}
                      className={cn(
                        'w-full rounded-xl border p-3 text-left text-xs transition-all',
                        isSelected
                          ? 'border-primary bg-primary/[0.06] ring-1 ring-primary'
                          : 'bg-card hover:border-primary/40 hover:bg-muted/30',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Badge
                          variant={
                            s.status === 'ACTIVE' ? 'success' : 'secondary'
                          }
                          className="text-[10px]"
                        >
                          {s.status === 'ACTIVE' ? 'Đang mở' : 'Đã lưu'}
                        </Badge>
                        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {formatDateTimeVi(s.startedAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-foreground">
                        {s.scenarioTitleVi}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {s.turnCount} lượt nói ·{' '}
                        {ENGLISH_LEVEL_LABELS[s.level]}
                      </p>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
