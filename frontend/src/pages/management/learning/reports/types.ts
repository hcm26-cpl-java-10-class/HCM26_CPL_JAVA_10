export type ReportingPeriodPreset =
  | "THIS_WEEK"
  | "THIS_MONTH"
  | "LAST_30_DAYS"
  | "THIS_QUARTER"
  | "CUSTOM";

export interface AnalyticsFilterState {
  preset: ReportingPeriodPreset;
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  courseId?: string; // 'ALL' hoặc ID khóa học cụ thể (chỉ dùng cho Learning Performance)
}

export interface AiReportRequestPayload {
  dashboardType: "LEARNING_PERFORMANCE" | "GOALS_AND_HABITS";
  filter: AnalyticsFilterState;
  language: "en" | "vi";
  sections: Record<string, unknown>; // Chứa các section tương ứng của từng dashboard
}
