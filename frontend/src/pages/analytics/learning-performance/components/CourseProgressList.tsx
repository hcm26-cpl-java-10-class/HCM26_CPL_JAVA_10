import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ExternalLink, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { LearningPerformanceData } from "../types";

interface CourseProgressListProps {
  courses: LearningPerformanceData["courses"];
}

type StatusFilter = "All" | "Completed" | "In Progress" | "Not Started";

export const CourseProgressList: React.FC<CourseProgressListProps> = ({ courses }) => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");

  const filteredCourses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesQuery = !query || course.name.toLowerCase().includes(query);
      const matchesStatus = statusFilter === "All" || course.completionStatus === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [courses, search, statusFilter]);

  const getCompletionBadgeClass = (status: "Completed" | "In Progress" | "Not Started") => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
      case "In Progress":
        return "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60";
      default:
        return "bg-gray-100 text-gray-600 border-gray-200 dark:bg-zinc-800 dark:text-gray-400 dark:border-zinc-700";
    }
  };

  const getEnrollmentBadgeClass = (status: "Active" | "Completed" | "Expired") => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300";
      case "Active":
        return "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300";
      default:
        return "bg-gray-100 text-gray-600 border-gray-200 dark:bg-zinc-800 dark:text-gray-400";
    }
  };

  const getProgressBarClass = (status: "Completed" | "In Progress" | "Not Started") => {
    switch (status) {
      case "Completed":
        return "bg-emerald-500";
      case "In Progress":
        return "bg-blue-600";
      default:
        return "bg-gray-400";
    }
  };

  return (
    <section
      aria-label="Individual Course Progress"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border shadow-xs overflow-hidden"
    >
      {/* Header + Search / Filter */}
      <div className="p-5 border-b border-gray-100 dark:border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Individual Course Progress
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Detailed completion status for each enrolled course.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="size-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search course..."
              className="pl-9 h-8 text-xs w-full sm:w-56"
            />
          </div>

          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-zinc-900 p-0.5">
            {(["All", "Completed", "In Progress", "Not Started"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  statusFilter === status
                    ? "bg-white dark:bg-zinc-800 text-gray-900 dark:text-gray-100 shadow-xs"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50/80 dark:bg-zinc-900/50 text-xs uppercase text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-border">
            <tr>
              <th className="px-5 py-3 font-semibold">Course Name</th>
              <th className="px-4 py-3 font-semibold">Enrollment Status</th>
              <th className="px-4 py-3 font-semibold">Completion Status</th>
              <th className="px-4 py-3 font-semibold min-w-[180px]">Progress</th>
              <th className="px-5 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-border">
            {filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  No courses match your current search or filter.
                </td>
              </tr>
            ) : (
              filteredCourses.map((course) => (
                <tr
                  key={course.id}
                  className="hover:bg-gray-50/60 dark:hover:bg-zinc-900/30 transition-colors"
                >
                  <td className="px-5 py-3.5 font-medium text-gray-900 dark:text-gray-100">
                    {course.name}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant="outline" className={getEnrollmentBadgeClass(course.enrollmentStatus)}>
                      {course.enrollmentStatus}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant="outline" className={getCompletionBadgeClass(course.completionStatus)}>
                      {course.completionStatus}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2 bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${getProgressBarClass(
                            course.completionStatus
                          )}`}
                          style={{ width: `${course.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 w-9 text-right">
                        {course.progress}%
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {course.hasAccess ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/courses/${course.id}`)}
                        className="h-7 text-xs cursor-pointer"
                      >
                        View Details
                        <ExternalLink className="size-3 ml-1.5" />
                      </Button>
                    ) : (
                      <span
                        title="You do not have permission to view this course"
                        className="inline-block"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="h-7 text-xs opacity-50 cursor-not-allowed"
                        >
                          <Lock className="size-3 mr-1" />
                          View Details
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
