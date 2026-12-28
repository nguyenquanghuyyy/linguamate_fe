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
