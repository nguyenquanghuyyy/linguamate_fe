export type UserRole = 'LEARNER' | 'ADMIN';

export type EnglishLevel =
  | 'BEGINNER'
  | 'ELEMENTARY'
  | 'INTERMEDIATE'
  | 'UPPER_INTERMEDIATE';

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

export const ENGLISH_LEVEL_LABELS: Record<EnglishLevel, string> = {
  BEGINNER: 'Mới bắt đầu (A1)',
  ELEMENTARY: 'Cơ bản (A2)',
  INTERMEDIATE: 'Trung cấp (B1)',
  UPPER_INTERMEDIATE: 'Trên trung cấp (B2)',
};
