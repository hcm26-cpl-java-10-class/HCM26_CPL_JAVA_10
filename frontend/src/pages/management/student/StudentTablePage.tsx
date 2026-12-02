import { departmentApi } from "@/api/features/rbac/department.api";
import { userApi } from "@/api/features/rbac/user.api";
import { studentApi } from "@/api/features/rbac/student.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import type { DepartmentDTO, StudentDTO, UserDTO } from "@/types";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, Search, Sparkles, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getStudentSegmentLabel, mergeUsersAndStudents, searchStudentsSafely } from "./student-table.utils";

type ChartItem = { name: string; value: number };
type Grouping = "department" | "trainingClass" | "status" | "registrationMonth" | "tenure";

const CHART_COLORS = ["#4f8df7", "#60bd83", "#f28a55", "#9b7cf6", "#e7bb46", "#e16b85", "#42a9b5"];
const EMPTY_STUDENTS: StudentDTO[] = [];
const STATUS_COLORS: Record<string, string> = {
  Active: "#60bd83",
  Inactive: "#f28a55",
  Locked: "#e16b85",
  Graduated: "#4f8df7",
  Other: "#9ca3af",
};

async function loadStudents(): Promise<StudentDTO[]> {
  const firstPage = await studentApi.getPage({ page: 0, size: 100 });
  const students = [...firstPage.content];
  for (let page = 1; page < firstPage.totalPages; page++) {
    const result = await studentApi.getPage({ page, size: 100 });
    students.push(...result.content);
  }
  return students;
}

async function loadUsers(): Promise<UserDTO[]> {
  const firstPage = await userApi.getPage({ page: 0, size: 100 });
  const users = [...firstPage.content];
  for (let page = 1; page < firstPage.totalPages; page++) {
    const result = await userApi.getPage({ page, size: 100 });
    users.push(...result.content);
  }
  return users;
}

async function loadDepartments(): Promise<DepartmentDTO[]> {
  const firstPage = await departmentApi.getPage({ page: 0, size: 100 });
  const departments = [...firstPage.content];
  for (let page = 1; page < firstPage.totalPages; page++) {
    const result = await departmentApi.getPage({ page, size: 100 });
    departments.push(...result.content);
  }
  return departments;
}

function aggregate<T>(records: T[], labelFor: (record: T) => string[]) {
  const counts = new Map<string, number>();
  records.forEach((record) => {
    labelFor(record).forEach((label) => counts.set(label, (counts.get(label) ?? 0) + 1));
  });
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value || left.name.localeCompare(right.name));
}

function getStatus(student: StudentDTO) {
  const accountStatus = (student.accountStatus ?? "").toUpperCase();
  if (accountStatus === "LOCKED") return "Locked";
  if (accountStatus === "INACTIVE") return "Inactive";
  if (accountStatus === "ACTIVE") return "Active";

  const status = (student.status ?? "").toUpperCase();
  if (status === "GRADUATED") return "Graduated";
  if (status === "INACTIVE" || student.isActive === false) return "Inactive";
  if (status === "ACTIVE" || student.isActive === true) return "Active";
  return "Other";
}

function studentClasses(student: StudentDTO) {
  return student.trainingClass?.split(",").map((name) => name.trim()).filter(Boolean) ?? [];
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getRecentMonthlyCounts(students: StudentDTO[], now: Date): ChartItem[] {
  const counts = new Map<string, number>();
  students.forEach((student) => {
    if (!student.createdAt) return;
    const date = new Date(student.createdAt);
    if (!Number.isNaN(date.getTime())) {
      const month = getMonthKey(date);
      counts.set(month, (counts.get(month) ?? 0) + 1);
    }
  });

  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const name = getMonthKey(date);
    return { name, value: counts.get(name) ?? 0 };
  });
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="mb-3 mt-1 text-sm text-muted-foreground">{note}</p>}
      {children}
    </section>
  );
}

