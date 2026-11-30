import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CertificateManagement from "./CertificateManagement";

const mockGetPage = vi.fn();
const mockVerify = vi.fn();
const mockCourseGetPage = vi.fn();
const mockForecastOverview = vi.fn();
const mockForecastLearners = vi.fn();
const mockForecastDetail = vi.fn();
const mockForecastAi = vi.fn();

vi.mock("@/components/layout/MainLayout", () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="main-layout">{children}</div>
  ),
}));

vi.mock("@/api", () => ({
  certificateApi: {
    getPage: (...args: unknown[]) => mockGetPage(...args),
    verify: (...args: unknown[]) => mockVerify(...args),
    export: vi.fn(),
    revoke: vi.fn(),
    reinstate: vi.fn(),
    syncEligible: vi.fn().mockResolvedValue({ checkedEnrollments: 1, newlyIssuedCount: 0 }),
    getQrUrl: (token: string) => `/api/certificates/qr/${token}`,
  },
  courseApi: {
    getPage: (...args: unknown[]) => mockCourseGetPage(...args),
  },
  certificateForecastApi: {
    getOverview: (...args: unknown[]) => mockForecastOverview(...args),
    getLearners: (...args: unknown[]) => mockForecastLearners(...args),
    getLearnerDetail: (...args: unknown[]) => mockForecastDetail(...args),
    getAiInsights: (...args: unknown[]) => mockForecastAi(...args),
    refresh: vi.fn(),
    sendReminder: vi.fn(),
    sendBulkReminders: vi.fn().mockResolvedValue({ targetedCount: 1, sentCount: 1 }),
    exportLearnersCsv: vi.fn(),
  },
}));

