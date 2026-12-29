'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Mic,
  Pencil,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, apiFetch } from '@/lib/api';
import {
  ENGLISH_LEVEL_LABELS,
  SENTENCE_TOPIC_LABELS,
  type EnglishLevel,
  type GrammarExerciseType,
  type SentenceTopic,
} from '@/lib/types';
import { cn } from '@/lib/utils';

type AdminTab = 'sentences' | 'vocabulary' | 'grammar';

interface AdminOverview {
  sentences: { total: number; active: number };
  vocabulary: {
    topicsTotal: number;
    topicsActive: number;
    wordsTotal: number;
    wordsActive: number;
  };
  grammar: {
    lessonsTotal: number;
    lessonsActive: number;
    exercisesTotal: number;
    exercisesActive: number;
  };
  users: { total: number; admins: number; learners: number };
}

interface AdminSentence {
  id: string;
  code: string;
  content: string;
  phoneticIpa: string;
  vietnameseMeaning: string;
  pronunciationTip: string;
  focusSounds: string;
  topic: SentenceTopic;
  level: EnglishLevel;
  audioUrl: string;
  sortOrder: number;
  isActive: boolean;
  _count: { pronunciationAttempts: number };
}

interface AdminVocabCatalog {
  categories: Array<{ id: string; code: string; nameVi: string }>;
  topics: Array<{
    id: string;
    categoryId: string;
    code: string;
    nameEn: string;
    nameVi: string;
    descriptionVi: string;
    level: EnglishLevel;
    sortOrder: number;
    isActive: boolean;
    category: { id: string; code: string; nameVi: string };
    _count: { words: number };
  }>;
  words: Array<{
    id: string;
    topicId: string;
    code: string;
    word: string;
    phoneticIpa: string;
    partOfSpeech: string;
    meaningVi: string;
    explanationVi: string;
    exampleEn: string;
    exampleVi: string;
    audioUrl: string;
    sortOrder: number;
    isActive: boolean;
    topic: { id: string; code: string; nameVi: string };
  }>;
}

interface AdminGrammarCatalog {
  groups: Array<{ id: string; code: string; nameVi: string }>;
  lessons: Array<{
    id: string;
    groupId: string;
    code: string;
    titleEn: string;
    titleVi: string;
    level: EnglishLevel;
    summaryVi: string;
    sortOrder: number;
    isActive: boolean;
    group: { id: string; code: string; nameVi: string };
    _count: { exercises: number; attempts: number };
  }>;
  exercises: Array<{
    id: string;
    lessonId: string;
    code: string;
    questionType: GrammarExerciseType;
    promptVi: string;
    sentenceEn: string;
    options: string[] | null;
    correctAnswer: string;
    explanationVi: string;
    relatedRuleVi: string;
    extraExampleEn: string;
    extraExampleVi: string;
    sortOrder: number;
    isActive: boolean;
    lesson: { id: string; code: string; titleVi: string };
  }>;
}