function PiePanel({
  title,
  data,
  note,
  colors,
}: {
  title: string;
  data: ChartItem[];
  note: string;
  colors?: Record<string, string>;
}) {
  return (
    <Panel title={title} note={note}>
      {data.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">No data available.</p>
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="72%" paddingAngle={2}>
                {data.map((item, index) => (
                  <Cell key={item.name} fill={colors?.[item.name] ?? CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => [`${value} accounts`, "Count"]} />
              <Legend verticalAlign="bottom" height={32} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

function BarPanel({ title, note, data }: { title: string; note?: string; data: ChartItem[] }) {
  return (
    <Panel title={title} note={note}>
      {data.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">No student data available.</p>
      ) : (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.slice(0, 10)} margin={{ top: 8, right: 12, left: -18, bottom: 36 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={58} tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => [`${value} students`, "Count"]} />
              <Bar dataKey="value" name="Students" fill="#4f8df7" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

function buildInsights(students: StudentDTO[], departments: ChartItem[], classes: ChartItem[], monthly: ChartItem[]) {
  const active = students.filter((student) => getStatus(student) === "Active").length;
  const inactive = students.filter((student) => getStatus(student) === "Inactive").length;
  const locked = students.filter((student) => getStatus(student) === "Locked").length;
  const latest = monthly[monthly.length - 1];
  const previous = monthly[monthly.length - 2];
  const insights: string[] = [];

  if (departments[0]) {
    insights.push(departments[0].name === "Unassigned"
      ? `${departments[0].value} user chưa được phân khoa.`
      : `Khoa ${departments[0].name} có nhiều user nhất (${departments[0].value}).`);
  }
  if (classes[0]) {
    insights.push(classes[0].name === "Unassigned"
      ? `${classes[0].value} sinh viên chưa được xếp Training Class.`
      : `Training Class ${classes[0].name} có quy mô lớn nhất (${classes[0].value}).`);
  }
  if (students.length > 0) {
    insights.push(`Active: ${active} (${Math.round(active / students.length * 100)}%); Inactive: ${inactive} (${Math.round(inactive / students.length * 100)}%); Locked: ${locked} (${Math.round(locked / students.length * 100)}%).`);
  }
  if (latest && previous) {
    const difference = latest.value - previous.value;
    insights.push(difference === 0
      ? `Số sinh viên tạo mới trong ${latest.name} không đổi so với tháng trước (${latest.value}).`
      : `Số sinh viên tạo mới trong ${latest.name} ${difference > 0 ? "tăng" : "giảm"} ${Math.abs(difference)} so với tháng trước.`);
  }
  return insights;
}

const SEGMENT_OPTIONS: { value: Grouping; label: string }[] = [
  { value: "department", label: "Theo khoa" },
  { value: "trainingClass", label: "Theo Training Class" },
  { value: "status", label: "Theo trạng thái" },
  { value: "registrationMonth", label: "Theo tháng đăng ký" },
  { value: "tenure", label: "Sinh viên mới và cũ" },
];

export default function StudentTablePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [grouping, setGrouping] = useState<Grouping>("department");
  const [now] = useState(() => new Date());
  const studentsQuery = useQuery({ queryKey: ["student-table-all"], queryFn: loadStudents });
  const usersQuery = useQuery({ queryKey: ["student-table-users"], queryFn: loadUsers });
  const departmentsQuery = useQuery({ queryKey: ["student-table-departments"], queryFn: loadDepartments });
  const students = studentsQuery.data ?? EMPTY_STUDENTS;
  const users = usersQuery.data ?? [];
  const departments = departmentsQuery.data ?? [];
  const departmentNamesById = new Map(
    departments.map((department) => [
      String(department.id),
      department.name || department.code || `Department ${department.id}`,
    ]),
  );

  const combinedRecords = mergeUsersAndStudents(users, students);
  const studentGenderData = aggregate(students, (student) => {
    const gender = (student.gender ?? "").toUpperCase();
    return [gender === "FEMALE" ? "Female" : gender === "MALE" ? "Male" : "Other"];
  });
  const combinedStatusData = aggregate(combinedRecords, (record) => {
    const accountStatus = (record.accountStatus ?? "").toUpperCase();
    if (accountStatus === "LOCKED") return ["Locked"];
    if (accountStatus === "INACTIVE") return ["Inactive"];
    if (accountStatus === "ACTIVE") return ["Active"];
    const status = (record.status ?? "").toUpperCase();
    if (status === "GRADUATED") return ["Graduated"];
    if (status === "INACTIVE" || record.isActive === false) return ["Inactive"];
    if (status === "ACTIVE" || record.isActive === true) return ["Active"];
    return ["Other"];
  });
  const departmentData = aggregate(users, (user) => {
    const names = (user.departmentIds ?? [])
      .map((id) => departmentNamesById.get(String(id)))
      .filter((name): name is string => !!name);
    return names.length ? names : ["Unassigned"];
  });
  const classData = aggregate(students, (student) =>
    studentClasses(student).length ? studentClasses(student) : ["Unassigned"]);
  const monthlyData = getRecentMonthlyCounts(students, now);
  const segmentationData = grouping === "department"
    ? departmentData
    : aggregate(students, (student) => getStudentSegmentLabel(student, grouping, now));
  const insights = buildInsights(students, departmentData, classData, monthlyData);
  const searchResult = searchStudentsSafely(students, submittedQuery, now);
  const isLoading = studentsQuery.isLoading || usersQuery.isLoading || departmentsQuery.isLoading;
  const hasError = studentsQuery.isError || usersQuery.isError || departmentsQuery.isError;
  const analyticsReady = !!studentsQuery.data && !!usersQuery.data && !!departmentsQuery.data;

  const submitSearch = () => setSubmittedQuery(query.trim());

  return (
    <MainLayout pathName={{ students: "Student Table" }}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-blue-600">STUDENT ANALYTICS</p>
            <h1 className="text-3xl font-bold">Student Table</h1>
            <p className="text-sm text-muted-foreground">Charts, segmentation and explainable AI insights from student records.</p>
          </div>
          <Button variant="outline" onClick={() => navigate("/students")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Students
          </Button>
        </header>

        {isLoading && <p role="status">Loading user and student analytics...</p>}
        {hasError && (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
            Unable to load users, departments, or students. Check USER_READ, DEPARTMENT_READ and STUDENT_READ access, then try again.
          </p>
        )}

        {analyticsReady && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <Panel title="Total users"><p className="mt-2 text-3xl font-bold">{users.length}</p></Panel>
              <Panel title="Total students"><p className="mt-2 text-3xl font-bold">{students.length}</p></Panel>
              <Panel title="Active users & students"><p className="mt-2 text-3xl font-bold">{combinedStatusData.find((item) => item.name === "Active")?.value ?? 0}</p></Panel>
              <Panel title="Departments"><p className="mt-2 text-3xl font-bold">{departmentData.filter((item) => item.name !== "Unassigned").length}</p></Panel>
              <Panel title="Training Classes"><p className="mt-2 text-3xl font-bold">{classData.filter((item) => item.name !== "Unassigned").length}</p></Panel>
            </div>

            <section className="rounded-xl border bg-card p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Bot className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="font-semibold">AI Student Smart Search</h2>
                  <p className="text-sm text-muted-foreground">Hỏi bằng ngôn ngữ tự nhiên; bộ lọc chỉ dùng các trường sinh viên được cho phép.</p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  aria-label="Ask about students"
                  className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                  placeholder="Ví dụ: Tìm sinh viên thuộc khoa IT, đang Active, lớp SE1801..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") submitSearch(); }}
                />
                <Button onClick={submitSearch}><Search className="mr-2 h-4 w-4" />Search students</Button>
              </div>
              {submittedQuery && (
                <div className="mt-4 space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Bộ lọc an toàn: {searchResult.explanation.length ? searchResult.explanation.join(" · ") : "tìm trong tên, mã, email, lớp và khoa"}.
                    {" "}{searchResult.students.length} kết quả.
                  </p>
                  {searchResult.students.length === 0 ? (
                    <p className="text-sm">Không tìm thấy sinh viên phù hợp.</p>
                  ) : (
                    <div className="max-h-80 overflow-auto rounded-md border">
                      <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="sticky top-0 bg-muted">
                          <tr><th className="p-2">Student</th><th className="p-2">Email</th><th className="p-2">Gender</th><th className="p-2">Department</th><th className="p-2">Training Class</th><th className="p-2">Account Status</th></tr>
                        </thead>
                        <tbody>
                          {searchResult.students.map((student) => (
                            <tr key={student.id} className="border-t">
                              <td className="p-2">{[student.firstName, student.lastName].filter(Boolean).join(" ") || student.studentCode || "—"}</td>
                              <td className="p-2">{student.email || "—"}</td>
                              <td className="p-2">{student.gender || "—"}</td>
                              <td className="p-2">{student.departmentNames?.join(", ") || "—"}</td>
                              <td className="p-2">{student.trainingClass || "—"}</td>
                              <td className="p-2">{student.accountStatus || student.status || (student.isActive ? "ACTIVE" : "—")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-600" />
                <h2 className="text-xl font-semibold">Student Overview</h2>
              </div>
              <p className="text-sm text-muted-foreground">Users and Students are combined by account; student accounts are counted once because Student extends User.</p>
              <div className="grid gap-4 xl:grid-cols-2">
                <PiePanel title="Students by Gender" data={studentGenderData} note="Phân bố giới tính của sinh viên." />
                <PiePanel title="Users & Students by Status" data={combinedStatusData} note="Gộp trạng thái của Users và Students theo tài khoản." colors={STATUS_COLORS} />
                <BarPanel title="Users by Department" note="Departments are counted from User.departmentIds." data={departmentData} />
                <BarPanel title="Students by Class" note="Counts students by assigned Training Class." data={classData} />
              </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <Panel title="AI Student Segmentation" note="Theo khoa tính Users và Students; các tiêu chí khác chỉ tính sinh viên.">
                <label className="mb-4 block text-sm">
                  Segment by
                  <select
                    className="ml-2 rounded-md border bg-background px-3 py-2"
                    value={grouping}
                    onChange={(event) => setGrouping(event.target.value as Grouping)}
                  >
                    {SEGMENT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                {segmentationData.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">No segments available.</p>
                ) : (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={segmentationData.slice(0, 12)} margin={{ top: 8, right: 12, left: -18, bottom: 36 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={58} tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(value) => [`${value} ${grouping === "department" ? "accounts" : "students"}`, "Count"]} />
                        <Bar dataKey="value" name={grouping === "department" ? "Accounts" : "Students"} fill="#60bd83" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Panel>

              <Panel title="AI Student Data Insights" note="Nhận xét tự động dựa trên số liệu và các biểu đồ Student Overview.">
                <div className="space-y-3">
                  {insights.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa có đủ dữ liệu để tạo nhận xét.</p>
                  ) : insights.map((insight) => (
                    <div key={insight} className="flex gap-2 rounded-lg bg-muted/60 p-3 text-sm">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <p>{insight}</p>
                    </div>
                  ))}
                </div>
              </Panel>
            </section>
          </>
        )}
      </div>
    </MainLayout>
  );
}
