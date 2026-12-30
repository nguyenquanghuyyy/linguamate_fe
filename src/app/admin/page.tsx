'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  FolderTree,
  Mic,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import { AdminModal } from '@/components/admin/admin-modal';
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

type AdminTab =
  | 'sentences'
  | 'vocab_topics'
  | 'vocab_words'
  | 'grammar_lessons'
  | 'grammar_exercises';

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

interface AdminVocabTopic {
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
}

interface AdminVocabWord {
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
}

interface AdminVocabCatalog {
  categories: Array<{ id: string; code: string; nameVi: string }>;
  topics: AdminVocabTopic[];
  words: AdminVocabWord[];
}

interface FormulaItem {
  label: string;
  structure: string;
  exampleEn: string;
  exampleVi: string;
}

interface UsageItem {
  title: string;
  detailVi: string;
  exampleEn: string;
  exampleVi: string;
}

interface MistakeItem {
  wrongEn: string;
  rightEn: string;
  noteVi: string;
}

interface AdminGrammarLesson {
  id: string;
  groupId: string;
  code: string;
  titleEn: string;
  titleVi: string;
  level: EnglishLevel;
  summaryVi: string;
  formulas: FormulaItem[];
  usages: UsageItem[];
  commonMistakes: MistakeItem[];
  sortOrder: number;
  isActive: boolean;
  group: { id: string; code: string; nameVi: string };
  _count: { exercises: number; attempts: number };
}

interface AdminGrammarExercise {
  id: string;
  lessonId: string;
  code: string;
  questionType: GrammarExerciseType;
  promptVi: string;
  sentenceEn: string;
  options: string[] | null;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanationVi: string;
  relatedRuleVi: string;
  extraExampleEn: string;
  extraExampleVi: string;
  sortOrder: number;
  isActive: boolean;
  lesson: { id: string; code: string; titleVi: string };
}

interface AdminGrammarCatalog {
  groups: Array<{ id: string; code: string; nameVi: string }>;
  lessons: AdminGrammarLesson[];
  exercises: AdminGrammarExercise[];
}

const QUESTION_TYPE_LABELS: Record<GrammarExerciseType, string> = {
  MULTIPLE_CHOICE: 'Trắc nghiệm',
  FILL_BLANK: 'Điền từ',
  ERROR_CORRECTION: 'Sửa lỗi sai',
};

