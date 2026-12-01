import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { programApi } from "@/api/features/program.api";
import type { ProgramCompareResult, ProgramVersionInfo } from "@/types/features/content";
import { Button } from "@/components/ui/button";

interface ProgramVersionsPanelProps {
  programId: number;
  onOpenProgram?: (id: number) => void;
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
}

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  region: "Region",
  technicalGroup: "Technical Group",
  contentLink: "Content Link",
  description: "Description",
};

function ChangeGroup({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone: string;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="rounded-lg border border-gray-200 overflow-hidden">
      <div className={`px-4 py-2 text-xs font-semibold ${tone}`}>
        {title} ({count})
      </div>
      <div className="divide-y divide-gray-100 text-xs">{children}</div>
    </div>
  );
}

export function ProgramVersionsPanel({ programId, onOpenProgram }: ProgramVersionsPanelProps) {
  const [versions, setVersions] = useState<ProgramVersionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [baseId, setBaseId] = useState<number | null>(null);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [comparing, setComparing] = useState(false);
  const [result, setResult] = useState<ProgramCompareResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResult(null);
    programApi
      .getVersions(programId)
      .then((data) => {
        if (cancelled) return;
        setVersions(data);
        const currentIdx = data.findIndex((v) => v.current);
        const target = data[currentIdx]?.id ?? null;
        const base = currentIdx > 0 ? data[currentIdx - 1].id : data.find((v) => !v.current)?.id ?? null;
        setBaseId(base);
        setTargetId(target);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.response?.data?.message || "Cannot load versions");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [programId]);

  const handleCompare = async () => {
    if (baseId == null || targetId == null) return;
    if (baseId === targetId) {
      toast.error("Please choose two different versions");
      return;
    }
    try {
      setComparing(true);
      setResult(await programApi.compare(baseId, targetId));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Compare failed");
    } finally {
      setComparing(false);
    }
  };

  if (loading) {
    return <div className="py-8 text-center text-sm text-gray-400">Loading versions...</div>;
  }
  if (error) {
    return <div className="py-8 text-center text-sm text-red-500">{error}</div>;
  }

  const selectClass =
    "h-9 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#5b52e0]/30";

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#f8f9fa] text-gray-700">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Version</th>
              <th className="px-4 py-2.5 font-semibold">Name</th>
              <th className="px-4 py-2.5 font-semibold">Region</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 text-right font-semibold">Topics</th>
              <th className="px-4 py-2.5 text-right font-semibold">Hours</th>
              <th className="px-4 py-2.5 text-right font-semibold">Classes</th>
              <th className="px-4 py-2.5 font-semibold">Last Modified</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr
                key={v.id}
                className={`border-t border-gray-100 ${v.current ? "bg-purple-50/50" : "hover:bg-gray-50"}`}
              >
                <td className="px-4 py-2.5 font-mono font-medium text-gray-800">
                  v{v.version}
                  {v.current && (
                    <span className="ml-2 rounded-full bg-[#5b52e0] px-2 py-0.5 text-[10px] font-semibold text-white">
                      Viewing
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-gray-700">{v.name}</td>
                <td className="px-4 py-2.5 text-gray-600">{v.region || "-"}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      v.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-gray-100 text-gray-600 border-gray-200"
                    }`}
                  >
                    {v.status === "ACTIVE" ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right text-gray-700">{v.subjectCount}</td>
                <td className="px-4 py-2.5 text-right text-gray-700">{v.totalDurationHours}h</td>
                <td className="px-4 py-2.5 text-right text-gray-700">{v.classCount}</td>
                <td className="px-4 py-2.5 text-gray-600">{formatDateTime(v.updatedAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  {!v.current && onOpenProgram && (
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onOpenProgram(v.id)}>
                      View
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {versions.length < 2 ? (
        <div className="text-xs text-gray-500">
          Only one version exists. Use "Clone Version" on the program list to create a new version, then compare them here.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">From (base)</label>
              <select className={selectClass} value={baseId ?? ""} onChange={(e) => setBaseId(Number(e.target.value))}>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">To (target)</label>
              <select className={selectClass} value={targetId ?? ""} onChange={(e) => setTargetId(Number(e.target.value))}>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version}
                  </option>
                ))}
              </select>
            </div>
            <Button
              onClick={handleCompare}
              disabled={comparing}
              className="bg-[#5b52e0] hover:bg-[#4d44cb] text-white h-9 text-xs"
            >
              {comparing ? "Comparing..." : "Compare"}
            </Button>
          </div>

          {result && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-gray-800">
                  v{result.base.version} → v{result.target.version}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                  +{result.summary.added} added
                </span>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                  -{result.summary.removed} removed
                </span>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-700">
                  {result.summary.moved} reordered
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-700">
                  {result.summary.durationChanged} duration changed
                </span>
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-semibold text-gray-700">
                  Total {result.base.totalDurationHours}h → {result.target.totalDurationHours}h (
                  {result.summary.durationDeltaHours >= 0 ? "+" : ""}
                  {result.summary.durationDeltaHours}h)
                </span>
              </div>

              {result.summary.added +
                result.summary.removed +
                result.summary.moved +
                result.summary.durationChanged +
                result.summary.versionChanged +
                result.summary.metadataChanged ===
                0 && <div className="text-xs text-gray-500">The two versions are identical.</div>}

              <ChangeGroup title="Topics added" count={result.added.length} tone="bg-emerald-50 text-emerald-700">
                {result.added.map((s) => (
                  <div key={s.code} className="flex items-center justify-between px-4 py-2">
                    <span>
                      <span className="font-mono text-gray-800">{s.code}</span>
                      <span className="ml-2 text-gray-600">{s.name}</span>
                    </span>
                    <span className="text-gray-500">
                      #{s.orderIndex} · {s.durationHours ?? 0}h
                    </span>
                  </div>
                ))}
              </ChangeGroup>

              <ChangeGroup title="Topics removed" count={result.removed.length} tone="bg-red-50 text-red-700">
                {result.removed.map((s) => (
                  <div key={s.code} className="flex items-center justify-between px-4 py-2">
                    <span>
                      <span className="font-mono text-gray-800">{s.code}</span>
                      <span className="ml-2 text-gray-600">{s.name}</span>
                    </span>
                    <span className="text-gray-500">
                      #{s.orderIndex} · {s.durationHours ?? 0}h
                    </span>
                  </div>
                ))}
              </ChangeGroup>

              <ChangeGroup title="Order changed" count={result.moved.length} tone="bg-sky-50 text-sky-700">
                {result.moved.map((s) => (
                  <div key={s.code} className="flex items-center justify-between px-4 py-2">
                    <span>
                      <span className="font-mono text-gray-800">{s.code}</span>
                      <span className="ml-2 text-gray-600">{s.name}</span>
                    </span>
                    <span className="text-gray-500">
                      #{s.fromOrder} → #{s.toOrder}
                    </span>
                  </div>
                ))}
              </ChangeGroup>

              <ChangeGroup title="Duration changed" count={result.durationChanged.length} tone="bg-amber-50 text-amber-700">
                {result.durationChanged.map((s) => (
                  <div key={s.code} className="flex items-center justify-between px-4 py-2">
                    <span>
                      <span className="font-mono text-gray-800">{s.code}</span>
                      <span className="ml-2 text-gray-600">{s.name}</span>
                    </span>
                    <span className="text-gray-500">
                      {s.fromHours ?? 0}h → {s.toHours ?? 0}h
                    </span>
                  </div>
                ))}
              </ChangeGroup>

              <ChangeGroup title="Topic version changed" count={result.versionChanged.length} tone="bg-purple-50 text-purple-700">
                {result.versionChanged.map((s) => (
                  <div key={s.code} className="flex items-center justify-between px-4 py-2">
                    <span>
                      <span className="font-mono text-gray-800">{s.code}</span>
                      <span className="ml-2 text-gray-600">{s.name}</span>
                    </span>
                    <span className="text-gray-500">
                      v{s.fromVersion} → v{s.toVersion}
                    </span>
                  </div>
                ))}
              </ChangeGroup>

              <ChangeGroup title="Program info changed" count={result.metadataChanges.length} tone="bg-gray-100 text-gray-700">
                {result.metadataChanges.map((m) => (
                  <div key={m.field} className="px-4 py-2">
                    <div className="font-semibold text-gray-700">{FIELD_LABELS[m.field] || m.field}</div>
                    <div className="mt-0.5 text-gray-500">
                      <span className="line-through">{m.from || "(empty)"}</span>
                      <span className="mx-2">→</span>
                      <span className="text-gray-800">{m.to || "(empty)"}</span>
                    </div>
                  </div>
                ))}
              </ChangeGroup>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
