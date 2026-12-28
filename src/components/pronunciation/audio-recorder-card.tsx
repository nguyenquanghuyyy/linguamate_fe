'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import type {
  DailyQuotaStatus,
  PronunciationAttempt,
  SampleSentence,
} from '@/lib/types';

const MAX_RECORD_SECONDS = 30;

function pickSupportedMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/mp4', ext: 'mp4' },
  ];
  for (const item of candidates) {
    if (MediaRecorder.isTypeSupported(item.mimeType)) {
      return item;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

interface AudioRecorderCardProps {
  sentence: SampleSentence;
  quota: DailyQuotaStatus | null;
  onAssessed: (result: {
    attempt: PronunciationAttempt;
    quota: DailyQuotaStatus;
  }) => void;
}

export function AudioRecorderCard({
  sentence,
  quota,
  onAssessed,
}: AudioRecorderCardProps) {
  const [recordingState, setRecordingState] = useState<
    'idle' | 'recording' | 'ready' | 'submitting'
  >('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [fileExt, setFileExt] = useState('webm');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const previewUrlRef = useRef<string | null>(null);

  const stopMediaTracks = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const clearRecording = useCallback(() => {
    stopMediaTracks();
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      // Gỡ handler trước khi stop để không ghi đè state 'ready' khi đang chuyển câu
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setRecordedBlob(null);
    setElapsedSeconds(0);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setRecordingState('idle');
  }, [stopMediaTracks]);

  // Reset recorder cleanly whenever learner switches sentence
  useEffect(() => {
    clearRecording();
    setError(null);
  }, [sentence.id, clearRecording]);

  // Cleanup recorder, stream and ObjectURL on unmount
  useEffect(() => {
    return () => {
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }
      stopMediaTracks();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, [stopMediaTracks]);

  const handleStartRecording = async () => {
    setError(null);

    if (quota && quota.pronunciationRemaining <= 0) {
      setError(
        `Bạn đã dùng hết ${quota.pronunciationLimit} lượt chấm phát âm trong ngày hôm nay. Vui lòng quay lại vào ngày mai.`,
      );
      return;
    }

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Trình duyệt hiện tại không hỗ trợ ghi âm microphone. Vui lòng sử dụng Chrome, Edge, Firefox hoặc Safari bản mới.',
      );
      return;
    }

    clearRecording();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const { mimeType, ext } = pickSupportedMimeType();
      setFileExt(ext);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopMediaTracks();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 256) {
          setError(
            'Không thu được âm thanh từ microphone. Vui lòng kiểm tra thiết bị thu âm và thử lại.',
          );
          setRecordingState('idle');
          return;
        }
        const url = URL.createObjectURL(blob);
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        previewUrlRef.current = url;
        setRecordedBlob(blob);
        setPreviewUrl(url);
        setRecordingState('ready');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingState('recording');
      setElapsedSeconds(0);

      const startedAt = Date.now();
      timerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSeconds(secs);
        if (secs >= MAX_RECORD_SECONDS && recorder.state === 'recording') {
          recorder.stop();
        }
      }, 250);
    } catch (err) {
      stopMediaTracks();
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setError(
          'Bạn đã từ chối quyền truy cập microphone. Vui lòng bật quyền microphone trên thanh địa chỉ trình duyệt rồi thử lại.',
        );
      } else if (errName === 'NotFoundError') {
        setError(
          'Không tìm thấy thiết bị microphone trên máy của bạn. Vui lòng cắm tai nghe/micro và thử lại.',
        );
      } else {
        setError('Không thể khởi động microphone. Vui lòng thử lại.');
      }
      setRecordingState('idle');
    }
  };

  const handleStopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSubmitAssessment = async () => {
    if (!recordedBlob) return;

    setError(null);
    setRecordingState('submitting');

    try {
      const formData = new FormData();
      formData.append('sentenceId', sentence.id);
      formData.append('audio', recordedBlob, `recording.${fileExt}`);

      const res = await apiFetch<{
        attempt: PronunciationAttempt;
        quota: DailyQuotaStatus;
      }>('/api/pronunciation/assess', {
        method: 'POST',
        body: formData,
      });

      onAssessed(res);
      setRecordingState('ready');
    } catch (err) {
      setRecordingState('ready');
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(
          'Không thể gửi bản ghi âm tới máy chủ để đánh giá. Vui lòng kiểm tra kết nối và thử lại.',
        );
      }
    }
  };

  const quotaDepleted = quota !== null && quota.pronunciationRemaining <= 0;

  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Mic className="h-4 w-4 text-primary" />
          Ghi âm & Chấm điểm phát âm (Tối đa 30 giây)
        </div>

        {quota && (
          <Badge variant={quotaDepleted ? 'destructive' : 'secondary'}>
            Lượt chấm hôm nay: {quota.pronunciationRemaining}/
            {quota.pronunciationLimit} còn lại
          </Badge>
        )}
      </div>

      {/* Mandatory Privacy Disclosure (PHẦN VI.5) */}
      <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <p className="leading-relaxed">
          <strong>Thông báo quyền riêng tư:</strong> Bản ghi âm giọng đọc của
          bạn sẽ được gửi tới dịch vụ <strong>Azure AI Speech</strong> để đánh
          giá phát âm. Tệp âm thanh chỉ được xử lý tạm thời và{' '}
          <strong>tự động xóa ngay sau khi chấm điểm</strong>, không lưu trữ lâu
          dài trên máy chủ.
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {/* Controls by state */}
      {recordingState === 'idle' && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-6 text-center">
          <Button
            type="button"
            size="lg"
            onClick={() => void handleStartRecording()}
            disabled={quotaDepleted}
          >
            <Mic className="h-4 w-4" />
            Bắt đầu ghi âm câu {sentence.code}
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            Hãy ngồi ở nơi yên tĩnh và đọc to, rõ câu tiếng Anh ở trên.
          </p>
        </div>
      )}

      {recordingState === 'recording' && (
        <div className="flex flex-col items-center justify-center space-y-3 rounded-lg border border-red-200 bg-red-50/50 py-6 text-center">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
            <span className="h-3 w-3 animate-ping rounded-full bg-red-600" />
            Đang ghi âm... ({elapsedSeconds}s / {MAX_RECORD_SECONDS}s)
          </div>
          <Button
            type="button"
            variant="destructive"
            onClick={handleStopRecording}
          >
            <Square className="h-4 w-4" />
            Dừng ghi âm
          </Button>
        </div>
      )}

      {(recordingState === 'ready' || recordingState === 'submitting') && (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Nghe lại bản ghi trước khi gửi chấm điểm:
            </span>
            <span>Thời lượng ước tính: ~{Math.max(1, elapsedSeconds)}s</span>
          </div>

          {previewUrl && (
            <audio
              controls
              src={previewUrl}
              className="h-10 w-full"
              preload="metadata"
            />
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              onClick={() => void handleSubmitAssessment()}
              disabled={recordingState === 'submitting' || quotaDepleted}
            >
              {recordingState === 'submitting' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang chuẩn hóa & chấm điểm Azure...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Gửi chấm điểm phát âm
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={clearRecording}
              disabled={recordingState === 'submitting'}
            >
              <RotateCcw className="h-4 w-4" />
              Ghi âm lại
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
