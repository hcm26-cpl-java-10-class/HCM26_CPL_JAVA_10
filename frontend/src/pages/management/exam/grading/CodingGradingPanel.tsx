import { AiPercentTag, AiSignalsList, aiLevelOf } from "@/components/AiPercentTag";
import { examApi } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatScore } from "@/utils/examScore";
import type { CodingGradingItem, CodingRunResult } from "@/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Play, Save, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const STATUS_LABEL: Record<string, string> = {
    OK: "Đạt",
    WRONG_ANSWER: "Sai kết quả",
    COMPILE_ERROR: "Lỗi biên dịch",
    RUNTIME_ERROR: "Lỗi khi chạy",
    TIME_LIMIT: "Quá thời gian",
    INFRA_ERROR: "Máy chấm lỗi",
    NO_CODE: "Chưa nộp code",
};

const messageOf = (error: unknown, fallback: string) =>
    (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

interface Props {
    examId: number;
    attemptId: number;
    codings: CodingGradingItem[];
    scoreAdjusted?: boolean;
}

function CodingCard({
    examId,
    attemptId,
    item,
    index,
    scoreAdjusted,
}: {
    examId: number;
    attemptId: number;
    item: CodingGradingItem;
    index: number;
    scoreAdjusted: boolean;
}) {
    const queryClient = useQueryClient();
    const [result, setResult] = useState<CodingRunResult | null>(null);
    const maxCap = item.maxScore ?? item.points;
    const [scoreInput, setScoreInput] = useState<string>(item.score != null ? String(item.score) : "");

    useEffect(() => {
        setScoreInput(item.score != null ? String(item.score) : "");
    }, [item.score]);

    const runMutation = useMutation({
        mutationFn: () => examApi.runCodingTests(examId, attemptId, item.questionId),
        onSuccess: (data) => {
            setResult(data);
            if (data.infraError) toast.warning("Máy chấm code không phản hồi cho một số test.");
        },
        onError: (error) => toast.error(messageOf(error, "Không chạy được test case.")),
    });

    const saveScoreMutation = useMutation({
        mutationFn: (score: number) => examApi.saveCodingScore(examId, attemptId, item.questionId, { score }),
        onSuccess: () => {
            toast.success("Đã lưu điểm câu lập trình.");
            void queryClient.invalidateQueries({ queryKey: ["essay-attempt", examId, attemptId] });
            void queryClient.invalidateQueries({ queryKey: ["essay-attempts", examId] });
            void queryClient.invalidateQueries({ queryKey: ["exam-result-statistics", examId] });
            void queryClient.invalidateQueries({ queryKey: ["exam-attempt-statistics", examId] });
        },
        onError: (error) => toast.error(messageOf(error, "Không lưu được điểm.")),
    });

    const handleSaveScore = () => {
        const parsed = Number(scoreInput);
        if (scoreInput.trim() === "" || Number.isNaN(parsed) || parsed < 0) {
            toast.error("Vui lòng nhập điểm hợp lệ (>= 0).");
            return;
        }
        if (parsed > maxCap) {
            toast.error(`Điểm không được vượt quá ${formatScore(maxCap)}.`);
            return;
        }
        saveScoreMutation.mutate(Math.round(parsed * 100) / 100);
    };

    const spec = item.spec;
    const params = spec?.params ?? [];
    // Kết quả chấm tự động đã lưu: hiện ngay khi mở trang, không cần bấm "Chạy thử".
    const stored: CodingRunResult | null =
        spec && item.testStatuses && item.testStatuses.length === spec.tests.length
            ? {
                  passed: item.testStatuses.filter((s) => s === "OK").length,
                  total: spec.tests.length,
                  infraError: false,
                  tests: spec.tests.map((t, i) => ({
                      index: i,
                      visible: t.visible !== false,
                      passed: item.testStatuses![i] === "OK",
                      status: item.testStatuses![i],
                      inputs: t.inputs,
                      expected: t.expected,
                      actual: null,
                      error: null,
                  })),
              }
            : null;
    const shown = result ?? stored;
    const signature = spec
        ? `public static ${spec.returnType} ${spec.functionName}(${params.map((p) => `${p.type} ${p.name}`).join(", ")})`
        : "";
    const busy = runMutation.isPending || saveScoreMutation.isPending;

    return (
        <article className="flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <h2 className="text-lg font-semibold">
                    Coding {index + 1}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                        (Max: {formatScore(item.maxScore ?? item.points)} points · weight {item.points})
                    </span>
                </h2>
                <div className="flex items-center gap-2 text-sm">
                    {item.score != null ? (
                        <Badge>
                            {formatScore(item.score)} / {formatScore(item.maxScore ?? item.points)}
                        </Badge>
                    ) : item.autoGradeState === "PENDING" ? (
                        <Badge variant="secondary">Đang chấm tự động...</Badge>
                    ) : item.autoGradeState === "RETRYING" ? (
                        <Badge variant="secondary">Máy chấm lỗi, đang tự thử lại</Badge>
                    ) : item.autoGradeState === "FAILED" ? (
                        <Badge variant="destructive">Cần chấm lại thủ công</Badge>
                    ) : (
                        <Badge variant="secondary">Chưa có điểm</Badge>
                    )}
                    {item.feedback && <span className="text-muted-foreground">{item.feedback}</span>}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3">
                <Button type="button" variant="outline" onClick={() => runMutation.mutate()} disabled={busy}>
                    {runMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Play className="mr-2 size-4" />}
                    {runMutation.isPending ? "Đang chạy test..." : "Run test cases"}
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`coding-score-${item.questionId}`} className="text-xs font-medium text-muted-foreground">
                        Điểm (0 - {formatScore(maxCap)}):
                    </label>
                    <Input
                        id={`coding-score-${item.questionId}`}
                        type="number"
                        min={0}
                        max={maxCap}
                        step="0.01"
                        value={scoreInput}
                        onChange={(e) => setScoreInput(e.target.value)}
                        placeholder={`0 - ${formatScore(maxCap)}`}
                        disabled={busy || scoreAdjusted}
                        className="h-9 w-28 bg-background font-semibold"
                    />
                    <Button type="button" onClick={handleSaveScore} disabled={busy || scoreAdjusted}>
                        {saveScoreMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                        {saveScoreMutation.isPending ? "Đang lưu..." : "Save score"}
                    </Button>
                </div>

                {scoreAdjusted && (
                    <span className="text-xs text-muted-foreground">
                        Bài này đã được sửa điểm tay (điểm 1/điểm 2) nên đã khóa sửa tại đây.
                    </span>
                )}
            </div>

            <div>
                <span className="text-xs font-medium uppercase text-muted-foreground">Question Prompt</span>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{item.content}</p>
                {signature && (
                    <code className="mt-2 block overflow-x-auto rounded bg-muted px-3 py-2 text-xs">{signature}</code>
                )}
                {spec && (
                    <p className="mt-1 text-xs text-muted-foreground">Time limit: {spec.timeLimitSeconds ?? 5} s per test</p>
                )}
                {spec?.mainCode && (
                    <details className="mt-2 rounded-md border p-2">
                        <summary className="cursor-pointer text-xs font-medium">
                            Main used for grading ({spec.customMain ? "custom" : "auto-generated"})
                        </summary>
                        <pre className="mt-2 max-h-72 overflow-auto rounded bg-muted p-3 text-xs">{spec.mainCode}</pre>
                    </details>
                )}
            </div>

            <div>
                <span className="text-xs font-medium uppercase text-muted-foreground">Code của sinh viên</span>
                <AiPercentTag percent={item.aiPercent} signals={item.aiSignals} level={item.aiLevel} className="ml-2" />
                {item.aiPercent != null && aiLevelOf(item.aiPercent, item.aiLevel) !== "LOW" && <AiSignalsList signals={item.aiSignals} />}
                {item.code.trim() ? (
                    <pre className="mt-1 max-h-96 overflow-auto rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-relaxed">
                        {item.code}
                    </pre>
                ) : (
                    <p className="mt-1 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                        Sinh viên chưa nộp code cho câu này.
                    </p>
                )}
            </div>

            {shown && (
                <div className="grid gap-2">
                    <p className="text-sm font-medium">
                        {result ? "Kết quả chạy thử" : "Kết quả chấm tự động đã lưu"}: {shown.passed}/{shown.total} test đạt
                    </p>
                    {shown.tests.map((t) => (
                        <div
                            key={t.index}
                            className={`rounded-md border p-3 text-xs ${
                                t.passed
                                    ? "border-green-300 bg-green-50/60 dark:bg-green-950/20"
                                    : "border-red-300 bg-red-50/60 dark:bg-red-950/20"
                            }`}
                        >
                            <div className="flex items-center gap-2 font-medium">
                                {t.passed ? (
                                    <CheckCircle2 className="size-4 text-green-600" />
                                ) : (
                                    <XCircle className="size-4 text-red-600" />
                                )}
                                Test {t.index + 1} ({t.visible ? "hiển thị" : "ẩn"}): {STATUS_LABEL[t.status] ?? t.status}
                            </div>
                            <div className="mt-1 font-mono">
                                {params.map((p, k) => (
                                    <div key={k}>{p.name} = {t.inputs[k]}</div>
                                ))}
                                <div>Mong đợi: {t.expected}</div>
                                {t.actual != null && t.actual !== "" && <div>Kết quả: {t.actual}</div>}
                            </div>
                            {t.error && (
                                <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap font-mono text-red-700 dark:text-red-400">
                                    {t.error}
                                </pre>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </article>
    );
}

export function CodingGradingPanel({ examId, attemptId, codings, scoreAdjusted = false }: Props) {
    if (codings.length === 0) {
        return (
            <p className="rounded-md border p-6 text-center text-muted-foreground">
                Bài làm này không có câu hỏi lập trình.
            </p>
        );
    }
    return (
        <>
            {codings.map((item, index) => (
                <CodingCard
                    key={item.questionId}
                    examId={examId}
                    attemptId={attemptId}
                    item={item}
                    index={index}
                    scoreAdjusted={scoreAdjusted}
                />
            ))}
        </>
    );
}
