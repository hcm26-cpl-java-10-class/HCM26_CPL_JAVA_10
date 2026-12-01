import api from "@/api/axios";
import type { SyllabusDetail } from "@/api/features/demo/syllabus.api";

export type CourseCandidate = {
  id: number;
  name: string;
  status: string;
  active: boolean;
  syllabusIds?: number[];
};

export type LinkedCourse = {
  primary?: boolean;
  canUnlink?: boolean;
  id: number;
  name: string;
  status: string;
  active: boolean;
};

export type SyllabusCourseUsage = {
  syllabusId: number;
  syllabusCode: string;
  syllabusName: string;
  syllabusStatus: "DRAFT" | "PUBLISHED";
  syllabusActive: boolean;
  courseCount: number;
  courses: LinkedCourse[];
};

export type CopySyllabusInput = {
  sourceId: number;
  code: string;
  name: string;
};

export type MappingPair = { topicId: number; lessonId: number };
export type MappingItem = { id: number; title: string; section: string };
export type MappingPreview = { topics: MappingItem[]; lessons: MappingItem[]; mappings: MappingPair[] };
const mappingPath = (s: number, c: number) => `/syllabuses/course-usage/${s}/courses/${c}/mapping`;
export const syllabusExtrasApi = {
  mapping: async (s: number, c: number) => (await api.get<MappingPreview>(mappingPath(s,c))).data,
  saveMapping: async (s: number, c: number, mappings: MappingPair[]) => { await api.put(mappingPath(s,c), { mappings }); },
  suggestMapping: async (s: number, c: number) => (await api.post<MappingPair[]>(`${mappingPath(s,c)}/suggest`, {}, { timeout: 120000 })).data,
  courseUsage: async (): Promise<SyllabusCourseUsage[]> =>
    (await api.get<SyllabusCourseUsage[]>("/syllabuses/course-usage")).data,

  availableCourses: async (search: string): Promise<CourseCandidate[]> =>
    (await api.get<CourseCandidate[]>("/syllabuses/course-usage/available-courses", { params: { search } })).data,

  linkCourse: async (syllabusId: number, courseId: number): Promise<void> => {
    await api.put(`/syllabuses/course-usage/${syllabusId}/courses/${courseId}`);
  },

  unlinkCourse: async (syllabusId: number, courseId: number): Promise<void> => {
    await api.delete(`/syllabuses/course-usage/${syllabusId}/courses/${courseId}`);
  },

  copyFromTemplate: async (input: CopySyllabusInput): Promise<SyllabusDetail> =>
    (await api.post<SyllabusDetail>("/syllabuses/templates/copy", input)).data,
};
