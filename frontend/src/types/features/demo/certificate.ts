import type { BaseDTO, BaseFilter } from "@/types/common/base";

export type CertificateStatus = "ACTIVE" | "REVOKED";

export interface CertificateDTO extends BaseDTO {
  courseId?: number;
  courseName?: string;
  instructorName?: string | null;
  skills?: string[];
  userId?: number;
  userFullName?: string;
  userEmail?: string;
  verificationToken?: string;
  credentialCode?: string;
  issuedAt?: string;
  status?: CertificateStatus;
  revokedAt?: string | null;
  revokedReason?: string | null;
  revokedBy?: string | null;
}

export interface CertificateVerificationDTO {
  verificationToken?: string;
  courseName?: string;
  studentName?: string;
  issuedAt?: string;
  valid?: boolean;
  status?: CertificateStatus;
  credentialCode?: string;
  instructorName?: string | null;
  courseLevel?: string | null;
  skills?: string[];
  totalDurationMinutes?: number | null;
  revokedAt?: string | null;
  revokedReason?: string | null;
}

export interface StudentCertificateProgressItem {
  enrollmentId: number;
  courseId: number;
  courseName: string;
  instructorName?: string | null;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  examStatus: string;
  overallExamScore?: number | null;
  assessmentPlanReady: boolean;
  eligibleToIssue: boolean;
  missingRequirements: string[];
  lastAccessedAt?: string | null;
}

export interface SyncEligibleResponse {
  checkedEnrollments: number;
  newlyIssuedCount: number;
  syncedAt: string;
}

export interface CertificateFilter extends BaseFilter {
  courseId?: number;
  name?: string;
  userId?: number;
  userName?: string;
  issuedFrom?: string;
  issuedTo?: string;
  status?: CertificateStatus;
}
