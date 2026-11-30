import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import type { GoalsHabitsDashboardData, PerformanceDashboardData } from "../dashboard-api";

export function exportPerformancePdf(data: PerformanceDashboardData, language: "en" | "vi" = "en") {
  const isVi = language === "vi";
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 48;
  doc.setFontSize(16);
  doc.text(isVi ? "Bao cao Hieu suat Hoc tap" : "Learning Performance Report", 40, y);
  y += 20;
  doc.setFontSize(10);
  doc.text(`${isVi ? "Ky bao cao" : "Period"}: ${data.from} - ${data.to} (${data.zone})`, 40, y);
  y += 24;

  if (data.overview) {
    doc.setFontSize(12);
    doc.text(isVi ? "Tong quan KPI" : "Overview KPIs (Current Snapshot)", 40, y);
    y += 16;
    doc.setFontSize(10);
    const lines = isVi
      ? [
          `Tong khoa da dang ky: ${data.overview.enrolled}`,
          `Da hoan thanh: ${data.overview.completed}`,
          `Dang hoc: ${data.overview.inProgress}`,
          `Chua bat dau: ${data.overview.notStarted}`,
          `Ty le hoan thanh: ${data.overview.completionRate != null ? data.overview.completionRate.toFixed(1) + "%" : "—"}`,
          `Tien do trung binh: ${data.overview.averageProgress != null ? data.overview.averageProgress.toFixed(1) + "%" : "—"}`,
        ]
      : [
          `Total Enrolled: ${data.overview.enrolled}`,
          `Completed: ${data.overview.completed}`,
          `In Progress: ${data.overview.inProgress}`,
          `Not Started: ${data.overview.notStarted}`,
          `Completion Rate: ${data.overview.completionRate != null ? data.overview.completionRate.toFixed(1) + "%" : "—"}`,
          `Average Progress: ${data.overview.averageProgress != null ? data.overview.averageProgress.toFixed(1) + "%" : "—"}`,
        ];
    for (const line of lines) {
      doc.text(line, 48, y);
      y += 14;
    }
    y += 10;
  }

  if (data.courses && data.courses.length > 0) {
    doc.setFontSize(12);
    doc.text(isVi ? "Tien do Khoa hoc" : "Course Progress", 40, y);
    y += 16;
    doc.setFontSize(9);
    for (const c of data.courses.slice(0, 25)) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      doc.text(`${c.name} — ${c.status} (${c.percent != null ? c.percent + "%" : "—"})`, 48, y);
      y += 14;
    }
  }
  doc.save(`learning-performance-${data.from}-to-${data.to}.pdf`);
}

export function exportPerformanceExcel(data: PerformanceDashboardData, language: "en" | "vi" = "en") {
  const isVi = language === "vi";
  const wb = XLSX.utils.book_new();
  if (data.overview) {
    const kpiSheet = XLSX.utils.json_to_sheet([
      isVi
        ? {
            "Từ ngày": data.from,
            "Đến ngày": data.to,
            "Múi giờ": data.zone,
            "Đã đăng ký": data.overview.enrolled,
            "Hoàn thành": data.overview.completed,
            "Đang học": data.overview.inProgress,
            "Chưa bắt đầu": data.overview.notStarted,
            "Tỷ lệ hoàn thành (%)": data.overview.completionRate ?? "",
            "Tiến độ TB (%)": data.overview.averageProgress ?? "",
          }
        : {
            From: data.from,
            To: data.to,
            Zone: data.zone,
            Enrolled: data.overview.enrolled,
            Completed: data.overview.completed,
            InProgress: data.overview.inProgress,
            NotStarted: data.overview.notStarted,
            CompletionRatePercent: data.overview.completionRate ?? "",
            AverageProgressPercent: data.overview.averageProgress ?? "",
          },
    ]);
    XLSX.utils.book_append_sheet(wb, kpiSheet, "KPI Overview");
  }
  if (data.courses) {
    const courseSheet = XLSX.utils.json_to_sheet(
      data.courses.map((c) =>
        isVi
          ? {
              "Mã khóa học": c.id,
              "Tên khóa học": c.name,
              "Trạng thái": c.status,
              "Tiến độ (%)": c.percent ?? "",
              "Bài đã học": c.completedLessons ?? "",
              "Tổng số bài": c.totalLessons ?? "",
            }
          : {
              CourseId: c.id,
              CourseName: c.name,
              Status: c.status,
              ProgressPercent: c.percent ?? "",
              CompletedLessons: c.completedLessons ?? "",
              TotalLessons: c.totalLessons ?? "",
            },
      ),
    );
    XLSX.utils.book_append_sheet(wb, courseSheet, "Detailed Breakdown");
  }
  XLSX.writeFile(wb, `learning-performance-${data.from}-to-${data.to}.xlsx`);
}

