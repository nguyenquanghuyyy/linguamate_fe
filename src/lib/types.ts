export type UserRole = 'LEARNER' | 'ADMIN';

export type EnglishLevel =
  | 'BEGINNER'
  | 'ELEMENTARY'
  | 'INTERMEDIATE'
  | 'UPPER_INTERMEDIATE';

export type SentenceTopic =
  | 'DAILY_LIFE'
  | 'WORK_OFFICE'
  | 'TRAVEL_TRANSPORT'
  | 'FOOD_SHOPPING'
  | 'TECHNOLOGY_STUDY';

export type AiExplanationStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  englishLevel: EnglishLevel;
  learningGoal: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  service: string;
  database: 'up' | 'down';
  timestamp: string;
}

export interface SampleSentence {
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
}

export interface PaginatedSampleSentences {
  items: SampleSentence[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SampleSentencesSummary {
  totalActive: number;
  byTopic: Record<SentenceTopic, number>;
  byLevel: Record<EnglishLevel, number>;
}

export interface DailyQuotaStatus {
  usageDate: string;
  pronunciationUsed: number;
  pronunciationLimit: number;
  pronunciationRemaining: number;
  geminiUsed: number;
  geminiLimit: number;
  geminiRemaining: number;
}

export interface PhonemeAssessmentItem {
  phoneme: string;
  accuracyScore: number;
  isProblem: boolean;
}

export interface WordAssessmentItem {
  word: string;
  accuracyScore: number;
  errorType: string;
  isProblem: boolean;
  phonemes: PhonemeAssessmentItem[];
}

export interface PronunciationAttempt {
  id: string;
  sentenceId: string;
  sentence: {
    id: string;
    code: string;
    content: string;
    phoneticIpa: string;
    vietnameseMeaning: string;
    topic: SentenceTopic;
    level: EnglishLevel;
  };
  recognizedText: string;
  scores: {
    accuracyScore: number;
    fluencyScore: number;
    completenessScore: number;
    pronunciationScore: number;
  };
  durationSeconds: number;
  words: WordAssessmentItem[];
  problemWords: WordAssessmentItem[];
  aiExplanation: {
    status: AiExplanationStatus;
    contentVi: string | null;
    explainedAt: string | null;
    errorMessage: string | null;
  };
  processingTimeMs: number;
  createdAt: string;
}

export type HistoryPeriodFilter = 'ALL' | 'TODAY' | '7D' | '30D';
export type DashboardProgressPeriod = 'day' | 'week' | 'month';

export interface HistoryListItem {
  id: string;
  sentenceId: string;
  sentence: {
    id: string;
    code: string;
    content: string;
    phoneticIpa: string;
    vietnameseMeaning: string;
    topic: SentenceTopic;
    level: EnglishLevel;
  };
  recognizedText: string;
  scores: {
    accuracyScore: number;
    fluencyScore: number;
    completenessScore: number;
    pronunciationScore: number;
  };
  durationSeconds: number;
  problemWordCount: number;
  aiExplanation: {
    status: AiExplanationStatus;
    hasContent: boolean;
    explainedAt: string | null;
    errorMessage: string | null;
  };
  processingTimeMs: number;
  createdAt: string;
}

export interface PaginatedHistoryResponse {
  items: HistoryListItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SameSentenceComparisonItem {
  id: string;
  pronunciationScore: number;
  accuracyScore: number;
  fluencyScore: number;
  completenessScore: number;
  aiExplanationStatus: AiExplanationStatus;
  createdAt: string;
}

export interface HistoryDetailResponse {
  attempt: PronunciationAttempt;
  sameSentenceComparison: SameSentenceComparisonItem[];
}

export interface DashboardOverviewResponse {
  pronunciation: {
    totalAttempts: number;
    attemptsToday: number;
    uniqueSentencesPracticed: number;
    totalActiveSentences: number;
    streakDays: number;
    bestPronunciationScore: number | null;
    averageScores: {
      pronunciation: number;
      accuracy: number;
      fluency: number;
      completeness: number;
    } | null;
  };
  vocabulary: {
    totalWords: number;
    masteredWords: number;
    learningWords: number;
    needsReviewCount: number;
    favoriteCount: number;
    quizCount: number;
    avgQuizScore: number | null;
  };
  grammar: {
    totalLessons: number;
    masteredLessons: number;
    inProgressLessons: number;
    needsReviewLessons: number;
    attemptCount: number;
    avgScorePercent: number | null;
  };
  voiceConversation: {
    totalSessions: number;
    completedSessions: number;
    totalTurns: number;
    totalDurationSeconds: number;
  };
  recentActivities: Array<{
    id: string;
    sentenceId: string;
    sentenceCode: string;
    sentenceContent: string;
    topic: SentenceTopic;
    level: EnglishLevel;
    pronunciationScore: number;
    accuracyScore: number;
    fluencyScore: number;
    completenessScore: number;
    aiExplanationStatus: AiExplanationStatus;
    createdAt: string;
  }>;
  quota: DailyQuotaStatus;
}

export interface ProgressBucket {
  key: string;
  label: string;
  attemptCount: number;
  avgPronunciation: number | null;
  avgAccuracy: number | null;
  avgFluency: number | null;
  avgCompleteness: number | null;
}

export interface DashboardProgressResponse {
  period: DashboardProgressPeriod;
  totalAttemptsInPeriod: number;
  avgPronunciationInPeriod: number | null;
  trend: {
    delta: number | null;
    direction: 'up' | 'down' | 'stable' | 'insufficient_data';
  };
  buckets: ProgressBucket[];
}

export type VocabularyMemoryStatus = 'NEW' | 'LEARNING' | 'MASTERED';
export type VocabularyQuizSource = 'TOPIC' | 'FAVORITES' | 'REVIEW' | 'SRS';
export type VocabularyQuestionType =
  | 'MULTIPLE_CHOICE'
  | 'MATCH_MEANING'
  | 'FILL_BLANK';

export interface SrsLevelStat {
  level: number;
  nameVi: string;
  intervalMinutes: number;
  intervalLabelVi: string;
  count: number;
  dueCount: number;
}

export interface SrsSummaryResponse {
  totalWords: number;
  learnedTotal: number;
  newWordsCount: number;
  dueTotal: number;
  nextUpcomingReviewAt: string | null;
  ratioNote: string;
  levels: SrsLevelStat[];
}

export interface SrsDistractorItem {
  id: string;
  word: string;
  phoneticIpa: string;
  partOfSpeech: string;
  meaningVi: string;
}

export interface SrsSessionResponse {
  items: VocabularyWordItem[];
  distractorPool: SrsDistractorItem[];
  stats: {
    total: number;
    dueIncluded: number;
    newIncluded: number;
    srsLevelFilter: number | null;
  };
}

export interface SrsTransitionInfo {
  previousLevel: number;
  nextLevel: number;
  levelNameVi: string;
  intervalLabelVi: string;
  nextReviewAt: string;
}

export interface VocabularyTopicNode {
  id: string;
  code: string;
  nameEn: string;
  nameVi: string;
  descriptionVi: string;
  level: EnglishLevel;
  wordCount: number;
  masteredCount: number;
}

export interface VocabularyCategoryNode {
  id: string;
  code: string;
  nameEn: string;
  nameVi: string;
  descriptionVi: string;
  totalWords: number;
  topics: VocabularyTopicNode[];
}

export interface VocabularyCategoriesResponse {
  summary: {
    totalWords: number;
    masteredCount: number;
    learningCount: number;
    needsReviewCount: number;
    favoriteCount: number;
  };
  categories: VocabularyCategoryNode[];
}

export interface VocabularyWordItem {
  id: string;
  code: string;
  topicId: string;
  word: string;
  phoneticIpa: string;
  partOfSpeech: string;
  meaningVi: string;
  explanationVi: string;
  exampleEn: string;
  exampleVi: string;
  audioUrl: string;
  topic: {
    id: string;
    code: string;
    nameEn: string;
    nameVi: string;
    level: EnglishLevel;
    category: {
      id: string;
      code: string;
      nameEn: string;
      nameVi: string;
    };
  };
  progress: {
    isFavorite: boolean;
    memoryStatus: VocabularyMemoryStatus;
    srsLevel: number;
    srsLevelNameVi: string;
    srsIntervalLabelVi: string | null;
    nextReviewAt: string | null;
    isDue: boolean;
    needsReview: boolean;
    correctCount: number;
    incorrectCount: number;
    lastReviewedAt: string | null;
  };
}

export interface VocabularyQuizQuestion {
  wordId: string;
  questionType: VocabularyQuestionType;
  prompt: string;
  options?: string[];
  maskedExampleEn?: string;
  hintVi?: string;
}

export interface VocabularyQuizResponse {
  source: VocabularyQuizSource;
  topicId: string | null;
  totalQuestions: number;
  questions: VocabularyQuizQuestion[];
}

export interface VocabularyQuizSubmitResponse {
  attemptId: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  createdAt: string;
  results: Array<{
    wordId: string;
    word: string;
    phoneticIpa: string;
    partOfSpeech: string;
    questionType: VocabularyQuestionType;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    meaningVi: string;
    explanationVi: string;
    exampleEn: string;
    exampleVi: string;
    previousSrsLevel: number;
    nextSrsLevel: number;
    srsLevelNameVi: string;
    nextIntervalLabelVi: string;
    nextReviewAt: string;
  }>;
}

export const ENGLISH_LEVEL_LABELS: Record<EnglishLevel, string> = {
  BEGINNER: 'Mới bắt đầu (A1)',
  ELEMENTARY: 'Cơ bản (A2)',
  INTERMEDIATE: 'Trung cấp (B1)',
  UPPER_INTERMEDIATE: 'Trên trung cấp (B2)',
};

export const SENTENCE_TOPIC_LABELS: Record<SentenceTopic, string> = {
  DAILY_LIFE: 'Giao tiếp hằng ngày',
  WORK_OFFICE: 'Công việc & Văn phòng',
  TRAVEL_TRANSPORT: 'Du lịch & Di chuyển',
  FOOD_SHOPPING: 'Ẩm thực & Mua sắm',
  TECHNOLOGY_STUDY: 'Học tập & Công nghệ',
};

export const AZURE_ERROR_TYPE_LABELS: Record<string, string> = {
  None: 'Đạt',
  Mispronunciation: 'Phát âm chưa chuẩn',
  Omission: 'Bỏ sót từ',
  Insertion: 'Thừa từ',
  UnexpectedBreak: 'Ngắt nghỉ bất thường',
  MissingBreak: 'Thiếu ngắt nghỉ',
  Monotone: 'Ngữ điệu đều',
};

export type GrammarMasteryStatus =
  | 'NOT_STARTED'
  | 'NEEDS_REVIEW'
  | 'IN_PROGRESS'
  | 'MASTERED';

export type GrammarExerciseType =
  | 'MULTIPLE_CHOICE'
  | 'FILL_BLANK'
  | 'ERROR_CORRECTION';

export interface GrammarLessonProgress {
  masteryStatus: GrammarMasteryStatus;
  bestScorePercent: number;
  latestScorePercent: number;
  attemptsCount: number;
  lastPracticedAt: string | null;
}

export interface GrammarLessonListItem {
  id: string;
  code: string;
  titleEn: string;
  titleVi: string;
  level: EnglishLevel;
  summaryVi: string;
  exerciseCount: number;
  progress: GrammarLessonProgress;
}

export interface GrammarGroupNode {
  id: string;
  code: string;
  nameEn: string;
  nameVi: string;
  descriptionVi: string;
  totalLessons: number;
  masteredCount: number;
  lessons: GrammarLessonListItem[];
}

export interface GrammarGroupsResponse {
  summary: {
    totalLessons: number;
    masteredLessons: number;
    inProgressLessons: number;
    needsReviewLessons: number;
    notStartedLessons: number;
    totalAttempts: number;
    avgScorePercent: number | null;
  };
  groups: GrammarGroupNode[];
}

export interface GrammarLessonDetail {
  id: string;
  code: string;
  titleEn: string;
  titleVi: string;
  level: EnglishLevel;
  summaryVi: string;
  formulas: Array<{
    label: string;
    structure: string;
    exampleEn: string;
    exampleVi: string;
  }>;
  usages: Array<{
    title: string;
    detailVi: string;
    exampleEn: string;
    exampleVi: string;
  }>;
  commonMistakes: Array<{
    wrongEn: string;
    rightEn: string;
    noteVi: string;
  }>;
  group: {
    id: string;
    code: string;
    nameEn: string;
    nameVi: string;
  };
  exerciseCount: number;
  progress: GrammarLessonProgress;
  recentAttempts: Array<{
    id: string;
    totalQuestions: number;
    correctAnswers: number;
    scorePercent: number;
    createdAt: string;
  }>;
}

export interface GrammarExerciseQuestion {
  id: string;
  code: string;
  questionType: GrammarExerciseType;
  promptVi: string;
  sentenceEn: string;
  options: string[] | null;
  sortOrder: number;
}

export interface GrammarExercisesResponse {
  lessonId: string;
  lessonCode: string;
  lessonTitleVi: string;
  lessonTitleEn: string;
  totalQuestions: number;
  exercises: GrammarExerciseQuestion[];
}

export interface GrammarSubmitResponse {
  attemptId: string;
  lessonId: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  progress: GrammarLessonProgress;
  results: Array<{
    exerciseId: string;
    code: string;
    questionType: GrammarExerciseType;
    promptVi: string;
    sentenceEn: string;
    userAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanationVi: string;
    relatedRuleVi: string;
    extraExampleEn: string;
    extraExampleVi: string;
  }>;
  createdAt: string;
}

// ==========================================
// PHASE 8: AI TUTOR (AI-01) & VOICE CONVERSATION (CONV-01..06)
// ==========================================

export type AiTutorCategory =
  | 'VOCABULARY'
  | 'GRAMMAR'
  | 'EXPRESSION'
  | 'GENERAL';

export const AI_TUTOR_CATEGORY_LABELS: Record<AiTutorCategory, string> = {
  GENERAL: 'Tổng hợp',
  VOCABULARY: 'Từ vựng & Cách dùng từ',
  GRAMMAR: 'Ngữ pháp & Cấu trúc câu',
  EXPRESSION: 'Diễn đạt tự nhiên (en-US)',
};

export type MessageRole = 'USER' | 'ASSISTANT';

export interface AiTutorMessageItem {
  id: string;
  threadId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

export interface AiTutorThreadSummary {
  id: string;
  title: string;
  category: AiTutorCategory;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiTutorThreadDetail {
  id: string;
  title: string;
  category: AiTutorCategory;
  createdAt: string;
  updatedAt: string;
  messages: AiTutorMessageItem[];
}

export interface AiTutorAskResponse {
  thread: {
    id: string;
    title: string;
    category: AiTutorCategory;
    updatedAt: string;
  };
  userMessage: AiTutorMessageItem;
  assistantMessage: AiTutorMessageItem;
  quota: DailyQuotaStatus;
}

export type ConversationTopic =
  | 'DAILY_LIFE'
  | 'TRAVEL'
  | 'WORK_OFFICE'
  | 'FOOD_RESTAURANT'
  | 'SHOPPING'
  | 'JOB_INTERVIEW';

export const CONVERSATION_TOPIC_LABELS: Record<ConversationTopic, string> = {
  DAILY_LIFE: 'Đời sống hằng ngày',
  TRAVEL: 'Du lịch & Khách sạn',
  FOOD_RESTAURANT: 'Ẩm thực & Nhà hàng',
  SHOPPING: 'Mua sắm & Dịch vụ',
  WORK_OFFICE: 'Công việc & Văn phòng',
  JOB_INTERVIEW: 'Phỏng vấn nghề nghiệp',
};

export type ConversationSessionStatus = 'ACTIVE' | 'ENDED';

export interface ConversationScenarioItem {
  code: string;
  topic: ConversationTopic;
  topicLabelVi: string;
  titleVi: string;
  titleEn: string;
  aiRoleVi: string;
  aiRoleEn: string;
  recommendedLevel: EnglishLevel;
  descriptionVi: string;
  openingGreetingEn: string;
  suggestedStartersEn: string[];
}

export interface ExpressionSuggestion {
  naturalExpressionEn: string;
  explanationVi: string;
  alternativesEn: string[];
}

export interface VoiceConversationMessageItem {
  id: string;
  sessionId: string;
  role: MessageRole;
  transcript: string;
  durationSeconds: number;
  suggestionJson: ExpressionSuggestion | null;
  createdAt: string;
}

export interface VoiceConversationSessionSummary {
  id: string;
  topic: ConversationTopic;
  scenarioCode: string;
  scenarioTitleVi: string;
  aiRoleVi: string;
  level: EnglishLevel;
  status: ConversationSessionStatus;
  turnCount: number;
  totalDurationSeconds: number;
  summaryVi: string | null;
  messageCount: number;
  startedAt: string;
  endedAt: string | null;
}

export interface VoiceConversationSessionDetail {
  id: string;
  topic: ConversationTopic;
  scenarioCode: string;
  scenarioTitleVi: string;
  aiRoleVi: string;
  level: EnglishLevel;
  status: ConversationSessionStatus;
  turnCount: number;
  totalDurationSeconds: number;
  summaryVi: string | null;
  startedAt: string;
  endedAt: string | null;
  messages: VoiceConversationMessageItem[];
}

export interface VoiceTurnResponse {
  userMessage: VoiceConversationMessageItem;
  assistantMessage: VoiceConversationMessageItem;
  assistantAudioDataUrl: string | null;
  latencyMs: number;
  turnCount: number;
  quota: DailyQuotaStatus;
}
