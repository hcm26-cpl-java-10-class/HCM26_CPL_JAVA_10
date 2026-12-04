export type PredictionRiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type ForecastHorizonDays = 7 | 14 | 30;

export interface ForecastCourseOption {
  courseId: number;
  courseName: string;
  activeEnrollments: number;
}

export interface IssuanceForecastPoint {
  date: string;
  label: string;
  dataType: "ACTUAL" | "TODAY" | "PREDICTED";
  actualIssued: number | null;
  predictedIssued: number | null;
  cumulativePredicted: number | null;
}

export interface ForecastOverviewResponse {
  horizonDays: number;
  courseId: number | null;
  expectedCertificates: number;
  expectedCertificatesWeighted: number;
  atRiskLearners: number;
  highRiskLearners: number;
  mediumRiskLearners: number;
  lowRiskLearners: number;
  averageCompletionProbability: number | null;
  averageCertificateProbability: number | null;
  activeEnrollments: number;
  sufficientData: boolean;
  modelVersion: string;
  calculatedAt: string;
  issuanceSeries: IssuanceForecastPoint[];
  courseOptions: ForecastCourseOption[];
}

export interface LearnerPredictionItem {
  enrollmentId: number;
  userId: number;
  studentName: string;
  studentEmail: string;
  departmentName: string | null;
  courseId: number;
  courseName: string;
  progressPercent: number;
  completedLessons: number;
  totalLessons: number;
  examScore: number | null;
  examStatus: string;
  lastActivityAt: string | null;
  daysSinceLastActivity: number | null;
  completionProbability: number;
  certificateProbability: number;
  riskLevel: PredictionRiskLevel;
  predictedCompletionDate: string | null;
  confidenceLevel: string;
  sufficientData: boolean;
  predictedAt: string;
}

export interface ForecastRiskSummary {
  total: number;
  high: number;
  medium: number;
  low: number;
}

export interface LearnerPredictionPageResponse {
  items: LearnerPredictionItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  riskSummary: ForecastRiskSummary;
  modelVersion: string;
}

export interface PredictionFactor {
  code: string;
  label: string;
  impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  weight: number;
  detail: string;
}

export interface ForecastExamScoreItem {
  category: string;
  examId: number | null;
  title: string;
  weightPercent: number | null;
  score: number | null;
}

export interface PredictionHistoryPoint {
  id: number;
  snapshotDate: string;
  completionProbability: number;
  certificateProbability: number;
  riskLevel: PredictionRiskLevel;
  predictedCompletionDate: string | null;
  modelVersion: string;
  predictedAt: string;
}

export interface LearnerPredictionDetailResponse {
  enrollmentId: number;
  userId: number;
  studentName: string;
  studentEmail: string;
  departmentName: string | null;
  courseId: number;
  courseName: string;
  enrolledAt: string;
  progressPercent: number;
  completedLessons: number;
  totalLessons: number;
  remainingLessons: number;
  totalStudySeconds: number;
  studyHours: number;
  lastActivityAt: string | null;
  daysSinceLastActivity: number | null;
  examStatus: string;
  overallExamScore: number | null;
  assessmentPlanReady: boolean;
  examItems: ForecastExamScoreItem[];
  completionProbability: number;
  certificateProbability: number;
  riskLevel: PredictionRiskLevel;
  predictedCompletionDate: string | null;
  confidenceLevel: string;
  sufficientData: boolean;
  modelVersion: string;
  factors: PredictionFactor[];
  history: PredictionHistoryPoint[];
  predictedAt: string;
}

export interface ForecastActionRecommendation {
  title: string;
  description: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  actionType: string;
}

export interface ForecastAiInsightResponse {
  enrollmentId: number;
  generatedByAi: boolean;
  providerStatus: "AI_GENERATED" | "FALLBACK_RULE_BASED";
  summary: string;
  riskExplanation: string;
  keyFactors: string[];
  recommendations: ForecastActionRecommendation[];
  generatedAt: string;
}

export interface RefreshForecastResponse {
  processedEnrollments: number;
  snapshotsSaved: number;
  modelVersion: string;
  refreshedAt: string;
}

export interface ForecastReminderResponse {
  enrollmentId: number;
  userId: number;
  studentName: string;
  courseName: string;
  sent: boolean;
  message: string;
  sentAt: string;
}

export interface BulkReminderRequest {
  courseId?: number;
  riskLevel?: PredictionRiskLevel;
  enrollmentIds?: number[];
  message?: string;
}

export interface BulkReminderResponse {
  targetedCount: number;
  sentCount: number;
  sentAt: string;
}

export interface LearnerPredictionQueryParams {
  courseId?: number;
  search?: string;
  riskLevel?: PredictionRiskLevel;
  sortBy?: "risk" | "completion" | "certificate" | "progress" | "inactivity" | "student";
  sortDir?: "asc" | "desc";
  page?: number;
  size?: number;
}