export function exportGoalsHabitsPdf(data: GoalsHabitsDashboardData, language: "en" | "vi" = "en") {
  const isVi = language === "vi";
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 48;
  doc.setFontSize(16);
  doc.text(isVi ? "Bao cao Muc tieu & Thoi quen Hoc tap" : "Goals & Habits Report", 40, y);
  y += 20;
  doc.setFontSize(10);
  doc.text(`${isVi ? "Ky bao cao" : "Period"}: ${data.from} - ${data.to} (${data.zone})`, 40, y);
  y += 24;

  if (data.study) {
    doc.setFontSize(12);
    doc.text(isVi ? "Tong quan Thoi gian Hoc" : "Study Summary", 40, y);
    y += 16;
    doc.setFontSize(10);
    const lines = isVi
      ? [
          `Thoi gian hoc ghi nhan: ${Math.round(data.study.actualSeconds / 60)} phut`,
          `Thoi gian du kien: ${data.study.plannedSeconds != null ? Math.round(data.study.plannedSeconds / 60) + " phut" : "—"}`,
          `Ty le dat muc tieu: ${data.study.achievement != null ? data.study.achievement.toFixed(1) + "%" : "—"}`,
          `So ngay hoat dong: ${data.study.activeDays}`,
          `Chuoi hien tai: ${data.study.currentStreak} ngay`,
          `Chuoi dai nhat: ${data.study.longestStreak} ngay`,
        ]
      : [
          `Recorded Study Time: ${Math.round(data.study.actualSeconds / 60)} min`,
          `Planned Study Time: ${data.study.plannedSeconds != null ? Math.round(data.study.plannedSeconds / 60) + " min" : "—"}`,
          `Goal Achievement: ${data.study.achievement != null ? data.study.achievement.toFixed(1) + "%" : "—"}`,
          `Active Days: ${data.study.activeDays}`,
          `Current Streak: ${data.study.currentStreak} days`,
          `Longest Streak: ${data.study.longestStreak} days`,
        ];
    for (const line of lines) {
      doc.text(line, 48, y);
      y += 14;
    }
  }
  doc.save(`goals-habits-${data.from}-to-${data.to}.pdf`);
}

export function exportGoalsHabitsExcel(data: GoalsHabitsDashboardData, language: "en" | "vi" = "en") {
  const isVi = language === "vi";
  const wb = XLSX.utils.book_new();
  if (data.study) {
    const summarySheet = XLSX.utils.json_to_sheet([
      isVi
        ? {
            "Từ ngày": data.from,
            "Đến ngày": data.to,
            "Múi giờ": data.zone,
            "Thời gian học (phút)": Math.round(data.study.actualSeconds / 60),
            "Kế hoạch (phút)": data.study.plannedSeconds != null ? Math.round(data.study.plannedSeconds / 60) : "",
            "Đạt mục tiêu (%)": data.study.achievement ?? "",
            "Số ngày hoạt động": data.study.activeDays,
            "Chuỗi hiện tại": data.study.currentStreak,
            "Chuỗi dài nhất": data.study.longestStreak,
          }
        : {
            From: data.from,
            To: data.to,
            Zone: data.zone,
            ActualMinutes: Math.round(data.study.actualSeconds / 60),
            PlannedMinutes: data.study.plannedSeconds != null ? Math.round(data.study.plannedSeconds / 60) : "",
            AchievementPercent: data.study.achievement ?? "",
            ActiveDays: data.study.activeDays,
            CurrentStreak: data.study.currentStreak,
            LongestStreak: data.study.longestStreak,
          },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "KPI Overview");

    const dailySheet = XLSX.utils.json_to_sheet(
      data.study.days.map((d) =>
        isVi
          ? {
              "Ngày": d.date,
              "Tổng phút học": Math.round(d.seconds / 60),
              "Phút tự ghi nhận": Math.round(d.selfReportedSeconds / 60),
              "Hoạt động": d.active ? "Có" : "Không",
            }
          : {
              Date: d.date,
              TotalMinutes: Math.round(d.seconds / 60),
              ManualMinutes: Math.round(d.selfReportedSeconds / 60),
              Active: d.active ? "Yes" : "No",
            },
      ),
    );
    XLSX.utils.book_append_sheet(wb, dailySheet, "Detailed Breakdown");
  }
  XLSX.writeFile(wb, `goals-habits-${data.from}-to-${data.to}.xlsx`);
}
