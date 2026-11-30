export type ProgramStatus = "ACTIVE" | "INACTIVE";

export interface TopicItem {
  id: number;
  code: string;
  name: string;
  version: string;
  technicalGroup?: string;
  durationHours: number;
  totalSessions?: number;
  description?: string;
  isActive: boolean;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TopicFilter {
  search?: string;
  technicalGroup?: string;
  status?: string;
  active?: boolean;
}

export interface ProgramSubjectItem {
  id?: number;
  subjectId: number;
  code: string;
  name: string;
  version: string;
  durationHours: number;
  totalSessions?: number;
  orderIndex: number;
}

export interface ProgramSubjectRequest {
  subjectId: number;
  orderIndex: number;
}

export interface TrainingProgramItem {
  id: number;
  code: string;
  name: string;
  version: string;
  region?: string;
  technicalGroup?: string;
  contentLink?: string;
  description?: string;
  status: ProgramStatus;
  isActive: boolean;
  totalDurationHours: number;
  subjects: ProgramSubjectItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface TrainingProgramRequest {
  code: string;
  name: string;
  version: string;
  region?: string;
  technicalGroup?: string;
  contentLink?: string;
  description?: string;
  status?: ProgramStatus;
  subjects: ProgramSubjectRequest[];
}

export interface ProgramImportPreviewRow {
  rowNumber: number;
  programCode: string;
  programName?: string;
  programVersion: string;
  region?: string;
  subjectCode: string;
  subjectVersion: string;
  orderIndex?: number;
  valid: boolean;
  errors: string[];
}

export interface ProgramImportPreview {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  canImport: boolean;
  rows: ProgramImportPreviewRow[];
}

export interface TopicImportPreviewRow {
  rowNumber: number;
  code: string;
  name: string;
  version: string;
  technicalGroup?: string;
  durationHours?: number;
  description?: string;
  status?: string;
  valid: boolean;
  errors: string[];
}

export interface TopicImportPreview {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  canImport: boolean;
  rows: TopicImportPreviewRow[];
}

export type SessionShift = "Morning" | "Afternoon";

export interface TopicSession {
  session: number;
  content: string;
  objectives: string;
  deliveryType:
    | "Concept/Lecture"
    | "Assignment/Lab"
    | "Exam"
    | "Guides/Review"
    | "Test/Quiz"
    | "Seminar/Workshop"
    | "Class Meeting";
  sessionTime?: SessionShift;
  duration: string;
  durationHours: number;
  durationMins?: number;
  trainingFormat: "Online" | "Offline";
  materials: string;
}

export interface TopicChapter {
  id: number;
  unitNumber?: number;
  title: string;
  sessions: TopicSession[];
}

export interface TopicAssessmentItem {
  id?: string;
  category: string;
  count?: number;
  method: string;
  passingScore: string;
  weight: string;
  weightedNumber?: number;
  notes?: string;
}

export interface SyllabusDocumentMeta {
  documentCode?: string;
  version?: string;
  effectiveDate?: string;
  trainingAudience?: string;
  courseObjectives?: string;
  topicOutline?: string;
  deliveryPrinciples?: Record<string, string>;
}

export interface TopicSyllabusDto {
  subjectId?: number;
  passScore?: string | null;
  meta?: SyllabusDocumentMeta | null;
  chapters: TopicChapter[];
  assessmentScheme?: TopicAssessmentItem[] | null;
}

export interface ProgramClassInfo {
  classId: number;
  code: string;
  name: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  plannedSize?: number | null;
  site?: string | null;
}

export interface ProgramVersionInfo {
  id: number;
  code: string;
  version: string;
  name: string;
  region?: string | null;
  status: ProgramStatus;
  subjectCount: number;
  totalDurationHours: number;
  classCount: number;
  updatedAt?: string | null;
  current: boolean;
}

export interface ProgramCompareBrief {
  id: number;
  code: string;
  name: string;
  version: string;
  status: ProgramStatus;
  subjectCount: number;
  totalDurationHours: number;
}

export interface ProgramCompareResult {
  base: ProgramCompareBrief;
  target: ProgramCompareBrief;
  metadataChanges: { field: string; from?: string | null; to?: string | null }[];
  added: { code: string; name: string; version?: string | null; durationHours?: number | null; orderIndex?: number | null }[];
  removed: { code: string; name: string; version?: string | null; durationHours?: number | null; orderIndex?: number | null }[];
  moved: { code: string; name: string; fromOrder?: number | null; toOrder?: number | null }[];
  durationChanged: { code: string; name: string; fromHours?: number | null; toHours?: number | null }[];
  versionChanged: { code: string; name: string; fromVersion?: string | null; toVersion?: string | null }[];
  summary: {
    added: number;
    removed: number;
    moved: number;
    durationChanged: number;
    versionChanged: number;
    metadataChanged: number;
    durationDeltaHours: number;
  };
}