vi.mock("./insights/CertificateInsights", () => ({
  default: () => <div data-testid="certificate-insights-tab">Insights</div>,
}));

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe("CertificateManagement & CertificateForecastTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCourseGetPage.mockResolvedValue({
      content: [{ id: 1, name: "Java Backend Mastery" }],
    });
    mockGetPage.mockResolvedValue({
      content: [
        {
          id: 50,
          userId: 10,
          userFullName: "Nguyen Van A",
          userEmail: "a@test.com",
          courseId: 1,
          courseName: "Java Backend Mastery",
          issuedAt: "2026-11-20",
          verificationToken: "550e8400-e29b-41d4-a716-446655440000",
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
    });
    mockVerify.mockResolvedValue({
      verificationToken: "550e8400-e29b-41d4-a716-446655440000",
      courseName: "Java Backend Mastery",
      studentName: "Nguyen Van A",
      issuedAt: "2026-11-20",
      valid: true,
    });
    mockForecastOverview.mockResolvedValue({
      horizonDays: 30,
      courseId: null,
      expectedCertificates: 4,
      expectedCertificatesWeighted: 3.6,
      atRiskLearners: 2,
      highRiskLearners: 1,
      mediumRiskLearners: 1,
      lowRiskLearners: 3,
      averageCompletionProbability: 68.5,
      averageCertificateProbability: 62.0,
      activeEnrollments: 5,
      sufficientData: true,
      modelVersion: "baseline-heuristic-v1.0",
      calculatedAt: "2026-11-25T10:00:00",
      issuanceSeries: [
        {
          date: "2026-11-24",
          label: "11-24",
          dataType: "ACTUAL",
          actualIssued: 2,
          predictedIssued: null,
          cumulativePredicted: null,
        },
        {
          date: "2026-11-26",
          label: "11-26",
          dataType: "PREDICTED",
          actualIssued: null,
          predictedIssued: 1,
          cumulativePredicted: 1,
        },
      ],
      courseOptions: [
        { courseId: 1, courseName: "Java Backend Mastery", activeEnrollments: 5 },
      ],
    });
    mockForecastLearners.mockResolvedValue({
      items: [
        {
          enrollmentId: 101,
          userId: 11,
          studentName: "Tran Thi B",
          studentEmail: "b@test.com",
          departmentName: "Engineering",
          courseId: 1,
          courseName: "Java Backend Mastery",
          progressPercent: 25.0,
          completedLessons: 2,
          totalLessons: 8,
          examScore: 4.0,
          examStatus: "FAILED",
          lastActivityAt: "2026-11-05T09:00:00",
          daysSinceLastActivity: 20,
          completionProbability: 32.5,
          certificateProbability: 18.0,
          riskLevel: "HIGH",
          predictedCompletionDate: null,
          confidenceLevel: "HIGH",
          sufficientData: true,
          predictedAt: "2026-11-25T10:00:00",
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      riskSummary: { total: 1, high: 1, medium: 0, low: 0 },
      modelVersion: "baseline-heuristic-v1.0",
    });
    mockForecastDetail.mockResolvedValue({
      enrollmentId: 101,
      userId: 11,
      studentName: "Tran Thi B",
      studentEmail: "b@test.com",
      departmentName: "Engineering",
      courseId: 1,
      courseName: "Java Backend Mastery",
      enrolledAt: "2026-10-01T08:00:00",
      progressPercent: 25.0,
      completedLessons: 2,
      totalLessons: 8,
      remainingLessons: 6,
      totalStudySeconds: 3600,
      studyHours: 1.0,
      lastActivityAt: "2026-11-05T09:00:00",
      daysSinceLastActivity: 20,
      examStatus: "FAILED",
      overallExamScore: 4.0,
      assessmentPlanReady: true,
      examItems: [
        {
          category: "Final",
          examId: 9,
          title: "Final Exam",
          weightPercent: 100,
          score: 4.0,
        },
      ],
      completionProbability: 32.5,
      certificateProbability: 18.0,
      riskLevel: "HIGH",
      predictedCompletionDate: null,
      confidenceLevel: "HIGH",
      sufficientData: true,
      modelVersion: "baseline-heuristic-v1.0",
      factors: [
        {
          code: "ASSESSMENT_FAILED",
          label: "Exam performance",
          impact: "NEGATIVE",
          weight: 0.35,
          detail: "Course assessment grade is FAILED (4.00/10).",
        },
      ],
      history: [],
      predictedAt: "2026-11-25T10:00:00",
    });
    mockForecastAi.mockResolvedValue({
      enrollmentId: 101,
      generatedByAi: false,
      providerStatus: "FALLBACK_RULE_BASED",
      summary: "Tran Thi B is at high risk of not earning the certificate.",
      riskExplanation: "Low exam score and 20 days of inactivity reduce probability.",
      keyFactors: ["Exam performance: FAILED (4.00/10)"],
      recommendations: [
        {
          title: "Schedule exam review & retake guidance",
          description: "Recommend targeted revision before re-attempting.",
          priority: "HIGH",
          actionType: "EXAM_PREP",
        },
      ],
      generatedAt: "2026-11-25T10:00:00",
    });
  });

  it("renders issued certificates tab and switches to Certificate Forecast tab", async () => {
    renderWithQuery(<CertificateManagement />);

    expect(await screen.findByText("Nguyen Van A")).toBeInTheDocument();
    expect(
      screen.getAllByText("Java Backend Mastery").length
    ).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: /Certificate Forecast/i }));

    expect(
      await screen.findByText("AI-Powered Certificate Prediction & Early Warning")
    ).toBeInTheDocument();
    expect(await screen.findByText("Expected Certificates")).toBeInTheDocument();
    expect(await screen.findByText("At-Risk Learners")).toBeInTheDocument();
    expect(await screen.findByText("Tran Thi B")).toBeInTheDocument();

    // Switch forecast horizon to 14 days
    fireEvent.click(screen.getByRole("button", { name: "Next 14 days" }));
    await waitFor(() => {
      expect(mockForecastOverview).toHaveBeenCalledWith(14, undefined);
    });

    // Open learner prediction detail modal
    fireEvent.click(screen.getByRole("button", { name: /Inspect/i }));
    expect(
      await screen.findByText(/Tran Thi B — Prediction Detail/i)
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Schedule exam review & retake guidance/i)
    ).toBeInTheDocument();
  });
});
