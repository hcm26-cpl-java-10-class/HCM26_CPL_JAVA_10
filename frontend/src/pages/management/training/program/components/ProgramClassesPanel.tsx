import { useEffect, useState } from "react";
import { programApi } from "@/api/features/program.api";
import type { ProgramClassInfo } from "@/types/features/content";

interface ProgramClassesPanelProps {
  programId: number;
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  planning: "bg-amber-50 text-amber-700 border-amber-200",
  assigned: "bg-sky-50 text-sky-700 border-sky-200",
  completed: "bg-gray-100 text-gray-600 border-gray-200",
  closed: "bg-gray-100 text-gray-600 border-gray-200",
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB");
}

export function ProgramClassesPanel({ programId }: ProgramClassesPanelProps) {
  const [classes, setClasses] = useState<ProgramClassInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    programApi
      .getClasses(programId)
      .then((data) => {
        if (!cancelled) setClasses(data);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.response?.data?.message || "Cannot load classes");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [programId]);

  const totalTrainees = classes.reduce((acc, c) => acc + (c.plannedSize || 0), 0);

  if (loading) {
    return <div className="py-8 text-center text-sm text-gray-400">Loading classes...</div>;
  }
  if (error) {
    return <div className="py-8 text-center text-sm text-red-500">{error}</div>;
  }
  if (classes.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-gray-500">
        No class is using this program yet. The program can still be edited or deleted.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
        <span className="rounded-full bg-purple-50 px-3 py-1 font-semibold text-[#5b52e0]">
          {classes.length} {classes.length === 1 ? "class" : "classes"}
        </span>
        <span className="rounded-full bg-gray-100 px-3 py-1 font-medium">
          {totalTrainees} planned trainees
        </span>
        <span className="text-gray-400">
          This program version is locked for editing while classes use it. Clone a new version to change it.
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#f8f9fa] text-gray-700">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Class Code</th>
              <th className="px-4 py-2.5 font-semibold">Class Name</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">Start Date</th>
              <th className="px-4 py-2.5 font-semibold">End Date</th>
              <th className="px-4 py-2.5 text-right font-semibold">Planned Size</th>
              <th className="px-4 py-2.5 font-semibold">Site</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.classId} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-2.5 font-mono font-medium text-gray-800">{c.code}</td>
                <td className="px-4 py-2.5 text-gray-700">{c.name}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      STATUS_STYLES[(c.status || "").toLowerCase()] || "bg-gray-100 text-gray-600 border-gray-200"
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-gray-600">{formatDate(c.startDate)}</td>
                <td className="px-4 py-2.5 text-gray-600">{formatDate(c.endDate)}</td>
                <td className="px-4 py-2.5 text-right text-gray-700">{c.plannedSize ?? "-"}</td>
                <td className="px-4 py-2.5 text-gray-600">{c.site || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