export default function AdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('sentences');
  const [search, setSearch] = useState('');
  const [filterSubId, setFilterSubId] = useState('ALL');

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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playPreviewAudio = (url: string) => {
    try {
      if (!audioRef.current) audioRef.current = new Audio();
      audioRef.current.pause();
      audioRef.current.src = url;
      audioRef.current.currentTime = 0;
      void audioRef.current.play();
    } catch {
      // ignore audio errors in preview
    }
  };

  // ---- VIEW MODALS ----
  const [viewingSentence, setViewingSentence] = useState<AdminSentence | null>(
    null,
  );
  const [viewingTopic, setViewingTopic] = useState<AdminVocabTopic | null>(
    null,
  );
  const [viewingWord, setViewingWord] = useState<AdminVocabWord | null>(null);
  const [viewingLesson, setViewingLesson] = useState<AdminGrammarLesson | null>(
    null,
  );
  const [viewingExercise, setViewingExercise] =
    useState<AdminGrammarExercise | null>(null);

  // ---- FORM MODAL 1: SENTENCE ----
  const [sentenceModalOpen, setSentenceModalOpen] = useState(false);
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
  const [sentSortOrder, setSentSortOrder] = useState(100);

  // ---- FORM MODAL 2: VOCAB TOPIC ----
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicCategoryId, setTopicCategoryId] = useState('');
  const [topicCode, setTopicCode] = useState('');
  const [topicNameEn, setTopicNameEn] = useState('');
  const [topicNameVi, setTopicNameVi] = useState('');
  const [topicDescVi, setTopicDescVi] = useState('');
  const [topicLevel, setTopicLevel] = useState<EnglishLevel>('BEGINNER');
  const [topicSortOrder, setTopicSortOrder] = useState(10);

  // ---- FORM MODAL 3: VOCAB WORD ----
  const [wordModalOpen, setWordModalOpen] = useState(false);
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
  const [wordAudioUrl, setWordAudioUrl] = useState('');

  // ---- FORM MODAL 4: GRAMMAR LESSON ----
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonGroupId, setLessonGroupId] = useState('');
  const [lessonCode, setLessonCode] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonTitleVi, setLessonTitleVi] = useState('');
  const [lessonLevel, setLessonLevel] = useState<EnglishLevel>('BEGINNER');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonFormulas, setLessonFormulas] = useState<FormulaItem[]>([
    { label: 'Cấu trúc chính', structure: '', exampleEn: '', exampleVi: '' },
  ]);
  const [lessonUsages, setLessonUsages] = useState<UsageItem[]>([
    { title: 'Cách dùng chính', detailVi: '', exampleEn: '', exampleVi: '' },
  ]);
  const [lessonMistakes, setLessonMistakes] = useState<MistakeItem[]>([]);

  // ---- FORM MODAL 5: GRAMMAR EXERCISE ----
  const [exerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(
    null,
  );
  const [exLessonId, setExLessonId] = useState('');
  const [exCode, setExCode] = useState('');
  const [exType, setExType] = useState<GrammarExerciseType>('MULTIPLE_CHOICE');
  const [exPromptVi, setExPromptVi] = useState('');
  const [exSentenceEn, setExSentenceEn] = useState('');
  const [exOptionsPipe, setExOptionsPipe] = useState('');
  const [exCorrect, setExCorrect] = useState('');
  const [exAcceptedPipe, setExAcceptedPipe] = useState('');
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

  const runAction = async (
    fn: () => Promise<string | void>,
    defaultSuccess: string,
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const customMsg = await fn();
      setNotice(customMsg || defaultSuccess);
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

  // ---- OPEN CREATE / EDIT MODALS ----
  const suggestNextCode = (
    items: Array<{ code: string }> | undefined,
    prefix: string,
    padLength: number,
  ): string => {
    let maxNum = 0;
    for (const item of items ?? []) {
      if (item.code.startsWith(prefix)) {
        const parsed = Number.parseInt(item.code.slice(prefix.length), 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
    return `${prefix}${String(maxNum + 1).padStart(padLength, '0')}`;
  };

  const suggestNextSortOrder = (
    items: Array<{ sortOrder: number }> | undefined,
  ): number => {
    let maxSort = 0;
    for (const item of items ?? []) {
      if (Number.isFinite(item.sortOrder) && item.sortOrder > maxSort) {
        maxSort = item.sortOrder;
      }
    }
    return maxSort + 1;
  };

  const openCreateSentence = () => {
    setEditingSentenceId(null);
    setSentCode(suggestNextCode(sentences, 'SENT-', 3));
    setSentContent('');
    setSentIpa('');
    setSentMeaning('');
    setSentTip('');
    setSentFocus('');
    setSentTopic('DAILY_LIFE');
    setSentLevel('BEGINNER');
    setSentAudioUrl('');
    setSentSortOrder(suggestNextSortOrder(sentences));
    setSentenceModalOpen(true);
  };

  const openEditSentence = (s: AdminSentence) => {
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
    setSentSortOrder(s.sortOrder);
    setSentenceModalOpen(true);
  };

  const openCreateTopic = () => {
    setEditingTopicId(null);
    setTopicCategoryId(vocabCatalog?.categories[0]?.id ?? '');
    setTopicCode('');
    setTopicNameEn('');
    setTopicNameVi('');
    setTopicDescVi('');
    setTopicLevel('BEGINNER');
    setTopicSortOrder(suggestNextSortOrder(vocabCatalog?.topics));
    setTopicModalOpen(true);
  };

  const openEditTopic = (t: AdminVocabTopic) => {
    setEditingTopicId(t.id);
    setTopicCategoryId(t.categoryId);
    setTopicCode(t.code);
    setTopicNameEn(t.nameEn);
    setTopicNameVi(t.nameVi);
    setTopicDescVi(t.descriptionVi);
    setTopicLevel(t.level);
    setTopicSortOrder(t.sortOrder);
    setTopicModalOpen(true);
  };

  const openCreateWord = () => {
    setEditingWordId(null);
    setWordTopicId(vocabCatalog?.topics[0]?.id ?? '');
    setWordCode(suggestNextCode(vocabCatalog?.words, 'WORD-', 3));
    setWordText('');
    setWordIpa('');
    setWordPos('noun');
    setWordMeaning('');
    setWordExplanation('');
    setWordExampleEn('');
    setWordExampleVi('');
    setWordAudioUrl('');
    setWordModalOpen(true);
  };

  const openEditWord = (w: AdminVocabWord) => {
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
    setWordAudioUrl(w.audioUrl);
    setWordModalOpen(true);
  };

  const openCreateLesson = () => {
    setEditingLessonId(null);
    setLessonGroupId(grammarCatalog?.groups[0]?.id ?? '');
    setLessonCode(suggestNextCode(grammarCatalog?.lessons, 'GRAM-L', 2));
    setLessonTitleEn('');
    setLessonTitleVi('');
    setLessonLevel('BEGINNER');
    setLessonSummary('');
    setLessonFormulas([
      { label: 'Khẳng định (+)', structure: '', exampleEn: '', exampleVi: '' },
    ]);
    setLessonUsages([
      { title: 'Cách dùng chính', detailVi: '', exampleEn: '', exampleVi: '' },
    ]);
    setLessonMistakes([]);
    setLessonModalOpen(true);
  };

  const openEditLesson = (l: AdminGrammarLesson) => {
    setEditingLessonId(l.id);
    setLessonGroupId(l.groupId);
    setLessonCode(l.code);
    setLessonTitleEn(l.titleEn);
    setLessonTitleVi(l.titleVi);
    setLessonLevel(l.level);
    setLessonSummary(l.summaryVi);
    setLessonFormulas(
      Array.isArray(l.formulas) && l.formulas.length > 0
        ? l.formulas
        : [{ label: 'Cấu trúc', structure: '', exampleEn: '', exampleVi: '' }],
    );
    setLessonUsages(
      Array.isArray(l.usages) && l.usages.length > 0
        ? l.usages
        : [{ title: 'Cách dùng', detailVi: '', exampleEn: '', exampleVi: '' }],
    );
    setLessonMistakes(Array.isArray(l.commonMistakes) ? l.commonMistakes : []);
    setLessonModalOpen(true);
  };

  const openCreateExercise = () => {
    setEditingExerciseId(null);
    setExLessonId(grammarCatalog?.lessons[0]?.id ?? '');
    setExCode(suggestNextCode(grammarCatalog?.exercises, 'GRAM-EX-', 3));
    setExType('MULTIPLE_CHOICE');
    setExPromptVi('');
    setExSentenceEn('');
    setExOptionsPipe('');
    setExCorrect('');
    setExAcceptedPipe('');
    setExExplanation('');
    setExRule('');
    setExExtraEn('');
    setExExtraVi('');
    setExerciseModalOpen(true);
  };

  const openEditExercise = (ex: AdminGrammarExercise) => {
    setEditingExerciseId(ex.id);
    setExLessonId(ex.lessonId);
    setExCode(ex.code);
    setExType(ex.questionType);
    setExPromptVi(ex.promptVi);
    setExSentenceEn(ex.sentenceEn);
    setExOptionsPipe(Array.isArray(ex.options) ? ex.options.join(' | ') : '');
    setExCorrect(ex.correctAnswer);
    setExAcceptedPipe(
      Array.isArray(ex.acceptedAnswers)
        ? ex.acceptedAnswers.join(' | ')
        : ex.correctAnswer,
    );
    setExExplanation(ex.explanationVi);
    setExRule(ex.relatedRuleVi);
    setExExtraEn(ex.extraExampleEn);
    setExExtraVi(ex.extraExampleVi);
    setExerciseModalOpen(true);
  };

  // ---- SUBMIT HANDLERS ----
  const handleSaveSentence = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      if (editingSentenceId) {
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
            sortOrder: sentSortOrder,
          }),
        });
      } else {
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
            sortOrder: sentSortOrder,
          }),
        });
      }
      setSentenceModalOpen(false);
    }, editingSentenceId ? 'Đã cập nhật câu mẫu phát âm.' : 'Đã thêm câu mẫu phát âm mới.');
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      if (editingTopicId) {
        await apiFetch(`/api/admin/vocabulary/topics/${editingTopicId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            categoryId: topicCategoryId,
            nameEn: topicNameEn,
            nameVi: topicNameVi,
            descriptionVi: topicDescVi,
            level: topicLevel,
            sortOrder: topicSortOrder,
          }),
        });
      } else {
        await apiFetch('/api/admin/vocabulary/topics', {
          method: 'POST',
          body: JSON.stringify({
            categoryId: topicCategoryId,
            code: topicCode,
            nameEn: topicNameEn,
            nameVi: topicNameVi,
            descriptionVi: topicDescVi,
            level: topicLevel,
            sortOrder: topicSortOrder,
          }),
        });
      }
      setTopicModalOpen(false);
    }, editingTopicId ? 'Đã cập nhật chủ đề từ vựng.' : 'Đã thêm chủ đề từ vựng mới.');
  };

  const handleSaveWord = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      if (editingWordId) {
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
            audioUrl: wordAudioUrl || undefined,
          }),
        });
      } else {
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
            audioUrl: wordAudioUrl || undefined,
          }),
        });
      }
      setWordModalOpen(false);
    }, editingWordId ? 'Đã cập nhật từ vựng.' : 'Đã thêm từ vựng mới.');
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMistakes = lessonMistakes.filter(
      (m) => m.wrongEn.trim() && m.rightEn.trim(),
    );
    await runAction(async () => {
      if (editingLessonId) {
        await apiFetch(`/api/admin/grammar/lessons/${editingLessonId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            groupId: lessonGroupId,
            titleEn: lessonTitleEn,
            titleVi: lessonTitleVi,
            level: lessonLevel,
            summaryVi: lessonSummary,
            formulas: lessonFormulas,
            usages: lessonUsages,
            commonMistakes: cleanedMistakes,
          }),
        });
      } else {
        await apiFetch('/api/admin/grammar/lessons', {
          method: 'POST',
          body: JSON.stringify({
            groupId: lessonGroupId,
            code: lessonCode,
            titleEn: lessonTitleEn,
            titleVi: lessonTitleVi,
            level: lessonLevel,
            summaryVi: lessonSummary,
            formulas: lessonFormulas,
            usages: lessonUsages,
            commonMistakes: cleanedMistakes,
          }),
        });
      }
      setLessonModalOpen(false);
    }, editingLessonId ? 'Đã cập nhật bài học ngữ pháp.' : 'Đã thêm bài học ngữ pháp mới.');
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const options =
      exType === 'MULTIPLE_CHOICE'
        ? exOptionsPipe
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    const acceptedAnswers = exAcceptedPipe
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const finalAccepted =
      acceptedAnswers.length > 0 ? acceptedAnswers : [exCorrect.trim()];

    await runAction(async () => {
      if (editingExerciseId) {
        await apiFetch(`/api/admin/grammar/exercises/${editingExerciseId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            lessonId: exLessonId,
            questionType: exType,
            promptVi: exPromptVi,
            sentenceEn: exSentenceEn,
            options,
            correctAnswer: exCorrect,
            acceptedAnswers: finalAccepted,
            explanationVi: exExplanation,
            relatedRuleVi: exRule,
            extraExampleEn: exExtraEn,
            extraExampleVi: exExtraVi,
          }),
        });
      } else {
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
            acceptedAnswers: finalAccepted,
            explanationVi: exExplanation,
            relatedRuleVi: exRule,
            extraExampleEn: exExtraEn,
            extraExampleVi: exExtraVi,
          }),
        });
      }
      setExerciseModalOpen(false);
    }, editingExerciseId ? 'Đã cập nhật bài tập ngữ pháp.' : 'Đã thêm bài tập ngữ pháp mới.');
  };

  // ---- FILTERED LISTS ----
  const q = search.trim().toLowerCase();

  const filteredSentences = useMemo(
    () =>
      sentences.filter((s) => {
        if (filterSubId !== 'ALL' && s.topic !== filterSubId) return false;
        if (!q) return true;
        return (
          s.code.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q) ||
          s.vietnameseMeaning.toLowerCase().includes(q)
        );
      }),
    [sentences, filterSubId, q],
  );

  const filteredTopics = useMemo(
    () =>
      (vocabCatalog?.topics ?? []).filter((t) => {
        if (filterSubId !== 'ALL' && t.categoryId !== filterSubId) return false;
        if (!q) return true;
        return (
          t.code.toLowerCase().includes(q) ||
          t.nameVi.toLowerCase().includes(q) ||
          t.nameEn.toLowerCase().includes(q)
        );
      }),
    [vocabCatalog?.topics, filterSubId, q],
  );

  const filteredWords = useMemo(
    () =>
      (vocabCatalog?.words ?? []).filter((w) => {
        if (filterSubId !== 'ALL' && w.topicId !== filterSubId) return false;
        if (!q) return true;
        return (
          w.code.toLowerCase().includes(q) ||
          w.word.toLowerCase().includes(q) ||
          w.meaningVi.toLowerCase().includes(q)
        );
      }),
    [vocabCatalog?.words, filterSubId, q],
  );

  const filteredLessons = useMemo(
    () =>
      (grammarCatalog?.lessons ?? []).filter((l) => {
        if (filterSubId !== 'ALL' && l.groupId !== filterSubId) return false;
        if (!q) return true;
        return (
          l.code.toLowerCase().includes(q) ||
          l.titleVi.toLowerCase().includes(q) ||
          l.titleEn.toLowerCase().includes(q)
        );
      }),
    [grammarCatalog?.lessons, filterSubId, q],
  );

  const filteredExercises = useMemo(
    () =>
      (grammarCatalog?.exercises ?? []).filter((ex) => {
        if (filterSubId !== 'ALL' && ex.lessonId !== filterSubId) return false;
        if (!q) return true;
        return (
          ex.code.toLowerCase().includes(q) ||
          ex.sentenceEn.toLowerCase().includes(q) ||
          ex.correctAnswer.toLowerCase().includes(q)
        );
      }),
    [grammarCatalog?.exercises, filterSubId, q],
  );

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
              Thêm, xem chi tiết, chỉnh sửa, ẩn/hiện hoặc xóa đầy đủ 5 nhóm nội
              dung học tập.
            </p>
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
                    {overview.vocabulary.topicsActive} chủ đề ·{' '}
                    {overview.vocabulary.wordsActive} từ
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Tổng {overview.vocabulary.topicsTotal} chủ đề /{' '}
                    {overview.vocabulary.wordsTotal} từ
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

        {/* 5 Clean Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border bg-card p-1.5 shadow-sm">
          {(
            [
              ['sentences', 'Câu mẫu Phát âm', Mic, sentences.length],
              [
                'vocab_topics',
                'Chủ đề Từ vựng',
                FolderTree,
                vocabCatalog?.topics.length ?? 0,
              ],
              [
                'vocab_words',
                'Kho Từ vựng',
                BookOpen,
                vocabCatalog?.words.length ?? 0,
              ],
              [
                'grammar_lessons',
                'Bài học Ngữ pháp',
                FileText,
                grammarCatalog?.lessons.length ?? 0,
              ],
              [
                'grammar_exercises',
                'Bài tập Ngữ pháp',
                ClipboardList,
                grammarCatalog?.exercises.length ?? 0,
              ],
            ] as const
          ).map(([id, label, Icon, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setSearch('');
                setFilterSubId('ALL');
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                activeTab === id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px]',
                  activeTab === id
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        {/* Main Card with Toolbar + Full CRUD List */}
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo mã, tiêu đề hoặc nội dung..."
                  className="pl-9"
                />
              </div>

              {activeTab === 'sentences' && (
                <select
                  value={filterSubId}
                  onChange={(e) => setFilterSubId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="ALL">Tất cả chủ đề</option>
                  {Object.entries(SENTENCE_TOPIC_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              )}

              {activeTab === 'vocab_topics' && vocabCatalog && (
                <select
                  value={filterSubId}
                  onChange={(e) => setFilterSubId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="ALL">Tất cả nhóm chủ điểm</option>
                  {vocabCatalog.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameVi}
                    </option>
                  ))}
                </select>
              )}

              {activeTab === 'vocab_words' && vocabCatalog && (
                <select
                  value={filterSubId}
                  onChange={(e) => setFilterSubId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="ALL">Tất cả chủ đề từ vựng</option>
                  {vocabCatalog.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nameVi}
                    </option>
                  ))}
                </select>
              )}

              {activeTab === 'grammar_lessons' && grammarCatalog && (
                <select
                  value={filterSubId}
                  onChange={(e) => setFilterSubId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="ALL">Tất cả nhóm ngữ pháp</option>
                  {grammarCatalog.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nameVi}
                    </option>
                  ))}
                </select>
              )}

              {activeTab === 'grammar_exercises' && grammarCatalog && (
                <select
                  value={filterSubId}
                  onChange={(e) => setFilterSubId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="ALL">Tất cả bài học ngữ pháp</option>
                  {grammarCatalog.lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} – {l.titleVi}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              {activeTab === 'sentences' && (
                <Button type="button" onClick={openCreateSentence}>
                  <Plus className="h-4 w-4" />
                  Thêm câu mẫu phát âm
                </Button>
              )}
              {activeTab === 'vocab_topics' && (
                <Button type="button" onClick={openCreateTopic}>
                  <Plus className="h-4 w-4" />
                  Thêm chủ đề từ vựng
                </Button>
              )}
              {activeTab === 'vocab_words' && (
                <Button type="button" onClick={openCreateWord}>
                  <Plus className="h-4 w-4" />
                  Thêm từ vựng mới
                </Button>
              )}
              {activeTab === 'grammar_lessons' && (
                <Button type="button" onClick={openCreateLesson}>
                  <Plus className="h-4 w-4" />
                  Thêm bài học ngữ pháp
                </Button>
              )}
              {activeTab === 'grammar_exercises' && (
                <Button type="button" onClick={openCreateExercise}>
                  <Plus className="h-4 w-4" />
                  Thêm bài tập ngữ pháp
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-2.5 pt-4">
            {/* TAB 1 LIST: SAMPLE SENTENCES */}
            {activeTab === 'sentences' &&
              (filteredSentences.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có câu mẫu phát âm nào phù hợp.
                </p>
              ) : (
                filteredSentences.map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      !s.isActive && 'bg-muted/50 opacity-75',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">{s.code}</span>
                        <Badge variant={s.isActive ? 'success' : 'outline'}>
                          {s.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">
                          {SENTENCE_TOPIC_LABELS[s.topic]}
                        </Badge>
                        <Badge variant="outline">
                          {ENGLISH_LEVEL_LABELS[s.level]}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {s.content}
                      </p>
                      <p className="text-muted-foreground">
                        {s.vietnameseMeaning}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingSentence(s)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditSentence(s)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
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
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Bạn có chắc muốn xóa câu mẫu ${s.code}?`,
                            )
                          )
                            return;
                          void runAction(async () => {
                            const res = await apiFetch<{ message: string }>(
                              `/api/admin/sentences/${s.id}`,
                              { method: 'DELETE' },
                            );
                            return res.message;
                          }, `Đã xóa câu ${s.code}.`);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))
              ))}

            {/* TAB 2 LIST: VOCABULARY TOPICS */}
            {activeTab === 'vocab_topics' &&
              (filteredTopics.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có chủ đề từ vựng nào phù hợp.
                </p>
              ) : (
                filteredTopics.map((t) => (
                  <div
                    key={t.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      !t.isActive && 'bg-muted/50 opacity-75',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">{t.code}</span>
                        <Badge variant={t.isActive ? 'success' : 'outline'}>
                          {t.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">{t.category.nameVi}</Badge>
                        <Badge variant="outline">
                          {ENGLISH_LEVEL_LABELS[t.level]}
                        </Badge>
                        <Badge variant="outline">{t._count.words} từ</Badge>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {t.nameVi}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({t.nameEn})
                        </span>
                      </p>
                      <p className="text-muted-foreground">{t.descriptionVi}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingTopic(t)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditTopic(t)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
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
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ isActive: !t.isActive }),
                              },
                            );
                          }, `Đã ${t.isActive ? 'ẩn' : 'hiện'} chủ đề ${t.code}.`)
                        }
                      >
                        {t.isActive ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Bạn có chắc muốn xóa chủ đề "${t.nameVi}"?`,
                            )
                          )
                            return;
                          void runAction(async () => {
                            const res = await apiFetch<{ message: string }>(
                              `/api/admin/vocabulary/topics/${t.id}`,
                              { method: 'DELETE' },
                            );
                            return res.message;
                          }, `Đã xóa chủ đề ${t.code}.`);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))
              ))}

            {/* TAB 3 LIST: VOCABULARY WORDS */}
            {activeTab === 'vocab_words' &&
              (filteredWords.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có từ vựng nào phù hợp.
                </p>
              ) : (
                filteredWords.map((w) => (
                  <div
                    key={w.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      !w.isActive && 'bg-muted/50 opacity-75',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">{w.code}</span>
                        <Badge variant={w.isActive ? 'success' : 'outline'}>
                          {w.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">{w.topic.nameVi}</Badge>
                        <Badge variant="outline">{w.partOfSpeech}</Badge>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {w.word}{' '}
                        <code className="text-xs font-normal text-muted-foreground">
                          {w.phoneticIpa}
                        </code>{' '}
                        — {w.meaningVi}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingWord(w)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditWord(w)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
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
                                body: JSON.stringify({ isActive: !w.isActive }),
                              },
                            );
                          }, `Đã ${w.isActive ? 'ẩn' : 'hiện'} từ "${w.word}".`)
                        }
                      >
                        {w.isActive ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Bạn có chắc muốn xóa từ "${w.word}"?`,
                            )
                          )
                            return;
                          void runAction(async () => {
                            const res = await apiFetch<{ message: string }>(
                              `/api/admin/vocabulary/words/${w.id}`,
                              { method: 'DELETE' },
                            );
                            return res.message;
                          }, `Đã xóa từ "${w.word}".`);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))
              ))}

            {/* TAB 4 LIST: GRAMMAR LESSONS */}
            {activeTab === 'grammar_lessons' &&
              (filteredLessons.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có bài học ngữ pháp nào phù hợp.
                </p>
              ) : (
                filteredLessons.map((l) => (
                  <div
                    key={l.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      !l.isActive && 'bg-muted/50 opacity-75',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">{l.code}</span>
                        <Badge variant={l.isActive ? 'success' : 'outline'}>
                          {l.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">{l.group.nameVi}</Badge>
                        <Badge variant="outline">
                          {ENGLISH_LEVEL_LABELS[l.level]}
                        </Badge>
                        <Badge variant="outline">
                          {l._count.exercises} bài tập
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {l.titleVi}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({l.titleEn})
                        </span>
                      </p>
                      <p className="line-clamp-1 text-muted-foreground">
                        {l.summaryVi}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingLesson(l)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditLesson(l)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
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
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ isActive: !l.isActive }),
                              },
                            );
                          }, `Đã ${l.isActive ? 'ẩn' : 'hiện'} bài học ${l.code}.`)
                        }
                      >
                        {l.isActive ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Bạn có chắc muốn xóa bài học "${l.titleVi}"?`,
                            )
                          )
                            return;
                          void runAction(async () => {
                            const res = await apiFetch<{ message: string }>(
                              `/api/admin/grammar/lessons/${l.id}`,
                              { method: 'DELETE' },
                            );
                            return res.message;
                          }, `Đã xóa bài học ${l.code}.`);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))
              ))}

            {/* TAB 5 LIST: GRAMMAR EXERCISES */}
            {activeTab === 'grammar_exercises' &&
              (filteredExercises.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có bài tập ngữ pháp nào phù hợp.
                </p>
              ) : (
                filteredExercises.map((ex) => (
                  <div
                    key={ex.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between',
                      !ex.isActive && 'bg-muted/50 opacity-75',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-primary">
                          {ex.code}
                        </span>
                        <Badge variant={ex.isActive ? 'success' : 'outline'}>
                          {ex.isActive ? 'Đang hiện' : 'Đang ẩn'}
                        </Badge>
                        <Badge variant="secondary">{ex.lesson.titleVi}</Badge>
                        <Badge variant="outline">
                          {QUESTION_TYPE_LABELS[ex.questionType]}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {ex.sentenceEn}
                      </p>
                      <p className="text-emerald-700">
                        Đáp án chuẩn: <strong>{ex.correctAnswer}</strong>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingExercise(ex)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditExercise(ex)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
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
                              {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  isActive: !ex.isActive,
                                }),
                              },
                            );
                          }, `Đã ${ex.isActive ? 'ẩn' : 'hiện'} bài tập ${ex.code}.`)
                        }
                      >
                        {ex.isActive ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Bạn có chắc muốn xóa bài tập ${ex.code}?`,
                            )
                          )
                            return;
                          void runAction(async () => {
                            const res = await apiFetch<{ message: string }>(
                              `/api/admin/grammar/exercises/${ex.id}`,
                              { method: 'DELETE' },
                            );
                            return res.message;
                          }, `Đã xóa bài tập ${ex.code}.`);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))
              ))}
          </CardContent>
        </Card>

        {/* =====================================================
            VIEW MODALS (XEM CHI TIẾT CHO CẢ 5 ĐỐI TƯỢNG)
           ===================================================== */}
        <AdminModal
          open={Boolean(viewingSentence)}
          title={`Chi tiết câu mẫu ${viewingSentence?.code ?? ''}`}
          subtitle={
            viewingSentence
              ? `${SENTENCE_TOPIC_LABELS[viewingSentence.topic]} · ${ENGLISH_LEVEL_LABELS[viewingSentence.level]}`
              : undefined
          }
          onClose={() => setViewingSentence(null)}
        >
          {viewingSentence && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-lg font-bold text-primary">
                  {viewingSentence.content}
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {viewingSentence.phoneticIpa}
                </p>
                <p className="mt-2 font-medium">
                  {viewingSentence.vietnameseMeaning}
                </p>
              </div>
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-lg border p-3">
                  <p className="font-semibold text-muted-foreground">
                    Âm trọng tâm
                  </p>
                  <p className="mt-1">{viewingSentence.focusSounds}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="font-semibold text-muted-foreground">
                    Lượt học viên đã luyện
                  </p>
                  <p className="mt-1 font-bold">
                    {viewingSentence._count.pronunciationAttempts} lượt
                  </p>
                </div>
              </div>
              <div className="rounded-lg border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">
                  Mẹo phát âm cho người Việt
                </p>
                <p className="mt-1">{viewingSentence.pronunciationTip}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playPreviewAudio(viewingSentence.audioUrl)}
                >
                  <Volume2 className="h-4 w-4" />
                  Nghe audio mẫu ({viewingSentence.audioUrl})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = viewingSentence;
                    setViewingSentence(null);
                    openEditSentence(target);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa câu này
                </Button>
              </div>
            </div>
          )}
        </AdminModal>

        <AdminModal
          open={Boolean(viewingTopic)}
          title={`Chi tiết chủ đề ${viewingTopic?.code ?? ''}`}
          subtitle={
            viewingTopic
              ? `${viewingTopic.category.nameVi} · ${ENGLISH_LEVEL_LABELS[viewingTopic.level]}`
              : undefined
          }
          onClose={() => setViewingTopic(null)}
        >
          {viewingTopic && (
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-lg font-bold text-primary">
                  {viewingTopic.nameVi} ({viewingTopic.nameEn})
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {viewingTopic.descriptionVi}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Các từ vựng thuộc chủ đề ({viewingTopic._count.words} từ)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(vocabCatalog?.words ?? [])
                    .filter((w) => w.topicId === viewingTopic.id)
                    .map((w) => (
                      <Badge key={w.id} variant="secondary">
                        {w.word} — {w.meaningVi}
                      </Badge>
                    ))}
                </div>
              </div>
              <div className="flex justify-end border-t pt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = viewingTopic;
                    setViewingTopic(null);
                    openEditTopic(target);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa chủ đề này
                </Button>
              </div>
            </div>
          )}
        </AdminModal>

        <AdminModal
          open={Boolean(viewingWord)}
          title={`Chi tiết từ vựng ${viewingWord?.code ?? ''}`}
          subtitle={viewingWord?.topic.nameVi}
          onClose={() => setViewingWord(null)}
        >
          {viewingWord && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xl font-bold text-primary">
                  {viewingWord.word}{' '}
                  <code className="text-xs font-normal text-muted-foreground">
                    {viewingWord.phoneticIpa}
                  </code>{' '}
                  <em className="text-xs font-normal text-muted-foreground">
                    ({viewingWord.partOfSpeech})
                  </em>
                </p>
                <p className="mt-1 font-semibold">{viewingWord.meaningVi}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {viewingWord.explanationVi}
                </p>
              </div>
              <div className="rounded-lg border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">
                  Ví dụ ngữ cảnh
                </p>
                <p className="mt-1 font-medium">
                  &ldquo;{viewingWord.exampleEn}&rdquo;
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  → {viewingWord.exampleVi}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playPreviewAudio(viewingWord.audioUrl)}
                >
                  <Volume2 className="h-4 w-4" />
                  Nghe phát âm mẫu
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = viewingWord;
                    setViewingWord(null);
                    openEditWord(target);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa từ này
                </Button>
              </div>
            </div>
          )}
        </AdminModal>

        <AdminModal
          open={Boolean(viewingLesson)}
          title={`Chi tiết bài học ${viewingLesson?.code ?? ''}`}
          subtitle={
            viewingLesson
              ? `${viewingLesson.group.nameVi} · ${ENGLISH_LEVEL_LABELS[viewingLesson.level]}`
              : undefined
          }
          onClose={() => setViewingLesson(null)}
        >
          {viewingLesson && (
            <div className="space-y-4 text-xs">
              <div>
                <p className="text-lg font-bold text-primary">
                  {viewingLesson.titleVi} ({viewingLesson.titleEn})
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {viewingLesson.summaryVi}
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-bold uppercase text-primary">Công thức</p>
                {(viewingLesson.formulas ?? []).map((f, idx) => (
                  <div key={idx} className="rounded-lg border bg-muted/25 p-3">
                    <p className="font-semibold">
                      {f.label}: <code>{f.structure}</code>
                    </p>
                    <p className="mt-1">
                      &ldquo;{f.exampleEn}&rdquo; — {f.exampleVi}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <p className="font-bold uppercase text-primary">Cách dùng</p>
                {(viewingLesson.usages ?? []).map((u, idx) => (
                  <div key={idx} className="rounded-lg border p-3">
                    <p className="font-semibold">{u.title}</p>
                    <p className="text-muted-foreground">{u.detailVi}</p>
                    <p className="mt-1 italic">
                      &ldquo;{u.exampleEn}&rdquo; — {u.exampleVi}
                    </p>
                  </div>
                ))}
              </div>
              {(viewingLesson.commonMistakes ?? []).length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold uppercase text-amber-700">
                    Lỗi thường gặp
                  </p>
                  {viewingLesson.commonMistakes.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-amber-200 bg-amber-50/40 p-3"
                    >
                      <p className="text-red-700 line-through">✕ {m.wrongEn}</p>
                      <p className="font-semibold text-emerald-700">
                        ✓ {m.rightEn}
                      </p>
                      <p className="text-muted-foreground">{m.noteVi}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end border-t pt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = viewingLesson;
                    setViewingLesson(null);
                    openEditLesson(target);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa bài học này
                </Button>
              </div>
            </div>
          )}
        </AdminModal>

        <AdminModal
          open={Boolean(viewingExercise)}
          title={`Chi tiết bài tập ${viewingExercise?.code ?? ''}`}
          subtitle={
            viewingExercise
              ? `${viewingExercise.lesson.titleVi} · ${QUESTION_TYPE_LABELS[viewingExercise.questionType]}`
              : undefined
          }
          onClose={() => setViewingExercise(null)}
        >
          {viewingExercise && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-muted-foreground">
                  {viewingExercise.promptVi}
                </p>
                <p className="mt-1.5 text-sm font-bold text-foreground">
                  {viewingExercise.sentenceEn}
                </p>
                {Array.isArray(viewingExercise.options) &&
                  viewingExercise.options.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {viewingExercise.options.map((opt) => (
                        <Badge
                          key={opt}
                          variant={
                            opt === viewingExercise.correctAnswer
                              ? 'success'
                              : 'outline'
                          }
                        >
                          {opt}
                        </Badge>
                      ))}
                    </div>
                  )}
              </div>
              <div className="rounded-lg border p-3 space-y-1">
                <p>
                  <strong>Đáp án chuẩn:</strong>{' '}
                  <span className="text-emerald-700 font-semibold">
                    {viewingExercise.correctAnswer}
                  </span>
                </p>
                <p>
                  <strong>Đáp án chấp nhận:</strong>{' '}
                  {(viewingExercise.acceptedAnswers ?? []).join(' | ')}
                </p>
                <p>
                  <strong>Giải thích:</strong> {viewingExercise.explanationVi}
                </p>
                <p>
                  <strong>Quy tắc liên quan:</strong>{' '}
                  {viewingExercise.relatedRuleVi}
                </p>
                <p className="italic text-muted-foreground">
                  Ví dụ bổ sung: &ldquo;{viewingExercise.extraExampleEn}&rdquo;
                  — {viewingExercise.extraExampleVi}
                </p>
              </div>
              <div className="flex justify-end border-t pt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const target = viewingExercise;
                    setViewingExercise(null);
                    openEditExercise(target);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Chỉnh sửa bài tập này
                </Button>
              </div>
            </div>
          )}
        </AdminModal>

        {/* =====================================================
            CREATE / EDIT MODALS (CHO CẢ 5 ĐỐI TƯỢNG)
           ===================================================== */}
        {/* Modal 1: Create / Edit Sample Sentence */}
        <AdminModal
          open={sentenceModalOpen}
          title={
            editingSentenceId
              ? `Chỉnh sửa câu mẫu ${sentCode}`
              : 'Thêm câu mẫu luyện phát âm mới'
          }
          onClose={() => setSentenceModalOpen(false)}
        >
          <form onSubmit={handleSaveSentence} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Mã câu mẫu</Label>
                <Input
                  required
                  disabled={Boolean(editingSentenceId)}
                  value={sentCode}
                  onChange={(e) => setSentCode(e.target.value)}
                  placeholder="SENT-061"
                />
              </div>
              <div className="space-y-1">
                <Label>Thứ tự hiển thị</Label>
                <Input
                  type="number"
                  min={0}
                  value={sentSortOrder}
                  onChange={(e) => setSentSortOrder(Number(e.target.value))}
                />
              </div>
            </div>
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
              <Label>Phiên âm IPA Mỹ</Label>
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Chủ đề</Label>
                <select
                  value={sentTopic}
                  onChange={(e) =>
                    setSentTopic(e.target.value as SentenceTopic)
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-xs"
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
                  onChange={(e) => setSentLevel(e.target.value as EnglishLevel)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-xs"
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
              <Label>Đường dẫn tệp Audio mẫu (tùy chọn)</Label>
              <Input
                value={sentAudioUrl}
                onChange={(e) => setSentAudioUrl(e.target.value)}
                placeholder="/audio/sentences/SENT-061.wav"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSentenceModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingSentenceId ? 'Lưu cập nhật' : 'Thêm câu mẫu'}
              </Button>
            </div>
          </form>
        </AdminModal>

        {/* Modal 2: Create / Edit Vocab Topic */}
        <AdminModal
          open={topicModalOpen}
          title={
            editingTopicId
              ? `Chỉnh sửa chủ đề ${topicCode}`
              : 'Thêm chủ đề từ vựng mới'
          }
          onClose={() => setTopicModalOpen(false)}
        >
          <form onSubmit={handleSaveTopic} className="space-y-3">
            <div className="space-y-1">
              <Label>Nhóm chủ điểm lớn</Label>
              <select
                value={topicCategoryId}
                onChange={(e) => setTopicCategoryId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                {(vocabCatalog?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameVi} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Mã chủ đề</Label>
                <Input
                  required
                  disabled={Boolean(editingTopicId)}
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
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  {Object.entries(ENGLISH_LEVEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTopicModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingTopicId ? 'Lưu cập nhật' : 'Thêm chủ đề'}
              </Button>
            </div>
          </form>
        </AdminModal>

        {/* Modal 3: Create / Edit Vocab Word */}
        <AdminModal
          open={wordModalOpen}
          title={
            editingWordId
              ? `Chỉnh sửa từ vựng ${wordCode}`
              : 'Thêm từ vựng mới'
          }
          onClose={() => setWordModalOpen(false)}
        >
          <form onSubmit={handleSaveWord} className="space-y-3">
            <div className="space-y-1">
              <Label>Thuộc chủ đề</Label>
              <select
                value={wordTopicId}
                onChange={(e) => setWordTopicId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                {(vocabCatalog?.topics ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nameVi} ({t.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Mã từ</Label>
                <Input
                  required
                  disabled={Boolean(editingWordId)}
                  value={wordCode}
                  onChange={(e) => setWordCode(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Từ tiếng Anh</Label>
                <Input
                  required
                  value={wordText}
                  onChange={(e) => setWordText(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
                  placeholder="noun / verb / adjective"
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
              <Label>Ví dụ tiếng Anh</Label>
              <Input
                required
                value={wordExampleEn}
                onChange={(e) => setWordExampleEn(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Dịch ví dụ tiếng Việt</Label>
              <Input
                required
                value={wordExampleVi}
                onChange={(e) => setWordExampleVi(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Đường dẫn Audio phát âm (tùy chọn)</Label>
              <Input
                value={wordAudioUrl}
                onChange={(e) => setWordAudioUrl(e.target.value)}
                placeholder="/audio/vocabulary/WORD-065.wav"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setWordModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingWordId ? 'Lưu cập nhật' : 'Thêm từ vựng'}
              </Button>
            </div>
          </form>
        </AdminModal>

        {/* Modal 4: Create / Edit Grammar Lesson */}
        <AdminModal
          open={lessonModalOpen}
          title={
            editingLessonId
              ? `Chỉnh sửa bài học ${lessonCode}`
              : 'Thêm bài học ngữ pháp mới'
          }
          maxWidthClass="max-w-3xl"
          onClose={() => setLessonModalOpen(false)}
        >
          <form onSubmit={handleSaveLesson} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Nhóm ngữ pháp</Label>
                <select
                  value={lessonGroupId}
                  onChange={(e) => setLessonGroupId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  {(grammarCatalog?.groups ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nameVi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Mã bài học</Label>
                <Input
                  required
                  disabled={Boolean(editingLessonId)}
                  value={lessonCode}
                  onChange={(e) => setLessonCode(e.target.value)}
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
                  {Object.entries(ENGLISH_LEVEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Tên tiếng Việt</Label>
                <Input
                  required
                  value={lessonTitleVi}
                  onChange={(e) => setLessonTitleVi(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Tên tiếng Anh</Label>
                <Input
                  required
                  value={lessonTitleEn}
                  onChange={(e) => setLessonTitleEn(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Tóm tắt lý thuyết (tiếng Việt)</Label>
              <Input
                required
                value={lessonSummary}
                onChange={(e) => setLessonSummary(e.target.value)}
              />
            </div>

            {/* Editable Formulas */}
            <div className="space-y-2 rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase text-primary">
                  Công thức ({lessonFormulas.length})
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLessonFormulas((prev) => [
                      ...prev,
                      { label: '', structure: '', exampleEn: '', exampleVi: '' },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm công thức
                </Button>
              </div>
              {lessonFormulas.map((f, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-lg bg-muted/30 p-2.5 sm:grid-cols-2"
                >
                  <Input
                    required
                    placeholder="Nhãn (vd: Khẳng định)"
                    value={f.label}
                    onChange={(e) =>
                      setLessonFormulas((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    required
                    placeholder="Cấu trúc (vd: S + V-ed)"
                    value={f.structure}
                    onChange={(e) =>
                      setLessonFormulas((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, structure: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Input
                    required
                    placeholder="Ví dụ tiếng Anh"
                    value={f.exampleEn}
                    onChange={(e) =>
                      setLessonFormulas((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, exampleEn: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <div className="flex gap-1.5">
                    <Input
                      required
                      placeholder="Dịch tiếng Việt"
                      value={f.exampleVi}
                      onChange={(e) =>
                        setLessonFormulas((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, exampleVi: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    {lessonFormulas.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setLessonFormulas((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Editable Usages */}
            <div className="space-y-2 rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase text-primary">
                  Cách dùng ({lessonUsages.length})
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLessonUsages((prev) => [
                      ...prev,
                      { title: '', detailVi: '', exampleEn: '', exampleVi: '' },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm cách dùng
                </Button>
              </div>
              {lessonUsages.map((u, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-lg bg-muted/30 p-2.5 sm:grid-cols-2"
                >
                  <Input
                    required
                    placeholder="Tiêu đề cách dùng"
                    value={u.title}
                    onChange={(e) =>
                      setLessonUsages((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    required
                    placeholder="Giải thích chi tiết"
                    value={u.detailVi}
                    onChange={(e) =>
                      setLessonUsages((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, detailVi: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Input
                    required
                    placeholder="Ví dụ tiếng Anh"
                    value={u.exampleEn}
                    onChange={(e) =>
                      setLessonUsages((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, exampleEn: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <div className="flex gap-1.5">
                    <Input
                      required
                      placeholder="Dịch tiếng Việt"
                      value={u.exampleVi}
                      onChange={(e) =>
                        setLessonUsages((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, exampleVi: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    {lessonUsages.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setLessonUsages((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Editable Common Mistakes */}
            <div className="space-y-2 rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase text-amber-700">
                  Lỗi thường gặp ({lessonMistakes.length})
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLessonMistakes((prev) => [
                      ...prev,
                      { wrongEn: '', rightEn: '', noteVi: '' },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm lỗi cần tránh
                </Button>
              </div>
              {lessonMistakes.map((m, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-lg bg-amber-50/40 p-2.5 sm:grid-cols-3"
                >
                  <Input
                    placeholder="Câu sai"
                    value={m.wrongEn}
                    onChange={(e) =>
                      setLessonMistakes((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, wrongEn: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Input
                    placeholder="Câu đúng"
                    value={m.rightEn}
                    onChange={(e) =>
                      setLessonMistakes((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, rightEn: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Ghi chú tiếng Việt"
                      value={m.noteVi}
                      onChange={(e) =>
                        setLessonMistakes((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, noteVi: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setLessonMistakes((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLessonModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingLessonId ? 'Lưu cập nhật' : 'Thêm bài học'}
              </Button>
            </div>
          </form>
        </AdminModal>

        {/* Modal 5: Create / Edit Grammar Exercise */}
        <AdminModal
          open={exerciseModalOpen}
          title={
            editingExerciseId
              ? `Chỉnh sửa bài tập ${exCode}`
              : 'Thêm bài tập ngữ pháp mới'
          }
          onClose={() => setExerciseModalOpen(false)}
        >
          <form onSubmit={handleSaveExercise} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Thuộc bài học</Label>
                <select
                  value={exLessonId}
                  onChange={(e) => setExLessonId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  {(grammarCatalog?.lessons ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} – {l.titleVi}
                    </option>
                  ))}
                </select>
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
              <Label>Mã bài tập</Label>
              <Input
                required
                disabled={Boolean(editingExerciseId)}
                value={exCode}
                onChange={(e) => setExCode(e.target.value)}
              />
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
                <Label>Các phương án lựa chọn (phân cách bằng dấu |)</Label>
                <Input
                  required
                  value={exOptionsPipe}
                  onChange={(e) => setExOptionsPipe(e.target.value)}
                  placeholder="am | is | are | be"
                />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Đáp án chuẩn</Label>
                <Input
                  required
                  value={exCorrect}
                  onChange={(e) => setExCorrect(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Đáp án tương đương (tùy chọn, ngăn bằng |)</Label>
                <Input
                  value={exAcceptedPipe}
                  onChange={(e) => setExAcceptedPipe(e.target.value)}
                  placeholder="doesn't | does not"
                />
              </div>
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
            <div className="grid gap-3 sm:grid-cols-2">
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

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setExerciseModalOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingExerciseId ? 'Lưu cập nhật' : 'Thêm bài tập'}
              </Button>
            </div>
          </form>
        </AdminModal>
      </div>
    </AppShell>
  );
}
