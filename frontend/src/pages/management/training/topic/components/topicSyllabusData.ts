import type {
  TopicAssessmentItem,
  SessionShift,
  SyllabusDocumentMeta,
  TopicChapter,
  TopicItem,
  TopicSession,
  TopicSyllabusDto,
} from "@/types/features/content";

export type AssessmentItem = TopicAssessmentItem;
export type {
  TopicAssessmentItem,
  SessionShift,
  SyllabusDocumentMeta,
  TopicChapter,
  TopicSession,
  TopicSyllabusDto,
};

export const DEFAULT_ASSESSMENT_SCHEME: AssessmentItem[] = [
  {
    category: "Class Participation & Attendance",
    count: 1,
    method: "Daily attendance roll-call, seminar discussion & active engagement",
    passingScore: ">= 80%",
    weight: "10%",
    weightedNumber: 10,
    notes: "Daily attendance roll-call",
  },
  {
    category: "Hands-on Assignments & Lab Exercises",
    count: 2,
    method: "Evaluation of practical lab problems, code cleanlines & Git commit history",
    passingScore: ">= 6.0 / 10",
    weight: "40%",
    weightedNumber: 40,
    notes: "Practical assignments",
  },
  {
    category: "Final Practical Examination",
    count: 1,
    method: "Comprehensive capstone coding exam covering core competencies",
    passingScore: ">= 6.0 / 10",
    weight: "35%",
    weightedNumber: 35,
    notes: "Final practice test",
  },
  {
    category: "Final Knowledge Quiz",
    count: 1,
    method: "Multiple-choice online assessment on key concepts & best practices",
    passingScore: ">= 6.0 / 10",
    weight: "15%",
    weightedNumber: 15,
    notes: "Final theory test",
  },
];

export interface TopicSyllabusPackage {
  meta?: SyllabusDocumentMeta;
  chapters: TopicChapter[];
  totalSessions: number;
  totalMins?: number;
  timeAllocation: {
    lab: number;
    lecture: number;
    exam: number;
    total: number;
  };
  assessmentScheme: AssessmentItem[];
}

// Storage key prefix for custom saved syllabi per topic
const STORAGE_PREFIX = "fams_custom_syllabus_";
const STORAGE_ASSESSMENT_PREFIX = "fams_custom_assessment_";
const STORAGE_PASS_SCORE_PREFIX = "fams_custom_pass_score_";

// Backend subject_syllabuses is the single source of truth; clear legacy browser localStorage caches
export function purgeLegacyMockStorage(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith(STORAGE_PREFIX) ||
          key.startsWith(STORAGE_ASSESSMENT_PREFIX) ||
          key.startsWith(STORAGE_PASS_SCORE_PREFIX))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => {
      localStorage.removeItem(k);
    });
  } catch {
    // Ignore if localStorage is unavailable
  }
}

// Execute purge immediately on bundle load
purgeLegacyMockStorage();

export function getCustomTopicSyllabus(_topicId: number | string): TopicChapter[] | null {
  void _topicId;
  return null;
}

export function hasCustomTopicSyllabus(_topicId: number | string): boolean {
  void _topicId;
  return false;
}

export function getCustomAssessmentScheme(_topicId: number | string): AssessmentItem[] | null {
  void _topicId;
  return null;
}

export function saveCustomAssessmentScheme(
  topicId: number | string,
  _items: AssessmentItem[],
  _passScore?: string,
  topicCode?: string
): void {
  void _items;
  void _passScore;
  resetCustomAssessmentScheme(topicId, topicCode);
}

export function getCustomPassScore(_topicId: number | string): string {
  void _topicId;
  return ">= 6.0 / 10";
}

export function resetCustomAssessmentScheme(topicId: number | string, topicCode?: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    localStorage.removeItem(`${STORAGE_ASSESSMENT_PREFIX}${topicId}`);
    localStorage.removeItem(`${STORAGE_PASS_SCORE_PREFIX}${topicId}`);
    if (topicCode) {
      localStorage.removeItem(`${STORAGE_ASSESSMENT_PREFIX}${topicCode}`);
      localStorage.removeItem(`${STORAGE_PASS_SCORE_PREFIX}${topicCode}`);
    }
  } catch {
    // Ignore if localStorage is unavailable
  }
}

export function saveTopicSyllabusPackage(
  topicId: number | string,
  chapters: TopicChapter[],
  topic: TopicItem
): TopicSyllabusPackage {
  resetTopicSyllabusPackage(topicId, topic.code);
  return calculateSyllabusPackage(chapters, topic);
}

export function resetTopicSyllabusPackage(topicId: number | string, topicCode?: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    localStorage.removeItem(`${STORAGE_PREFIX}${topicId}`);
    if (topicCode) {
      localStorage.removeItem(`${STORAGE_PREFIX}${topicCode}`);
    }
  } catch {
    // Ignore if localStorage is unavailable
  }
}

