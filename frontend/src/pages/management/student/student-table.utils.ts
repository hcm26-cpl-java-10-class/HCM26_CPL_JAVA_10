import type { StudentDTO, UserDTO } from "@/types";

export type StudentSegment = "department" | "trainingClass" | "status" | "registrationMonth" | "tenure";

export type StudentSearchResult = {
  students: StudentDTO[];
  explanation: string[];
};

export type UserStudentRecord = {
  id?: number;
  email?: string;
  gender?: string;
  accountStatus?: string;
  status?: string;
  isActive?: boolean;
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();

export function mergeUsersAndStudents(users: UserDTO[], students: StudentDTO[]): UserStudentRecord[] {
  const records = new Map<string, UserStudentRecord>();
  const keyFor = (record: { id?: number; email?: string }, kind: string, index: number) => {
    if (record.id != null) return `id:${record.id}`;
    const email = record.email?.trim().toLowerCase();
    return email ? `email:${email}` : `${kind}:${index}`;
  };

  users.forEach((user, index) => {
    records.set(keyFor(user, "user", index), {
      id: user.id,
      email: user.email,
      gender: user.gender,
      accountStatus: user.status,
      isActive: user.isActive,
    });
  });

  students.forEach((student, index) => {
    const key = keyFor(student, "student", index);
    const user = records.get(key);
    records.set(key, {
      id: student.id ?? user?.id,
      email: student.email ?? user?.email,
      gender: student.gender ?? user?.gender,
      accountStatus: student.accountStatus ?? user?.accountStatus,
      status: student.status ?? user?.status,
      isActive: student.isActive ?? user?.isActive,
    });
  });

  return [...records.values()];
}

const studentStatus = (student: StudentDTO) => {
  const accountStatus = (student.accountStatus ?? "").toUpperCase();
  if (accountStatus === "LOCKED") return "Locked";
  if (accountStatus === "INACTIVE") return "Inactive";
  if (accountStatus === "ACTIVE") return "Active";

  const status = (student.status ?? "").toUpperCase();
  if (status === "GRADUATED") return "Graduated";
  if (status === "INACTIVE" || student.isActive === false) return "Inactive";
  if (status === "ACTIVE" || student.isActive === true) return "Active";
  return "Other";
};

const getDepartmentNames = (student: StudentDTO) => student.departmentNames?.filter(Boolean) ?? [];

const getClassNames = (student: StudentDTO) =>
  student.trainingClass?.split(",").map((name) => name.trim()).filter(Boolean) ?? [];

const matchesCurrentMonth = (date: string | undefined, now: Date) => {
  if (!date) return false;
  const parsedDate = new Date(date);
  return !Number.isNaN(parsedDate.getTime())
    && parsedDate.getFullYear() === now.getFullYear()
    && parsedDate.getMonth() === now.getMonth();
};

export function searchStudentsSafely(
  students: StudentDTO[],
  query: string,
  now = new Date(),
): StudentSearchResult {
  const normalizedQuery = normalize(query);
  const explanation: string[] = [];
  let status: string | undefined;
  let department: string | undefined;
  let trainingClass: string | undefined;
  let createdThisMonth = false;

  if (/\b(locked|bi khoa)\b/.test(normalizedQuery)) {
    status = "Locked";
  } else if (/\b(graduated|tot nghiep)\b/.test(normalizedQuery)) {
    status = "Graduated";
  } else if (/\b(inactive|ngung hoat dong|khong hoat dong)\b/.test(normalizedQuery)) {
    status = "Inactive";
  } else if (/\b(active|dang hoat dong|hoat dong)\b/.test(normalizedQuery)) {
    status = "Active";
  }
  if (status) explanation.push(`Trạng thái: ${status}`);

  const knownDepartments = [...new Set(students.flatMap(getDepartmentNames))]
    .sort((left, right) => right.length - left.length);
  department = knownDepartments.find((name) => normalizedQuery.includes(normalize(name)));

  if (!department && /\b(khoa|department|faculty)\b/.test(normalizedQuery)) {
    const departmentMatch = normalizedQuery.match(/\b(?:khoa|department|faculty)\s+(?:la\s+)?([a-z0-9][a-z0-9_-]*)/);
    department = departmentMatch?.[1]?.trim();
  }
  if (department) explanation.push(`Khoa: ${department}`);

  const knownClasses = [...new Set(students.flatMap(getClassNames))]
    .sort((left, right) => right.length - left.length);
  trainingClass = knownClasses.find((name) => normalizedQuery.includes(normalize(name)));

  if (!trainingClass) {
    const classMatch = normalizedQuery.match(/(?:training\s+class|class|lop)\s+([a-z0-9-]+)/);
    trainingClass = classMatch?.[1];
  }
  if (trainingClass) explanation.push(`Training Class: ${trainingClass}`);

  createdThisMonth = /\b(this month|thang nay|trong thang nay)\b/.test(normalizedQuery);
  if (createdThisMonth) explanation.push("Ngày tạo: trong tháng này");

  const hasStructuredFilter = explanation.length > 0;
  const freeText = hasStructuredFilter
    ? ""
    : normalizedQuery
      .replace(/\b(tim|find|show|list|students?|sinh vien|please|toi|cho)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const result = students.filter((student) => {
    if (status && studentStatus(student) !== status) return false;
    if (department && !getDepartmentNames(student).some((name) => normalize(name).includes(normalize(department)))) return false;
    if (trainingClass && !getClassNames(student).some((name) => normalize(name).includes(normalize(trainingClass)))) return false;
    if (createdThisMonth && !matchesCurrentMonth(student.createdAt, now)) return false;
    if (freeText) {
      const searchableFields = [
        student.studentCode,
        student.firstName,
        student.lastName,
        student.email,
        student.trainingClass,
        ...getDepartmentNames(student),
      ];
      return searchableFields.some((field) => field && normalize(field).includes(freeText));
    }
    return true;
  });

  if (freeText) explanation.push(`Tìm kiếm văn bản: ${freeText}`);
  return { students: result, explanation };
}

export function getStudentSegmentLabel(student: StudentDTO, segment: StudentSegment, now = new Date()): string[] {
  switch (segment) {
    case "department":
      return getDepartmentNames(student).length ? getDepartmentNames(student) : ["Chưa phân khoa"];
    case "trainingClass":
      return getClassNames(student).length ? getClassNames(student) : ["Chưa xếp lớp"];
    case "status":
      return [studentStatus(student)];
    case "registrationMonth": {
      if (!student.createdAt) return ["Không rõ ngày tạo"];
      const date = new Date(student.createdAt);
      return Number.isNaN(date.getTime())
        ? ["Không rõ ngày tạo"]
        : [date.toLocaleDateString("en-CA", { year: "numeric", month: "2-digit" })];
    }
    case "tenure": {
      if (!student.createdAt) return ["Không rõ ngày tạo"];
      const createdAt = new Date(student.createdAt);
      if (Number.isNaN(createdAt.getTime())) return ["Không rõ ngày tạo"];
      const ageInDays = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
      return [ageInDays <= 90 ? "Sinh viên mới (≤ 90 ngày)" : "Sinh viên cũ (> 90 ngày)"];
    }
  }
}
