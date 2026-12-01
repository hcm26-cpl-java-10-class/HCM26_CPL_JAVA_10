import { beforeEach, describe, expect, it } from "vitest";
import type { TopicItem, TopicSyllabusDto } from "@/types/features/content";
import { purgeLegacyMockStorage, resolveTopicSyllabusPackage } from "./topicSyllabusData";

const sampleTopic: TopicItem = {
  id: 3,
  code: "DATABASE_SQL",
  version: "1.0",
  name: "Relational Database Design & Optimization",
  technicalGroup: "Database",
  durationHours: 32,
  totalSessions: 0,
  isActive: true,
};

describe("topicSyllabusData synchronization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("ignores legacy localStorage syllabus data and honors empty backend syllabus state", () => {
    localStorage.setItem(
      "fams_custom_syllabus_DATABASE_SQL",
      JSON.stringify([{ id: 1, title: "Old Unit", sessions: [{ session: 1, durationHours: 4 }] }])
    );

    const emptyServerSyllabus: TopicSyllabusDto = {
      subjectId: 3,
      passScore: ">= 6.0 / 10",
      chapters: [],
      meta: null,
      assessmentScheme: null,
    };

    const resolved = resolveTopicSyllabusPackage(sampleTopic, emptyServerSyllabus);

    expect(resolved.totalSessions).toBe(0);
    expect(resolved.chapters).toEqual([]);
    expect(resolved.timeAllocation.total).toBe(0);
  });

  it("purges legacy syllabus, assessment, and pass score keys from localStorage", () => {
    localStorage.setItem("fams_custom_syllabus_3", "[]");
    localStorage.setItem("fams_custom_syllabus_DATABASE_SQL", "[]");
    localStorage.setItem("fams_custom_assessment_3", "[]");
    localStorage.setItem("fams_custom_pass_score_DATABASE_SQL", ">= 7.0");
    localStorage.setItem("unrelated_app_key", "keep-me");

    purgeLegacyMockStorage();

    expect(localStorage.getItem("fams_custom_syllabus_3")).toBeNull();
    expect(localStorage.getItem("fams_custom_syllabus_DATABASE_SQL")).toBeNull();
    expect(localStorage.getItem("fams_custom_assessment_3")).toBeNull();
    expect(localStorage.getItem("fams_custom_pass_score_DATABASE_SQL")).toBeNull();
    expect(localStorage.getItem("unrelated_app_key")).toBe("keep-me");
  });

  it("computes accurate totals directly from persisted backend chapters", () => {
    const serverSyllabus: TopicSyllabusDto = {
      subjectId: 3,
      passScore: ">= 6.0 / 10",
      chapters: [
        {
          id: 1,
          title: "1. Basics",
          sessions: [
            {
              session: 1,
              content: "Intro",
              objectives: "Understand SQL foundations",
              deliveryType: "Concept/Lecture",
              sessionTime: "Morning",
              duration: "2.5h",
              durationHours: 2.5,
              trainingFormat: "Offline",
              materials: "",
            },
          ],
        },
      ],
    };

    const resolved = resolveTopicSyllabusPackage(sampleTopic, serverSyllabus);

    expect(resolved.totalSessions).toBe(1);
    expect(resolved.timeAllocation.total).toBe(2.5);
  });
});