// Helper to compute metrics, time allocations and assessment scheme for any chapters list
export function calculateSyllabusPackage(
  chapters: TopicChapter[],
  topic: TopicItem,
  overrideScheme?: AssessmentItem[],
  meta?: SyllabusDocumentMeta | null
): TopicSyllabusPackage {
  // Check if custom assessment scheme exists in storage
  const savedScheme = overrideScheme ||
    (topic.id ? getCustomAssessmentScheme(topic.id) : null) ||
    (topic.code ? getCustomAssessmentScheme(topic.code) : null);

  if (!chapters || chapters.length === 0) {
    return {
      meta: meta || undefined,
      chapters: [],
      totalSessions: 0,
      timeAllocation: {
        lab: 0,
        lecture: 0,
        exam: 0,
        total: 0,
      },
      assessmentScheme: savedScheme && savedScheme.length > 0 ? savedScheme : DEFAULT_ASSESSMENT_SCHEME,
    };
  }

  let totalSessions = 0;
  let labHours = 0;
  let lectureHours = 0;
  let examHours = 0;

  for (const ch of chapters) {
    for (const sess of ch.sessions || []) {
      totalSessions += 1;
      const h = sess.durationHours || 0;
      if (sess.deliveryType === "Assignment/Lab" || sess.deliveryType === "Seminar/Workshop") {
        labHours += h;
      } else if (sess.deliveryType === "Exam" || sess.deliveryType === "Test/Quiz") {
        examHours += h;
      } else {
        lectureHours += h;
      }
    }
  }

  const roundHours = (h: number) => Math.round(h * 10) / 10;
  labHours = roundHours(labHours);
  lectureHours = roundHours(lectureHours);
  examHours = roundHours(examHours);
  const totalCalculated = roundHours(labHours + lectureHours + examHours);
  const targetDuration = topic.durationHours || totalCalculated;

  let assessmentScheme: AssessmentItem[];
  if (savedScheme && savedScheme.length > 0) {
    assessmentScheme = savedScheme;
  } else {
    // Derive realistic assessment items from chapters
    const hasExam = examHours > 0;
    assessmentScheme = [
      {
        category: "Class Participation & Attendance",
        count: 1,
        method: "Daily attendance roll-call, seminar discussion & active engagement",
        passingScore: ">= 80%",
        weight: "10%",
        weightedNumber: 10,
        notes: "Daily attendance roll-call",
      },
      {
        category: "Hands-on Assignments & Lab Exercises",
        count: 2,
        method: "Evaluation of practical lab problems, code cleanlines & Git commit history",
        passingScore: ">= 6.0 / 10",
        weight: hasExam ? "40%" : "50%",
        weightedNumber: hasExam ? 40 : 50,
        notes: "Practical assignments",
      },
    ];

    if (hasExam) {
      assessmentScheme.push(
        {
          category: "Final Practical Examination",
          count: 1,
          method: "Comprehensive capstone coding exam covering core competencies",
          passingScore: ">= 6.0 / 10",
          weight: "35%",
          weightedNumber: 35,
          notes: "Final practice test",
        },
        {
          category: "Final Knowledge Quiz",
          count: 1,
          method: "Multiple-choice online assessment on key concepts & best practices",
          passingScore: ">= 6.0 / 10",
          weight: "15%",
          weightedNumber: 15,
          notes: "Final theory test",
        }
      );
    } else {
      assessmentScheme.push({
        category: "Capstone Mini-Project",
        count: 1,
        method: "End-of-module functional prototype review & presentation",
        passingScore: ">= 6.0 / 10",
        weight: "40%",
        weightedNumber: 40,
        notes: "Final capstone project",
      });
    }
  }

  return {
    meta: meta || undefined,
    chapters,
    totalSessions,
    totalMins: Math.round(totalCalculated * 60),
    timeAllocation: {
      lab: labHours,
      lecture: lectureHours,
      exam: examHours,
      total: totalCalculated > 0 ? totalCalculated : targetDuration,
    },
    assessmentScheme,
  };
}

export const DEFAULT_PASS_SCORE = ">= 6.0 / 10";

export function hasPersistedSyllabusData(serverSyllabus?: TopicSyllabusDto | null): boolean {
  if (!serverSyllabus) return false;
  const hasChapters = Array.isArray(serverSyllabus.chapters) && serverSyllabus.chapters.length > 0;
  const hasScheme =
    Array.isArray(serverSyllabus.assessmentScheme) && serverSyllabus.assessmentScheme.length > 0;
  const hasMeta = Boolean(serverSyllabus.meta && Object.keys(serverSyllabus.meta).length > 0);
  const hasCustomPass =
    Boolean(serverSyllabus.passScore && serverSyllabus.passScore !== DEFAULT_PASS_SCORE);
  return hasChapters || hasScheme || hasMeta || hasCustomPass;
}

export function resolveTopicSyllabusPackage(
  topic: TopicItem,
  serverSyllabus?: TopicSyllabusDto | null
): TopicSyllabusPackage & { passScore: string; hasCustomScheme: boolean } {
  const hasServerScheme = Boolean(
    serverSyllabus?.assessmentScheme && serverSyllabus.assessmentScheme.length > 0
  );
  const schemeOverride = hasServerScheme
    ? serverSyllabus?.assessmentScheme ?? undefined
    : undefined;
  const chapters = serverSyllabus?.chapters || [];
  const pkg = calculateSyllabusPackage(chapters, topic, schemeOverride, serverSyllabus?.meta);
  return {
    ...pkg,
    passScore: serverSyllabus?.passScore || DEFAULT_PASS_SCORE,
    hasCustomScheme: hasServerScheme,
  };
}

// 2. Blueprint generator: deprecated, returns empty list so no synthetic mock data is created automatically
export function generateTemplateChapters(_topic: TopicItem): TopicChapter[] {
  void _topic;
  return [];
}

// 3. Fallback resolver when server syllabus is unavailable: returns empty state (never stale localStorage)
export function getTopicSyllabusPackage(_topic: TopicItem): TopicSyllabusPackage {
  void _topic;
  return {
    chapters: [],
    totalSessions: 0,
    timeAllocation: {
      lab: 0,
      lecture: 0,
      exam: 0,
      total: 0,
    },
    assessmentScheme: DEFAULT_ASSESSMENT_SCHEME,
  };
}
