import { describe, expect, it } from "vitest";
import type { StudentDTO, UserDTO } from "@/types";
import { getStudentSegmentLabel, mergeUsersAndStudents, searchStudentsSafely } from "./student-table.utils";

const now = new Date("2026-11-28T12:00:00");
const students: StudentDTO[] = [
  {
    id: 1,
    studentCode: "S001",
    firstName: "An",
    email: "an@example.com",
    status: "ACTIVE",
    departmentNames: ["IT"],
    trainingClass: "SE1801",
    createdAt: "2026-11-02T00:00:00",
  },
  {
    id: 2,
    studentCode: "S002",
    firstName: "Binh",
    email: "binh@example.com",
    status: "INACTIVE",
    departmentNames: ["Business"],
    trainingClass: "BA1701",
    createdAt: "2026-08-02T00:00:00",
  },
  {
    id: 3,
    studentCode: "S003",
    firstName: "Chi",
    email: "chi@example.com",
    status: "ACTIVE",
    accountStatus: "LOCKED",
  },
];

describe("student table smart search", () => {
  it("combines status, department, training class and current-month filters", () => {
    const result = searchStudentsSafely(
      students,
      "Tìm sinh viên thuộc khoa IT đang Active Training Class SE1801 được tạo trong tháng này",
      now,
    );

    expect(result.students.map((student) => student.id)).toEqual([1]);
    expect(result.explanation).toEqual([
      "Trạng thái: Active",
      "Khoa: IT",
      "Training Class: SE1801",
      "Ngày tạo: trong tháng này",
    ]);
  });

  it("does not mistake inactive students for active students", () => {
    expect(searchStudentsSafely(students, "inactive", now).students.map((student) => student.id)).toEqual([2]);
    expect(searchStudentsSafely(students, "đang hoạt động", now).students.map((student) => student.id)).toEqual([1]);
    expect(searchStudentsSafely(students, "locked", now).students.map((student) => student.id)).toEqual([3]);
  });

  it("segments students by registration recency", () => {
    expect(getStudentSegmentLabel(students[0], "tenure", now)).toEqual(["Sinh viên mới (≤ 90 ngày)"]);
    expect(getStudentSegmentLabel(students[1], "tenure", now)).toEqual(["Sinh viên cũ (> 90 ngày)"]);
  });
});

describe("combined user and student analytics", () => {
  it("counts inherited student accounts once and prefers student account details", () => {
    const users: UserDTO[] = [
      { id: 1, email: "an@example.com", gender: "FEMALE", status: "ACTIVE" },
      { id: 2, email: "binh@example.com", gender: "MALE", status: "LOCKED" },
    ];
    const studentRecords: StudentDTO[] = [
      { id: 1, email: "an@example.com", gender: "FEMALE", accountStatus: "INACTIVE", status: "ACTIVE" },
    ];

    const combined = mergeUsersAndStudents(users, studentRecords);

    expect(combined).toHaveLength(2);
    expect(combined.find((record) => record.id === 1)).toMatchObject({
      accountStatus: "INACTIVE",
      status: "ACTIVE",
    });
    expect(combined.find((record) => record.id === 2)).toMatchObject({ accountStatus: "LOCKED" });
  });
});
