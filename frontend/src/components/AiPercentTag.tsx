import { Bot } from "lucide-react";

export type AiLevel = "LOW" | "MEDIUM" | "HIGH";

interface Props {
    percent?: number | null;
    signals?: string[] | null;
    /** Level computed by the server from the exam's own thresholds. When missing, 30 / 70 is used. */
    level?: AiLevel | null;
    className?: string;
}

/** Level of an estimate: the server value when present, otherwise the default 30 / 70 thresholds. */
export function aiLevelOf(percent: number, level?: AiLevel | null): AiLevel {
    if (level) return level;
    return percent >= 70 ? "HIGH" : percent >= 30 ? "MEDIUM" : "LOW";
}

/** Tag showing the estimated % of AI-written content: green = low, amber = medium, red = high (thresholds are set per exam). */
export function AiPercentTag({ percent, signals, level, className = "" }: Props) {
    if (percent == null) return null;
    const lv = aiLevelOf(percent, level);
    const tone =
        lv === "HIGH"
            ? "border-red-300 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300"
            : lv === "MEDIUM"
              ? "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
              : "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
    const label = lv === "HIGH" ? "Likely AI" : lv === "MEDIUM" ? "Possibly AI" : "Likely human";
    const title = `Estimated ${percent}% AI-written (${label}). Heuristic estimate, not proof.${
        signals?.length ? "\n- " + signals.join("\n- ") : ""
    }`;
    return (
        <span
            title={title}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums ${tone} ${className}`}
        >
            <Bot className="size-3" />
            {percent}% AI
        </span>
    );
}

/** Bullet list of the reasons behind the estimate. */
export function AiSignalsList({ signals }: { signals?: string[] | null }) {
    if (!signals?.length) return null;
    return (
        <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
            {signals.map((s) => (
                <li key={s}>{s}</li>
            ))}
        </ul>
    );
}