export default function AdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('sentences');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [sentences, setSentences] = useState<AdminSentence[]>([]);
  const [vocabCatalog, setVocabCatalog] = useState<AdminVocabCatalog | null>(
    null,
  );
  const [grammarCatalog, setGrammarCatalog] =
    useState<AdminGrammarCatalog | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // ---- Sentence Form State ----
  const [editingSentenceId, setEditingSentenceId] = useState<string | null>(
    null,
  );
  const [sentCode, setSentCode] = useState('');
  const [sentContent, setSentContent] = useState('');
  const [sentIpa, setSentIpa] = useState('');
  const [sentMeaning, setSentMeaning] = useState('');
  const [sentTip, setSentTip] = useState('');
  const [sentFocus, setSentFocus] = useState('');
  const [sentTopic, setSentTopic] = useState<SentenceTopic>('DAILY_LIFE');
  const [sentLevel, setSentLevel] = useState<EnglishLevel>('BEGINNER');
  const [sentAudioUrl, setSentAudioUrl] = useState('');

  // ---- Vocab Word Form State ----
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [wordTopicId, setWordTopicId] = useState('');
  const [wordCode, setWordCode] = useState('');
  const [wordText, setWordText] = useState('');
  const [wordIpa, setWordIpa] = useState('');
  const [wordPos, setWordPos] = useState('noun');
  const [wordMeaning, setWordMeaning] = useState('');
  const [wordExplanation, setWordExplanation] = useState('');
  const [wordExampleEn, setWordExampleEn] = useState('');
  const [wordExampleVi, setWordExampleVi] = useState('');

  // ---- Vocab Topic Form State ----
  const [topicCategoryId, setTopicCategoryId] = useState('');
  const [topicCode, setTopicCode] = useState('');
  const [topicNameEn, setTopicNameEn] = useState('');
  const [topicNameVi, setTopicNameVi] = useState('');
  const [topicDescVi, setTopicDescVi] = useState('');
  const [topicLevel, setTopicLevel] = useState<EnglishLevel>('BEGINNER');

  // ---- Grammar Lesson Form State ----
  const [lessonGroupId, setLessonGroupId] = useState('');
  const [lessonCode, setLessonCode] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonTitleVi, setLessonTitleVi] = useState('');
  const [lessonLevel, setLessonLevel] = useState<EnglishLevel>('BEGINNER');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonFormulaStr, setLessonFormulaStr] = useState('');
  const [lessonExampleEn, setLessonExampleEn] = useState('');
  const [lessonExampleVi, setLessonExampleVi] = useState('');

  // ---- Grammar Exercise Form State ----
  const [exLessonId, setExLessonId] = useState('');
  const [exCode, setExCode] = useState('');
  const [exType, setExType] = useState<GrammarExerciseType>('MULTIPLE_CHOICE');
  const [exPromptVi, setExPromptVi] = useState('');
  const [exSentenceEn, setExSentenceEn] = useState('');
  const [exOptionsCsv, setExOptionsCsv] = useState('');
  const [exCorrect, setExCorrect] = useState('');
  const [exExplanation, setExExplanation] = useState('');
  const [exRule, setExRule] = useState('');
  const [exExtraEn, setExExtraEn] = useState('');
  const [exExtraVi, setExExtraVi] = useState('');

  const loadAll = useCallback(async () => {
    if (user?.role !== 'ADMIN') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ov, sentRes, vocRes, gramRes] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ items: AdminSentence[] }>('/api/admin/sentences'),
        apiFetch<AdminVocabCatalog>('/api/admin/vocabulary/catalog'),
        apiFetch<AdminGrammarCatalog>('/api/admin/grammar/catalog'),
      ]);
      setOverview(ov);
      setSentences(sentRes.items);
      setVocabCatalog(vocRes);
      setGrammarCatalog(gramRes);

      setTopicCategoryId((p) => p || vocRes.categories[0]?.id || '');
      setWordTopicId((p) => p || vocRes.topics[0]?.id || '');
      setLessonGroupId((p) => p || gramRes.groups[0]?.id || '');
      setExLessonId((p) => p || gramRes.lessons[0]?.id || '');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải dữ liệu quản trị nội dung.',
      );
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Non-admin guard screen
  if (user && user.role !== 'ADMIN') {
    return (
      <AppShell>
        <Card className="mx-auto max-w-lg">
          <CardHeader className="text-center">
            <ShieldAlert className="mx-auto h-12 w-12 text-destructive" />
            <CardTitle className="mt-2 text-xl">
              Không có quyền truy cập (403)
            </CardTitle>
            <CardDescription>
              Khu vực Quản trị nội dung chỉ dành cho tài khoản có vai trò{' '}
              <strong>ADMIN</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Link href="/dashboard">
              <Button>Quay về Tổng quan</Button>
            </Link>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(successMessage);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Thao tác quản trị không thành công.',
      );
    } finally {
      setBusy(false);
    }
  };

  // ---- Handlers: Sentences ----
  const resetSentenceForm = () => {
    setEditingSentenceId(null);
    setSentCode('');
    setSentContent('');
    setSentIpa('');
    setSentMeaning('');
    setSentTip('');
    setSentFocus('');
    setSentAudioUrl('');
  };

  const handleSaveSentence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSentenceId) {
      await runAction(async () => {
        await apiFetch(`/api/admin/sentences/${editingSentenceId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            content: sentContent,
            phoneticIpa: sentIpa,
            vietnameseMeaning: sentMeaning,
            pronunciationTip: sentTip,
            focusSounds: sentFocus,
            topic: sentTopic,
            level: sentLevel,
            audioUrl: sentAudioUrl || undefined,
          }),
        });
        resetSentenceForm();
      }, 'Đã cập nhật câu mẫu luyện phát âm thành công.');
    } else {
      await runAction(async () => {
        await apiFetch('/api/admin/sentences', {
          method: 'POST',
          body: JSON.stringify({
            code: sentCode,
            content: sentContent,
            phoneticIpa: sentIpa,
            vietnameseMeaning: sentMeaning,
            pronunciationTip: sentTip,
            focusSounds: sentFocus,
            topic: sentTopic,
            level: sentLevel,
            audioUrl: sentAudioUrl || undefined,
          }),
        });
        resetSentenceForm();
      }, 'Đã thêm câu mẫu luyện phát âm mới.');
    }
  };

  // ---- Handlers: Vocabulary ----
  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await apiFetch('/api/admin/vocabulary/topics', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: topicCategoryId,
          code: topicCode,
          nameEn: topicNameEn,
          nameVi: topicNameVi,
          descriptionVi: topicDescVi,
          level: topicLevel,
        }),
      });
      setTopicCode('');
      setTopicNameEn('');
      setTopicNameVi('');
      setTopicDescVi('');
    }, 'Đã thêm chủ đề từ vựng mới.');
  };

  const resetWordForm = () => {
    setEditingWordId(null);
    setWordCode('');
    setWordText('');
    setWordIpa('');
    setWordPos('noun');
    setWordMeaning('');
    setWordExplanation('');
    setWordExampleEn('');
    setWordExampleVi('');
  };

  const handleSaveWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingWordId) {
      await runAction(async () => {
        await apiFetch(`/api/admin/vocabulary/words/${editingWordId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            topicId: wordTopicId,
            word: wordText,
            phoneticIpa: wordIpa,
            partOfSpeech: wordPos,
            meaningVi: wordMeaning,
            explanationVi: wordExplanation,
            exampleEn: wordExampleEn,
            exampleVi: wordExampleVi,
          }),
        });
        resetWordForm();
      }, 'Đã cập nhật từ vựng thành công.');
    } else {
      await runAction(async () => {
        await apiFetch('/api/admin/vocabulary/words', {
          method: 'POST',
          body: JSON.stringify({
            topicId: wordTopicId,
            code: wordCode,
            word: wordText,
            phoneticIpa: wordIpa,
            partOfSpeech: wordPos,
            meaningVi: wordMeaning,
            explanationVi: wordExplanation,
            exampleEn: wordExampleEn,
            exampleVi: wordExampleVi,
          }),
        });
        resetWordForm();
      }, 'Đã thêm từ vựng mới vào hệ thống.');
    }
  };

  // ---- Handlers: Grammar ----
  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await apiFetch('/api/admin/grammar/lessons', {
        method: 'POST',
        body: JSON.stringify({
          groupId: lessonGroupId,
          code: lessonCode,
          titleEn: lessonTitleEn,
          titleVi: lessonTitleVi,
          level: lessonLevel,
          summaryVi: lessonSummary,
          formulas: [
            {
              label: 'Cấu trúc trọng tâm',
              structure: lessonFormulaStr,
              exampleEn: lessonExampleEn,
              exampleVi: lessonExampleVi,
            },
          ],
          usages: [
            {
              title: 'Cách dùng chính',
              detailVi: lessonSummary,
              exampleEn: lessonExampleEn,
              exampleVi: lessonExampleVi,
            },
          ],
          commonMistakes: [],
        }),
      });
      setLessonCode('');
      setLessonTitleEn('');
      setLessonTitleVi('');
      setLessonSummary('');
      setLessonFormulaStr('');
      setLessonExampleEn('');
      setLessonExampleVi('');
    }, 'Đã thêm bài học ngữ pháp mới.');
  };

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const options =
      exType === 'MULTIPLE_CHOICE'
        ? exOptionsCsv
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    await runAction(async () => {
      await apiFetch('/api/admin/grammar/exercises', {
        method: 'POST',
        body: JSON.stringify({
          lessonId: exLessonId,
          code: exCode,
          questionType: exType,
          promptVi: exPromptVi,
          sentenceEn: exSentenceEn,
          options,
          correctAnswer: exCorrect,
          acceptedAnswers: [exCorrect],
          explanationVi: exExplanation,
          relatedRuleVi: exRule,
          extraExampleEn: exExtraEn,
          extraExampleVi: exExtraVi,
        }),
      });
      setExCode('');
      setExPromptVi('');
      setExSentenceEn('');
      setExOptionsCsv('');
      setExCorrect('');
      setExExplanation('');
      setExRule('');
      setExExtraEn('');
      setExExtraVi('');
    }, 'Đã thêm câu hỏi bài tập ngữ pháp mới.');
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold tracking-tight">
                Quản trị nội dung học (ADMIN-01)
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Thêm, chỉnh sửa, ẩn/hiện hoặc xóa bài đọc phát âm, chủ đề từ vựng,
              bài học và bài tập ngữ pháp.
            </p>
          </div>

          <div className="inline-flex rounded-lg border bg-card p-1 shadow-sm">
            {(
              [
                ['sentences', 'Bài đọc Phát âm', Mic],
                ['vocabulary', 'Chủ đề & Từ vựng', BookOpen],
                ['grammar', 'Bài học & Bài tập Ngữ pháp', FileText],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  activeTab === id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {/* Overview KPIs */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : (
          overview && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Câu mẫu phát âm</span>
                    <Mic className="h-4 w-4 text-primary" />
                  </div>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.sentences.active}/{overview.sentences.total}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Đang hiển thị / Tổng số
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Chủ đề &amp; Từ vựng</span>
                    <BookOpen className="h-4 w-4 text-primary" />
                  </div>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.vocabulary.wordsActive} từ
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {overview.vocabulary.topicsActive}/
                    {overview.vocabulary.topicsTotal} chủ đề đang mở
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Bài học &amp; Bài tập Ngữ pháp</span>
                    <FileText className="h-4 w-4 text-primary" />
                  </div>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.grammar.lessonsActive} bài ·{' '}
                    {overview.grammar.exercisesActive} câu
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Tổng {overview.grammar.lessonsTotal} bài /{' '}
                    {overview.grammar.exercisesTotal} câu
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Tài khoản hệ thống</span>
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.users.total}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {overview.users.admins} Admin · {overview.users.learners}{' '}
                    Học viên
                  </p>
                </CardContent>
              </Card>
            </div>
          )
        )}

        {/* TAB 1: SAMPLE SENTENCES */}
        {activeTab === 'sentences' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">
                  {editingSentenceId
                    ? 'Chỉnh sửa câu mẫu'
                    : 'Thêm câu mẫu phát âm mới'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveSentence} className="space-y-3">
                  {!editingSentenceId && (
                    <div className="space-y-1">
                      <Label>Mã câu (ví dụ: SENT-061)</Label>
                      <Input
                        required
                        value={sentCode}
                        onChange={(e) => setSentCode(e.target.value)}
                        placeholder="SENT-061"
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>Nội dung tiếng Anh (en-US)</Label>
                    <Input
                      required
                      value={sentContent}
                      onChange={(e) => setSentContent(e.target.value)}
                      placeholder="Could you review this report before noon?"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Phiên âm IPA</Label>
                    <Input
                      required
                      value={sentIpa}
                      onChange={(e) => setSentIpa(e.target.value)}
                      placeholder="/kʊd juː rɪˈvjuː ðɪs rɪˈpɔːrt bɪˈfɔːr nuːn/"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Nghĩa tiếng Việt</Label>
                    <Input
                      required
                      value={sentMeaning}
                      onChange={(e) => setSentMeaning(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>Chủ đề</Label>
                      <select
                        value={sentTopic}
                        onChange={(e) =>
                          setSentTopic(e.target.value as SentenceTopic)
                        }
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {Object.entries(SENTENCE_TOPIC_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Cấp độ</Label>
                      <select
                        value={sentLevel}
                        onChange={(e) =>
                          setSentLevel(e.target.value as EnglishLevel)
                        }
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {Object.entries(ENGLISH_LEVEL_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Âm trọng tâm</Label>
                    <Input
                      required
                      value={sentFocus}
                      onChange={(e) => setSentFocus(e.target.value)}
                      placeholder="/ð/, /r/, âm cuối /t/"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Mẹo phát âm cho người Việt</Label>
                    <Input
                      required
                      value={sentTip}
                      onChange={(e) => setSentTip(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Đường dẫn Audio mẫu (tùy chọn)</Label>
                    <Input
                      value={sentAudioUrl}
                      onChange={(e) => setSentAudioUrl(e.target.value)}
                      placeholder="/audio/sentences/SENT-061.wav"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button type="submit" disabled={busy} className="flex-1">
                      <Plus className="h-4 w-4" />
                      {editingSentenceId ? 'Lưu cập nhật' : 'Thêm câu mẫu'}
                    </Button>
                    {editingSentenceId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetSentenceForm}
                      >
                        Hủy
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">
                  Danh sách câu mẫu ({sentences.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-[620px] space-y-2 overflow-y-auto">
                {sentences.map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      'flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3 text-xs',
                      !s.isActive && 'bg-muted/50 opacity-70',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">{s.code}</span>
                        <Badge variant={s.isActive ? 'success' : 'outline'}>
                          {s.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">
                          {SENTENCE_TOPIC_LABELS[s.topic]}
                        </Badge>
                      </div>
                      <p className="mt-1 font-medium text-foreground">
                        {s.content}
                      </p>
                      <p className="text-muted-foreground">
                        {s.vietnameseMeaning}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingSentenceId(s.id);
                          setSentCode(s.code);
                          setSentContent(s.content);
                          setSentIpa(s.phoneticIpa);
                          setSentMeaning(s.vietnameseMeaning);
                          setSentTip(s.pronunciationTip);
                          setSentFocus(s.focusSounds);
                          setSentTopic(s.topic);
                          setSentLevel(s.level);
                          setSentAudioUrl(s.audioUrl);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await apiFetch(`/api/admin/sentences/${s.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !s.isActive }),
                            });
                          }, `Đã ${s.isActive ? 'ẩn' : 'hiện'} câu ${s.code}.`)
                        }
                      >
                        {s.isActive ? (
                          <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                        ) : (
                          <Eye className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await apiFetch(`/api/admin/sentences/${s.id}`, {
                              method: 'DELETE',
                            });
                          }, `Đã xử lý xóa câu ${s.code}.`)
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: VOCABULARY TOPICS & WORDS */}
        {activeTab === 'vocabulary' && vocabCatalog && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Thêm chủ đề từ vựng mới
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateTopic} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Nhóm chủ điểm lớn</Label>
                      <select
                        value={topicCategoryId}
                        onChange={(e) => setTopicCategoryId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {vocabCatalog.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameVi} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Mã chủ đề</Label>
                        <Input
                          required
                          value={topicCode}
                          onChange={(e) => setTopicCode(e.target.value)}
                          placeholder="TOP-HEALTH"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Cấp độ</Label>
                        <select
                          value={topicLevel}
                          onChange={(e) =>
                            setTopicLevel(e.target.value as EnglishLevel)
                          }
                          className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {Object.entries(ENGLISH_LEVEL_LABELS).map(
                            ([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Tên tiếng Anh</Label>
                        <Input
                          required
                          value={topicNameEn}
                          onChange={(e) => setTopicNameEn(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Tên tiếng Việt</Label>
                        <Input
                          required
                          value={topicNameVi}
                          onChange={(e) => setTopicNameVi(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Mô tả tiếng Việt</Label>
                      <Input
                        required
                        value={topicDescVi}
                        onChange={(e) => setTopicDescVi(e.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={busy} className="w-full">
                      <Plus className="h-4 w-4" />
                      Thêm chủ đề
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">
                    Danh sách chủ đề ({vocabCatalog.topics.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-[360px] space-y-2 overflow-y-auto">
                  {vocabCatalog.topics.map((t) => (
                    <div
                      key={t.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs',
                        !t.isActive && 'bg-muted/50 opacity-70',
                      )}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-primary">
                            {t.code}
                          </span>
                          <Badge variant={t.isActive ? 'success' : 'outline'}>
                            {t.isActive ? 'Hiện' : 'Ẩn'}
                          </Badge>
                          <Badge variant="secondary">
                            {t._count.words} từ
                          </Badge>
                        </div>
                        <p className="mt-1 font-medium">
                          {t.nameVi} ({t.nameEn}) — {t.category.nameVi}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/vocabulary/topics/${t.id}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    isActive: !t.isActive,
                                  }),
                                },
                              );
                            }, `Đã ${t.isActive ? 'ẩn' : 'hiện'} chủ đề ${t.code}.`)
                          }
                        >
                          {t.isActive ? (
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/vocabulary/topics/${t.id}`,
                                { method: 'DELETE' },
                              );
                            }, `Đã xử lý xóa chủ đề ${t.code}.`)
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Vocabulary Words CRUD */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    {editingWordId ? 'Chỉnh sửa từ vựng' : 'Thêm từ vựng mới'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveWord} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Chủ đề</Label>
                      <select
                        value={wordTopicId}
                        onChange={(e) => setWordTopicId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {vocabCatalog.topics.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nameVi} ({t.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {!editingWordId && (
                        <div className="space-y-1">
                          <Label>Mã từ</Label>
                          <Input
                            required
                            value={wordCode}
                            onChange={(e) => setWordCode(e.target.value)}
                            placeholder="WORD-065"
                          />
                        </div>
                      )}
                      <div className="space-y-1">
                        <Label>Từ tiếng Anh</Label>
                        <Input
                          required
                          value={wordText}
                          onChange={(e) => setWordText(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Phiên âm IPA</Label>
                        <Input
                          required
                          value={wordIpa}
                          onChange={(e) => setWordIpa(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Từ loại</Label>
                        <Input
                          required
                          value={wordPos}
                          onChange={(e) => setWordPos(e.target.value)}
                          placeholder="noun / verb / adj"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Nghĩa tiếng Việt</Label>
                      <Input
                        required
                        value={wordMeaning}
                        onChange={(e) => setWordMeaning(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Giải thích cách dùng</Label>
                      <Input
                        required
                        value={wordExplanation}
                        onChange={(e) => setWordExplanation(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Câu ví dụ tiếng Anh</Label>
                      <Input
                        required
                        value={wordExampleEn}
                        onChange={(e) => setWordExampleEn(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Dịch câu ví dụ</Label>
                      <Input
                        required
                        value={wordExampleVi}
                        onChange={(e) => setWordExampleVi(e.target.value)}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={busy} className="flex-1">
                        <Plus className="h-4 w-4" />
                        {editingWordId ? 'Lưu cập nhật' : 'Thêm từ vựng'}
                      </Button>
                      {editingWordId && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={resetWordForm}
                        >
                          Hủy
                        </Button>
                      )}
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">
                    Kho từ vựng ({vocabCatalog.words.length} từ)
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
                  {vocabCatalog.words.map((w) => (
                    <div
                      key={w.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs',
                        !w.isActive && 'bg-muted/50 opacity-70',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-primary">
                            {w.word}
                          </span>
                          <code className="text-[11px]">{w.phoneticIpa}</code>
                          <Badge variant={w.isActive ? 'success' : 'outline'}>
                            {w.isActive ? 'Hiện' : 'Ẩn'}
                          </Badge>
                          <Badge variant="secondary">{w.topic.nameVi}</Badge>
                        </div>
                        <p className="mt-0.5 text-muted-foreground">
                          {w.meaningVi}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingWordId(w.id);
                            setWordTopicId(w.topicId);
                            setWordCode(w.code);
                            setWordText(w.word);
                            setWordIpa(w.phoneticIpa);
                            setWordPos(w.partOfSpeech);
                            setWordMeaning(w.meaningVi);
                            setWordExplanation(w.explanationVi);
                            setWordExampleEn(w.exampleEn);
                            setWordExampleVi(w.exampleVi);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/vocabulary/words/${w.id}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    isActive: !w.isActive,
                                  }),
                                },
                              );
                            }, `Đã ${w.isActive ? 'ẩn' : 'hiện'} từ "${w.word}".`)
                          }
                        >
                          {w.isActive ? (
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/vocabulary/words/${w.id}`,
                                { method: 'DELETE' },
                              );
                            }, `Đã xóa từ "${w.word}".`)
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* TAB 3: GRAMMAR LESSONS & EXERCISES */}
        {activeTab === 'grammar' && grammarCatalog && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Thêm bài học ngữ pháp mới
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateLesson} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Nhóm ngữ pháp</Label>
                      <select
                        value={lessonGroupId}
                        onChange={(e) => setLessonGroupId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {grammarCatalog.groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.nameVi}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Mã bài học</Label>
                        <Input
                          required
                          value={lessonCode}
                          onChange={(e) => setLessonCode(e.target.value)}
                          placeholder="GRAM-L13"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Cấp độ</Label>
                        <select
                          value={lessonLevel}
                          onChange={(e) =>
                            setLessonLevel(e.target.value as EnglishLevel)
                          }
                          className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {Object.entries(ENGLISH_LEVEL_LABELS).map(
                            ([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Tên tiếng Anh</Label>
                        <Input
                          required
                          value={lessonTitleEn}
                          onChange={(e) => setLessonTitleEn(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Tên tiếng Việt</Label>
                        <Input
                          required
                          value={lessonTitleVi}
                          onChange={(e) => setLessonTitleVi(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Tóm tắt lý thuyết</Label>
                      <Input
                        required
                        value={lessonSummary}
                        onChange={(e) => setLessonSummary(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Công thức trọng tâm</Label>
                      <Input
                        required
                        value={lessonFormulaStr}
                        onChange={(e) => setLessonFormulaStr(e.target.value)}
                        placeholder="S + will + V-inf"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Ví dụ tiếng Anh</Label>
                      <Input
                        required
                        value={lessonExampleEn}
                        onChange={(e) => setLessonExampleEn(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Dịch ví dụ tiếng Việt</Label>
                      <Input
                        required
                        value={lessonExampleVi}
                        onChange={(e) => setLessonExampleVi(e.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={busy} className="w-full">
                      <Plus className="h-4 w-4" />
                      Thêm bài học ngữ pháp
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">
                    Danh sách bài học ngữ pháp ({grammarCatalog.lessons.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-[480px] space-y-2 overflow-y-auto">
                  {grammarCatalog.lessons.map((l) => (
                    <div
                      key={l.id}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs',
                        !l.isActive && 'bg-muted/50 opacity-70',
                      )}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-primary">
                            {l.code}
                          </span>
                          <Badge variant={l.isActive ? 'success' : 'outline'}>
                            {l.isActive ? 'Hiện' : 'Ẩn'}
                          </Badge>
                          <Badge variant="secondary">
                            {l._count.exercises} câu tập
                          </Badge>
                        </div>
                        <p className="mt-1 font-medium">
                          {l.titleVi} ({l.titleEn})
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/grammar/lessons/${l.id}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    isActive: !l.isActive,
                                  }),
                                },
                              );
                            }, `Đã ${l.isActive ? 'ẩn' : 'hiện'} bài học ${l.code}.`)
                          }
                        >
                          {l.isActive ? (
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/grammar/lessons/${l.id}`,
                                { method: 'DELETE' },
                              );
                            }, `Đã xử lý xóa bài học ${l.code}.`)
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Grammar Exercises CRUD */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">
                    Thêm câu hỏi bài tập ngữ pháp
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateExercise} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Thuộc bài học</Label>
                      <select
                        value={exLessonId}
                        onChange={(e) => setExLessonId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {grammarCatalog.lessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.code} – {l.titleVi}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Mã câu hỏi</Label>
                        <Input
                          required
                          value={exCode}
                          onChange={(e) => setExCode(e.target.value)}
                          placeholder="GRAM-EX-049"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Dạng câu hỏi</Label>
                        <select
                          value={exType}
                          onChange={(e) =>
                            setExType(e.target.value as GrammarExerciseType)
                          }
                          className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                        >
                          <option value="MULTIPLE_CHOICE">Trắc nghiệm</option>
                          <option value="FILL_BLANK">Điền từ</option>
                          <option value="ERROR_CORRECTION">Sửa lỗi sai</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Yêu cầu đề bài (tiếng Việt)</Label>
                      <Input
                        required
                        value={exPromptVi}
                        onChange={(e) => setExPromptVi(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Câu hỏi tiếng Anh</Label>
                      <Input
                        required
                        value={exSentenceEn}
                        onChange={(e) => setExSentenceEn(e.target.value)}
                      />
                    </div>
                    {exType === 'MULTIPLE_CHOICE' && (
                      <div className="space-y-1">
                        <Label>Các phương án (phân cách bằng dấu |)</Label>
                        <Input
                          required
                          value={exOptionsCsv}
                          onChange={(e) => setExOptionsCsv(e.target.value)}
                          placeholder="am | is | are | be"
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label>Đáp án chuẩn</Label>
                      <Input
                        required
                        value={exCorrect}
                        onChange={(e) => setExCorrect(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Giải thích đáp án (tiếng Việt)</Label>
                      <Input
                        required
                        value={exExplanation}
                        onChange={(e) => setExExplanation(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Quy tắc liên quan</Label>
                      <Input
                        required
                        value={exRule}
                        onChange={(e) => setExRule(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Ví dụ bổ sung (EN)</Label>
                        <Input
                          required
                          value={exExtraEn}
                          onChange={(e) => setExExtraEn(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Dịch ví dụ (VI)</Label>
                        <Input
                          required
                          value={exExtraVi}
                          onChange={(e) => setExExtraVi(e.target.value)}
                        />
                      </div>
                    </div>
                    <Button type="submit" disabled={busy} className="w-full">
                      <Plus className="h-4 w-4" />
                      Thêm câu hỏi bài tập
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="text-base">
                    Ngân hàng bài tập ngữ pháp (
                    {grammarCatalog.exercises.length} câu)
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
                  {grammarCatalog.exercises.map((ex) => (
                    <div
                      key={ex.id}
                      className={cn(
                        'flex items-start justify-between gap-2 rounded-xl border p-3 text-xs',
                        !ex.isActive && 'bg-muted/50 opacity-70',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-primary">
                            {ex.code}
                          </span>
                          <Badge variant={ex.isActive ? 'success' : 'outline'}>
                            {ex.isActive ? 'Hiện' : 'Ẩn'}
                          </Badge>
                          <Badge variant="secondary">
                            {ex.lesson.titleVi}
                          </Badge>
                        </div>
                        <p className="mt-1 font-medium text-foreground">
                          {ex.sentenceEn}
                        </p>
                        <p className="text-emerald-700">
                          Đáp án: <strong>{ex.correctAnswer}</strong>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/grammar/exercises/${ex.id}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    isActive: !ex.isActive,
                                  }),
                                },
                              );
                            }, `Đã ${ex.isActive ? 'ẩn' : 'hiện'} câu ${ex.code}.`)
                          }
                        >
                          {ex.isActive ? (
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(
                                `/api/admin/grammar/exercises/${ex.id}`,
                                { method: 'DELETE' },
                              );
                            }, `Đã xóa câu ${ex.code}.`)
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
