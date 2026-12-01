/**
 * WS-GH-03: one hue per meaning across the development-insight views, so a colour always says the same thing:
 * sky = commits, violet = pull requests, emerald = passed / approved, rose = failed / changes requested,
 * amber = needs attention (unmapped, missing), teal = time, slate = neutral. Colour sits on small surfaces only
 * (icon chips, dots, thin accents and ratio bars), never on a whole card; every class has a dark-mode step.
 */
export type InsightTone = "sky" | "violet" | "emerald" | "rose" | "amber" | "teal" | "indigo" | "slate";

export const INSIGHT_TONES: Record<InsightTone, { chip: string; text: string; dot: string; bar: string; track: string; accent: string; soft: string }> = {
  sky: { chip: "bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300", text: "text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500", bar: "bg-sky-500", track: "bg-sky-100 dark:bg-sky-950", accent: "border-l-sky-500 dark:border-l-sky-400",
    soft: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300" },
  violet: { chip: "bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300", text: "text-violet-700 dark:text-violet-300",
    dot: "bg-violet-500", bar: "bg-violet-500", track: "bg-violet-100 dark:bg-violet-950", accent: "border-l-violet-500 dark:border-l-violet-400",
    soft: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300" },
  emerald: { chip: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300", text: "text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500", bar: "bg-emerald-500", track: "bg-emerald-100 dark:bg-emerald-950", accent: "border-l-emerald-500 dark:border-l-emerald-400",
    soft: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300" },
  rose: { chip: "bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300", text: "text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500", bar: "bg-rose-500", track: "bg-rose-100 dark:bg-rose-950", accent: "border-l-rose-500 dark:border-l-rose-400",
    soft: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300" },
  amber: { chip: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300", text: "text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500", bar: "bg-amber-500", track: "bg-amber-100 dark:bg-amber-950", accent: "border-l-amber-500 dark:border-l-amber-400",
    soft: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300" },
  teal: { chip: "bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-300", text: "text-teal-700 dark:text-teal-300",
    dot: "bg-teal-500", bar: "bg-teal-500", track: "bg-teal-100 dark:bg-teal-950", accent: "border-l-teal-500 dark:border-l-teal-400",
    soft: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300" },
  indigo: { chip: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300", text: "text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500", bar: "bg-indigo-500", track: "bg-indigo-100 dark:bg-indigo-950", accent: "border-l-indigo-500 dark:border-l-indigo-400",
    soft: "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300" },
  slate: { chip: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", text: "text-slate-700 dark:text-slate-300",
    dot: "bg-slate-400", bar: "bg-slate-400", track: "bg-slate-100 dark:bg-slate-800", accent: "border-l-slate-300 dark:border-l-slate-600",
    soft: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300" },
};

/** Tone of a pass rate: emerald from 80 %, amber from 50 %, rose below. */
export function rateTone(rate: number): InsightTone {
  return rate >= 0.8 ? "emerald" : rate >= 0.5 ? "amber" : "rose";
}
