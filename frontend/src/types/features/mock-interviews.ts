export type InterviewSessionStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED";
export type InterviewAvailabilityStatus = "OPEN" | "REQUESTED" | "BOOKED" | "CANCELLED";
export type InterviewBookingStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export interface InterviewAvailabilitySlot {
  id: number;
  interviewerId: number;
  interviewerName: string;
  interviewTypeId: number;
  interviewTypeName: string;
  startsAt: string;
  timeZone: string;
  durationMinutes: number;
  meetingUrl: string | null;
  status: InterviewAvailabilityStatus;
}

export interface InterviewAvailabilitySlotRequest {
  interviewerId?: number;
  interviewTypeId: number;
  startsAt: string;
  timeZone: string;
  meetingUrl: string;
}

export interface InterviewBookingRequest {
  id: number;
  availabilitySlotId: number;
  interviewId: number | null;
  studentName: string;
  interviewerName: string;
  interviewTypeId: number;
  interviewTypeName: string;
  startsAt: string;
  timeZone: string;
  meetingUrl: string | null;
  status: InterviewBookingStatus;
}

export interface InterviewActionItem {
  id: number;
  title: string;
  description: string | null;
  dueDate: string | null;
  completedAt: string | null;
  version: number;
}

export interface InterviewActionItemRequest {
  title: string;
  description: string;
  dueDate: string | null;
}

export interface InterviewReminderPreference {
  reminderHours: 0 | 1 | 24 | 48;
}

export interface InterviewCompetency {
  id: number;
  name: string;
  description: string | null;
  weight: number;
  maxScore: number;
  displayOrder: number;
}

export interface InterviewQuestion {
  id: number;
  prompt: string;
  competencyId: number | null;
  competencyName: string | null;
  displayOrder: number;
}

export interface InterviewType {
  id: number;
  version: number;
  name: string;
  description: string | null;
  durationMinutes: number;
  competencies: InterviewCompetency[];
  questions: InterviewQuestion[];
}

export interface InterviewUserOption {
  id: number;
  name: string;
  email: string;
}

export interface InterviewSession {
  id: number;
  version: number;
  interviewTypeId: number;
  interviewTypeName: string;
  studentId: number;
  studentName: string;
  interviewerId: number;
  interviewerName: string;
  startsAt: string;
  timeZone: string;
  meetingUrl: string | null;
  status: InterviewSessionStatus;
  scorecardSubmittedAt: string | null;
  feedbackPublishedAt: string | null;
}

export interface StudentInterview {
  id: number;
  interviewTypeName: string;
  interviewerName: string;
  startsAt: string;
  timeZone: string;
  meetingUrl: string | null;
  status: InterviewSessionStatus;
  feedbackPublished: boolean;
  overallFeedback: string | null;
  recommendation: string | null;
  scores: Array<{
    competencyName: string;
    score: number | null;
    weight: number;
    maxScore: number;
    feedback: string | null;
  }>;
}

export interface InterviewScorecard {
  interviewId: number;
  version: number;
  privateNotes: string | null;
  overallFeedback: string | null;
  recommendation: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  scores: Array<{
    competencyId: number;
    competencyName: string;
    score: number | null;
    weight: number;
    maxScore: number;
    feedback: string | null;
  }>;
}

export interface RecordedInterviewScorecard {
  invitationId: number;
  version: number;
  privateNotes: string | null;
  overallFeedback: string | null;
  recommendation: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  overallPercent: number | null;
  questionScores: Array<{
    questionNumber: number;
    score: number | null;
    feedback: string | null;
  }>;
  scores: Array<{
    competencyName: string;
    competencyDescription: string | null;
    score: number | null;
    weight: number;
    maxScore: number;
    feedback: string | null;
  }>;
}

export interface RecordedInterviewScorecardRequest {
  version: number;
  privateNotes: string;
  overallFeedback: string;
  recommendation: string;
  submit: boolean;
  questionScores: Array<{ questionNumber: number; score: number | null; feedback: string }>;
  scores: Array<{ competencyName: string; score: number | null; feedback: string }>;
}

export interface InterviewTypeRequest {
  version?: number;
  name: string;
  description: string;
  durationMinutes: number;
  competencies: Array<{
    name: string;
    description: string;
    weight: number;
    maxScore: number;
  }>;
  questions: Array<{
    prompt: string;
    competencyName: string | null;
  }>;
}

export interface InterviewScheduleRequest {
  interviewTypeId: number;
  studentId: number;
  interviewerId: number;
  version?: number;
  startsAt: string;
  timeZone: string;
  meetingUrl: string;
}

export interface InterviewScorecardRequest {
  version: number;
  privateNotes: string;
  overallFeedback: string;
  recommendation: string;
  submit: boolean;
  scores: Array<{
    competencyId: number;
    score: number | null;
    feedback: string;
  }>;
}
