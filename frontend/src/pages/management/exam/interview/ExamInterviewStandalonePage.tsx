import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Video } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { examApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { ExamInterviewPanel } from "./ExamInterviewPanel";

export default function ExamInterviewStandalonePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const paramExamId = Number(searchParams.get("examId"));

    const examsQuery = useQuery({
        queryKey: ["interview-exam-options"],
        queryFn: () => examApi.getPage({ page: 0, size: 100 }),
    });

    const exams = useMemo(() => examsQuery.data?.content ?? [], [examsQuery.data]);
    const [selectedExamId, setSelectedExamId] = useState<number | null>(
        Number.isInteger(paramExamId) && paramExamId > 0 ? paramExamId : null,
    );

    useEffect(() => {
        if (selectedExamId == null && exams.length > 0 && exams[0].id != null) {
            setSelectedExamId(exams[0].id);
        }
    }, [exams, selectedExamId]);

    const handleExamChange = (nextId: number | null) => {
        setSelectedExamId(nextId);
        if (nextId) {
            setSearchParams({ examId: String(nextId) }, { replace: true });
        } else {
            setSearchParams({}, { replace: true });
        }
    };

    return (
        <MainLayout pathName={{ interviews: "Live Interviews" }}>
            <div className="mx-auto max-w-7xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
                    <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-md border bg-muted">
                            <Video className="size-4 text-foreground" />
                        </div>
                        <div>
                            <h1 className="text-base font-semibold">Live Interviews</h1>
                            <p className="text-xs text-muted-foreground">
                                Select an assessment to host 2-way live video interviews, push questions, and score candidates.
                            </p>
                        </div>
                    </div>

                    <div className="flex min-w-64 items-center gap-2">
                        <label
                            htmlFor="interview-exam-select"
                            className="shrink-0 text-xs font-medium text-muted-foreground"
                        >
                            Assessment:
                        </label>
                        <select
                            id="interview-exam-select"
                            className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={selectedExamId ?? ""}
                            onChange={(e) => handleExamChange(Number(e.target.value) || null)}
                            disabled={examsQuery.isLoading || exams.length === 0}
                        >
                            {exams.length === 0 ? (
                                <option value="">No assessments found</option>
                            ) : (
                                exams.map((exam) => (
                                    <option key={exam.id} value={exam.id}>
                                        {exam.title} ({exam.status ?? "DRAFT"})
                                    </option>
                                ))
                            )}
                        </select>
                    </div>
                </div>

                {examsQuery.isLoading && (
                    <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
                        Loading assessments...
                    </div>
                )}

                {examsQuery.isError && (
                    <div className="rounded-lg border bg-card p-6 text-center">
                        <p className="text-sm font-medium">Failed to load assessments</p>
                        <Button
                            className="mt-3"
                            variant="outline"
                            size="sm"
                            onClick={() => void examsQuery.refetch()}
                        >
                            Try again
                        </Button>
                    </div>
                )}

                {!examsQuery.isLoading && !examsQuery.isError && selectedExamId == null && (
                    <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
                        Create an assessment first to start conducting live interviews.
                    </div>
                )}

                {selectedExamId != null && <ExamInterviewPanel examId={selectedExamId} />}
            </div>
        </MainLayout>
    );
}
