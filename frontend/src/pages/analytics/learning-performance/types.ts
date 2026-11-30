export interface LearningPerformanceData {
  kpi: {
    totalEnrolled: number;
    completedCourses: number;
    inProgressCourses: number;
    notStartedCourses: number;
    averageCourseProgress: number; // %
    courseCompletionRate: number; // %
  };
  progressOverTime: {
    daily: { date: string; progress: number }[];
    weekly: { date: string; progress: number }[];
    monthly: { date: string; progress: number }[];
  };
  courses: {
    id: string;
    name: string;
    progress: number;
    enrollmentStatus: "Active" | "Completed" | "Expired";
    completionStatus: "Completed" | "In Progress" | "Not Started";
    hasAccess: boolean;
  }[];
  roadmap: {
    careerGoal: string;
    version: string;
    generatedDate: string;
    totalPhases: number;
    completedPhases: number;
    phaseCompletionPercentage: number;
    phases: {
      id: string;
      name: string;
      status: "Completed" | "Current" | "Upcoming";
    }[];
  } | null;
  assessment?: {
    hasReliableData: boolean;
    totalAttempts: number;
    passedAssessments: number;
    averageScore: number;
    scoreTrends: { attemptDate: string; examTitle: string; score: number }[];
  } | null;
}
