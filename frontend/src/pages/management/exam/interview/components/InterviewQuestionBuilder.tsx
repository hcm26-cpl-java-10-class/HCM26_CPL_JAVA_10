import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowDown,
    ArrowUp,
    BookOpen,
    Check,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    Eye,
    EyeOff,
    Pencil,
    Plus,
    Search,
    Sparkles,
    Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { questionApi } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuestionAnswersPreview } from "@/pages/management/exam/question/components/QuestionAnswersPreview";
import type { InterviewQuestionType } from "@/types/features/interview-session";
import type { QuestionDifficulty, QuestionDTO, QuestionType } from "@/types/features/exam";
import { bankQuestionToDraft, type DraftInterviewQuestion } from "./interviewSessionUtils";

interface InterviewQuestionBuilderProps {
    questions: DraftInterviewQuestion[];
    onChange: (next: DraftInterviewQuestion[]) => void;
    canReadQuestionBank: boolean;
}

const BANK_PAGE_SIZE = 8;

const CUSTOM_TYPES: { value: InterviewQuestionType; label: string }[] = [
    { value: "ORAL", label: "Oral" },
    { value: "ESSAY", label: "Essay (Text)" },
    { value: "CODING", label: "Coding" },
];

const BANK_TYPE_BADGE: Record<QuestionType, { label: string; badge: string }> = {
    MULTIPLE_CHOICE: {
        label: "Multiple Choice → Oral",
        badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
    },
    ESSAY: {
        label: "Essay",
        badge: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25",
    },
    CODING: {
        label: "Coding",
        badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    },
};

const INTERVIEW_TYPE_BADGE: Record<InterviewQuestionType, { label: string; badge: string }> = {
    ORAL: {
        label: "ORAL",
        badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25",
    },
    ESSAY: {
        label: "ESSAY",
        badge: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25",
    },
    CODING: {
        label: "CODING",
        badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    },
};

const DIFFICULTY_BADGE: Record<QuestionDifficulty, { label: string; badge: string }> = {
    EASY: {
        label: "Easy",
        badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    },
    MEDIUM: {
        label: "Medium",
        badge: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
    },
    HARD: {
        label: "Hard",
        badge: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
    },
};

function QuestionBankMeta({ q }: { q: QuestionDTO }) {
    const typeCfg = BANK_TYPE_BADGE[q.type] ?? {
        label: q.type,
        badge: "bg-muted text-foreground border-border",
    };
    const diffCfg = DIFFICULTY_BADGE[q.difficulty] ?? {
        label: q.difficulty,
        badge: "bg-muted text-foreground border-border",
    };
    const isAi = Boolean(q.isAiGenerated || q.source === "AI_GENERATED");

    return (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
            {isAi && (
                <span className="flex items-center gap-1 rounded border border-purple-300 bg-purple-100 px-1.5 py-0.5 font-semibold text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300">
                    <Sparkles className="size-2.5 text-purple-600 dark:text-purple-400" />
                    AI
                </span>
            )}
            <span className={`rounded border px-1.5 py-0.5 font-medium ${typeCfg.badge}`}>
                {typeCfg.label}
            </span>
            <span className={`rounded border px-1.5 py-0.5 font-semibold ${diffCfg.badge}`}>
                {diffCfg.label}
            </span>
            <span className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 font-medium text-muted-foreground">
                {q.points ?? 10} pts
            </span>
            {q.topic?.trim() && (
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    #{q.topic.trim()}
                </span>
            )}
        </div>
    );
}

export function InterviewQuestionBuilder({
    questions,
    onChange,
    canReadQuestionBank,
}: InterviewQuestionBuilderProps) {
    // Question Bank search & filters
    const [searchInput, setSearchInput] = useState("");
    const [typeFilter, setTypeFilter] = useState<"ALL" | QuestionType>("ALL");
    const [difficultyFilter, setDifficultyFilter] = useState<"ALL" | QuestionDifficulty>("ALL");
    const [topicFilter, setTopicFilter] = useState("");
    const [hideAdded, setHideAdded] = useState(false);
    const [bankPage, setBankPage] = useState(0);

    // Inline expand/collapse preview sets (Exam-style)
    const [expandedBankIds, setExpandedBankIds] = useState<Set<number>>(new Set());
    const [expandedSelectedIds, setExpandedSelectedIds] = useState<Set<string>>(new Set());

    // Cache full QuestionDTO objects by sourceQuestionId so Selected Questions can preview answers cleanly
    const [bankQuestionCache, setBankQuestionCache] = useState<Map<number, QuestionDTO>>(new Map());

    // Custom question form
    const [customText, setCustomText] = useState("");
    const [customType, setCustomType] = useState<InterviewQuestionType>("ORAL");
    const [customTopic, setCustomTopic] = useState("");
    const [customMaxScore, setCustomMaxScore] = useState("10");
    const [customCriteria, setCustomCriteria] = useState("");
    const [customTimeLimit, setCustomTimeLimit] = useState("");

    // Inline editing state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editText, setEditText] = useState("");
    const [editType, setEditType] = useState<InterviewQuestionType>("ORAL");
    const [editTopic, setEditTopic] = useState("");
    const [editMaxScore, setEditMaxScore] = useState("10");
    const [editCriteria, setEditCriteria] = useState("");
    const [editTimeLimit, setEditTimeLimit] = useState("");

    const bankQuery = useQuery({
        queryKey: [
            "interview-question-bank",
            bankPage,
            searchInput.trim(),
            typeFilter,
            difficultyFilter,
            topicFilter.trim().toLowerCase(),
        ],
        enabled: canReadQuestionBank,
        queryFn: () =>
            questionApi.getPage(
                { page: bankPage, size: BANK_PAGE_SIZE, sort: "id,desc" },
                searchInput.trim() || undefined,
                {
                    isActive: true,
                    ...(typeFilter !== "ALL" ? { type: typeFilter } : {}),
                    ...(difficultyFilter !== "ALL" ? { difficulty: difficultyFilter } : {}),
                    ...(topicFilter.trim() ? { topic: topicFilter.trim().toLowerCase() } : {}),
                },
            ),
        staleTime: 30_000,
    });

    const bankItems = bankQuery.data?.content ?? [];
    const totalBankPages = bankQuery.data?.totalPages ?? 0;
    const totalBankElements = bankQuery.data?.totalElements ?? 0;

    useEffect(() => {
        if (bankItems.length === 0) return;
        setBankQuestionCache((prev) => {
            const next = new Map(prev);
            let changed = false;
            for (const q of bankItems) {
                if (next.get(q.id) !== q) {
                    next.set(q.id, q);
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [bankItems]);

    const addedSourceIds = useMemo(
        () =>
            new Set(
                questions
                    .map((q) => q.sourceQuestionId)
                    .filter((id): id is number => id != null),
            ),
        [questions],
    );

    const visibleBankItems = useMemo(
        () => (hideAdded ? bankItems.filter((q) => !addedSourceIds.has(q.id)) : bankItems),
        [bankItems, hideAdded, addedSourceIds],
    );

    const isAllBankExpanded =
        visibleBankItems.length > 0 && visibleBankItems.every((q) => expandedBankIds.has(q.id));

    const toggleBankPreview = (id: number) => {
        setExpandedBankIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleBankPreviewAll = () => {
        if (isAllBankExpanded) {
            setExpandedBankIds((prev) => {
                const next = new Set(prev);
                visibleBankItems.forEach((q) => next.delete(q.id));
                return next;
            });
        } else {
            setExpandedBankIds((prev) => {
                const next = new Set(prev);
                visibleBankItems.forEach((q) => next.add(q.id));
                return next;
            });
        }
    };

    const previewableSelectedQuestions = useMemo(
        () =>
            questions.filter(
                (q) => q.sourceQuestionId != null && bankQuestionCache.has(q.sourceQuestionId),
            ),
        [questions, bankQuestionCache],
    );

    const isAllSelectedExpanded =
        previewableSelectedQuestions.length > 0 &&
        previewableSelectedQuestions.every((q) => expandedSelectedIds.has(q.localId));

    const toggleSelectedPreview = (localId: string) => {
        setExpandedSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(localId)) next.delete(localId);
            else next.add(localId);
            return next;
        });
    };

    const toggleSelectedPreviewAll = () => {
        if (isAllSelectedExpanded) {
            setExpandedSelectedIds(new Set());
        } else {
            setExpandedSelectedIds(new Set(previewableSelectedQuestions.map((q) => q.localId)));
        }
    };

    const handleInstantToggleBankQuestion = (q: QuestionDTO) => {
        if (addedSourceIds.has(q.id)) {
            onChange(questions.filter((item) => item.sourceQuestionId !== q.id));
            return;
        }
        onChange([...questions, bankQuestionToDraft(q)]);
    };

    const handleAddCustomQuestion = () => {
        const text = customText.trim();
        if (!text) {
            toast.error("Question content is required");
            return;
        }
        const parsedScore = Number(customMaxScore);
        if (!Number.isFinite(parsedScore) || parsedScore <= 0) {
            toast.error("Max score must be greater than 0");
            return;
        }
        const parsedTime = customTimeLimit.trim() ? Number(customTimeLimit) : null;
        if (parsedTime !== null && (!Number.isInteger(parsedTime) || parsedTime < 10)) {
            toast.error("Time limit must be at least 10 seconds");
            return;
        }

        const nextItem: DraftInterviewQuestion = {
            localId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            sourceQuestionId: null,
            questionText: text,
            questionType: customType,
            topic: customTopic.trim() || undefined,
            evaluationCriteria: customCriteria.trim() || undefined,
            timeLimitSeconds: parsedTime,
            maxScore: parsedScore,
        };

        onChange([...questions, nextItem]);
        setCustomText("");
        setCustomTopic("");
        setCustomCriteria("");
        setCustomTimeLimit("");
        setCustomMaxScore("10");
        toast.success("Added custom interview question");
    };

    const startEditing = (q: DraftInterviewQuestion) => {
        setEditingId(q.localId);
        setEditText(q.questionText ?? "");
        setEditType((q.questionType as InterviewQuestionType) || "ORAL");
        setEditTopic(q.topic ?? "");
        setEditMaxScore(String(q.maxScore ?? 10));
        setEditCriteria(q.evaluationCriteria ?? "");
        setEditTimeLimit(q.timeLimitSeconds != null ? String(q.timeLimitSeconds) : "");
    };

    const saveEditing = (localId: string) => {
        const text = editText.trim();
        if (!text) {
            toast.error("Question content cannot be empty");
            return;
        }
        const parsedScore = Number(editMaxScore);
        if (!Number.isFinite(parsedScore) || parsedScore <= 0) {
            toast.error("Max score must be greater than 0");
            return;
        }
        const parsedTime = editTimeLimit.trim() ? Number(editTimeLimit) : null;
        if (parsedTime !== null && (!Number.isInteger(parsedTime) || parsedTime < 10)) {
            toast.error("Time limit must be at least 10 seconds");
            return;
        }

        onChange(
            questions.map((item) => {
                if (item.localId !== localId) return item;
                const isSnapshot = item.sourceQuestionId != null;
                return {
                    ...item,
                    questionText: isSnapshot ? item.questionText : text,
                    questionType: isSnapshot ? item.questionType : editType,
                    topic: isSnapshot ? item.topic : editTopic.trim() || undefined,
                    maxScore: parsedScore,
                    evaluationCriteria: editCriteria.trim() || undefined,
                    timeLimitSeconds: parsedTime,
                };
            }),
        );
        setEditingId(null);
    };

    const removeQuestion = (localId: string) => {
        onChange(questions.filter((q) => q.localId !== localId));
        if (editingId === localId) setEditingId(null);
        setExpandedSelectedIds((prev) => {
            if (!prev.has(localId)) return prev;
            const next = new Set(prev);
            next.delete(localId);
            return next;
        });
    };

    const moveQuestion = (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= questions.length) return;
        const copy = [...questions];
        const [moved] = copy.splice(index, 1);
        copy.splice(targetIndex, 0, moved);
        onChange(copy);
    };

    const totalWeight = questions.reduce((sum, q) => sum + (q.maxScore ?? 10), 0);

    return (
        <div className="grid h-full min-h-0 gap-4 lg:grid-cols-12">
            {/* Left: Question Sources (Question Bank + Custom Question) */}
            <div className="flex min-h-0 flex-col rounded-xl border bg-card p-3 lg:col-span-7">
                <Tabs
                    defaultValue={canReadQuestionBank ? "bank" : "custom"}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <TabsList className="grid h-9 w-full shrink-0 grid-cols-2">
                        <TabsTrigger value="bank" disabled={!canReadQuestionBank}>
                            <BookOpen className="mr-1.5 size-3.5" />
                            Question Bank
                        </TabsTrigger>
                        <TabsTrigger value="custom">
                            <Plus className="mr-1.5 size-3.5" />
                            Custom Question
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="bank" className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2">
                        {!canReadQuestionBank ? (
                            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                                Your role does not include Question Bank read permission. Use Custom Question instead.
                            </p>
                        ) : (
                            <>
                                {/* Search & filters */}
                                <div className="grid shrink-0 gap-2 sm:grid-cols-12">
                                    <div className="relative sm:col-span-5">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            className="h-8 pl-8 text-xs"
                                            placeholder="Search content or topic..."
                                            value={searchInput}
                                            onChange={(e) => {
                                                setSearchInput(e.target.value);
                                                setBankPage(0);
                                            }}
                                        />
                                    </div>
                                    <select
                                        aria-label="Filter by question type"
                                        className="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none sm:col-span-3"
                                        value={typeFilter}
                                        onChange={(e) => {
                                            setTypeFilter(e.target.value as "ALL" | QuestionType);
                                            setBankPage(0);
                                        }}
                                    >
                                        <option value="ALL">All types</option>
                                        <option value="MULTIPLE_CHOICE">Multiple Choice → Oral</option>
                                        <option value="ESSAY">Essay</option>
                                        <option value="CODING">Coding</option>
                                    </select>
                                    <select
                                        aria-label="Filter by difficulty"
                                        className="h-8 rounded-md border border-input bg-background px-2 text-xs outline-none sm:col-span-2"
                                        value={difficultyFilter}
                                        onChange={(e) => {
                                            setDifficultyFilter(e.target.value as "ALL" | QuestionDifficulty);
                                            setBankPage(0);
                                        }}
                                    >
                                        <option value="ALL">All levels</option>
                                        <option value="EASY">Easy</option>
                                        <option value="MEDIUM">Medium</option>
                                        <option value="HARD">Hard</option>
                                    </select>
                                    <Input
                                        className="h-8 text-xs sm:col-span-2"
                                        placeholder="Exact topic"
                                        value={topicFilter}
                                        onChange={(e) => {
                                            setTopicFilter(e.target.value);
                                            setBankPage(0);
                                        }}
                                    />
                                </div>

                                {/* Toolbar: Count + Hide added + Preview All */}
                                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5 text-xs">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-foreground">
                                            Question library{" "}
                                            <span className="text-muted-foreground">({totalBankElements})</span>
                                        </span>
                                        <span className="hidden text-muted-foreground xl:inline">
                                            · Click Add to move straight to Selected
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
                                            <input
                                                type="checkbox"
                                                className="size-3.5 cursor-pointer accent-primary"
                                                checked={hideAdded}
                                                onChange={(e) => setHideAdded(e.target.checked)}
                                            />
                                            <span>Hide added</span>
                                        </label>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={visibleBankItems.length === 0}
                                            onClick={toggleBankPreviewAll}
                                            className="h-7 gap-1 px-2.5 text-xs"
                                        >
                                            {isAllBankExpanded ? (
                                                <EyeOff className="size-3.5" />
                                            ) : (
                                                <Eye className="size-3.5" />
                                            )}
                                            <span>{isAllBankExpanded ? "Collapse all" : "Preview all"}</span>
                                        </Button>
                                    </div>
                                </div>

                                {/* Scrollable Exam-style question cards */}
                                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                                    {bankQuery.isLoading ? (
                                        <p className="py-10 text-center text-xs text-muted-foreground">
                                            Loading Question Bank...
                                        </p>
                                    ) : bankQuery.isError ? (
                                        <div className="rounded-md border p-4 text-center text-xs">
                                            <p className="text-destructive">Failed to load Question Bank.</p>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="mt-2"
                                                onClick={() => void bankQuery.refetch()}
                                            >
                                                Retry
                                            </Button>
                                        </div>
                                    ) : visibleBankItems.length === 0 ? (
                                        <p className="rounded-md border border-dashed py-10 text-center text-xs text-muted-foreground">
                                            {bankItems.length > 0 && hideAdded
                                                ? "All questions on this page are already selected."
                                                : "No matching questions in the Question Bank."}
                                        </p>
                                    ) : (
                                        visibleBankItems.map((q) => {
                                            const alreadyAdded = addedSourceIds.has(q.id);
                                            const isExpanded = expandedBankIds.has(q.id);

                                            return (
                                                <div
                                                    key={q.id}
                                                    className={`rounded-lg border bg-card p-2.5 shadow-2xs transition-all hover:border-primary/40 ${
                                                        alreadyAdded
                                                            ? "border-emerald-500/40 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.05]"
                                                            : ""
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <QuestionBankMeta q={q} />

                                                        <div className="flex shrink-0 items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 gap-1 px-2 text-xs text-primary hover:bg-primary/10"
                                                                aria-expanded={isExpanded}
                                                                aria-label={`${isExpanded ? "Hide preview" : "Preview"} question ${q.id}`}
                                                                onClick={() => toggleBankPreview(q.id)}
                                                            >
                                                                {isExpanded ? (
                                                                    <EyeOff className="size-3" />
                                                                ) : (
                                                                    <Eye className="size-3" />
                                                                )}
                                                                <span>{isExpanded ? "Hide preview" : "Preview"}</span>
                                                            </Button>

                                                            {alreadyAdded ? (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    aria-label={`Remove question ${q.id} from selection`}
                                                                    title="Click to remove from selected questions"
                                                                    className="h-7 gap-1 border-emerald-500/40 bg-emerald-500/10 px-2 text-xs text-emerald-700 hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-600 dark:text-emerald-400"
                                                                    onClick={() => handleInstantToggleBankQuestion(q)}
                                                                >
                                                                    <Check className="size-3" />
                                                                    <span>Added</span>
                                                                </Button>
                                                            ) : (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    aria-label={`Select question ${q.id}`}
                                                                    title="Add to selected questions"
                                                                    className="h-7 gap-1 px-2 text-xs"
                                                                    onClick={() => handleInstantToggleBankQuestion(q)}
                                                                >
                                                                    <Plus className="size-3" />
                                                                    <span>Add</span>
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-snug text-foreground">
                                                        {q.content}
                                                    </p>

                                                    {q.imageUrl && (
                                                        <div className="mt-2 overflow-hidden rounded-md border bg-muted/10 p-1.5">
                                                            <img
                                                                src={q.imageUrl}
                                                                alt=""
                                                                className="max-h-36 w-auto rounded object-contain"
                                                            />
                                                        </div>
                                                    )}

                                                    {isExpanded && (
                                                        <div className="mt-2.5 space-y-2 border-t pt-2.5">
                                                            <QuestionAnswersPreview question={q} />
                                                            {q.type === "MULTIPLE_CHOICE" && (
                                                                <p className="text-[11px] text-muted-foreground">
                                                                    Note: Answer choices are previewed for reference; in Live Interview this question is imported as an ORAL prompt snapshot.
                                                                </p>
                                                            )}
                                                            <div className="flex justify-center border-t border-border/40 pt-1.5">
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-7 gap-1 px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                                                                    onClick={() => toggleBankPreview(q.id)}
                                                                >
                                                                    <ChevronUp className="size-3" />
                                                                    <span>Collapse preview</span>
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {totalBankPages > 1 && (
                                    <div className="flex shrink-0 items-center justify-between border-t pt-2 text-xs">
                                        <span className="text-muted-foreground">
                                            Page {bankPage + 1} / {totalBankPages}
                                        </span>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-7 px-2"
                                                disabled={bankPage === 0}
                                                onClick={() => setBankPage((p) => Math.max(0, p - 1))}
                                            >
                                                <ChevronLeft className="size-3.5" />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-7 px-2"
                                                disabled={bankPage + 1 >= totalBankPages}
                                                onClick={() => setBankPage((p) => p + 1)}
                                            >
                                                <ChevronRight className="size-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="custom" className="mt-3 space-y-3 overflow-y-auto pr-1">
                        <div className="space-y-1.5">
                            <Label htmlFor="custom-q-text">Question content</Label>
                            <textarea
                                id="custom-q-text"
                                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                placeholder="Write an oral, essay, or live coding prompt..."
                                maxLength={2000}
                                value={customText}
                                onChange={(e) => setCustomText(e.target.value)}
                            />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                            <div className="space-y-1">
                                <Label htmlFor="custom-q-type">Type</Label>
                                <select
                                    id="custom-q-type"
                                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none"
                                    value={customType}
                                    onChange={(e) => setCustomType(e.target.value as InterviewQuestionType)}
                                >
                                    {CUSTOM_TYPES.map((t) => (
                                        <option key={t.value} value={t.value}>
                                            {t.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="custom-q-score">Max Score</Label>
                                <Input
                                    id="custom-q-score"
                                    type="number"
                                    min="0.5"
                                    step="0.5"
                                    value={customMaxScore}
                                    onChange={(e) => setCustomMaxScore(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="custom-q-time">Time Limit (sec, opt)</Label>
                                <Input
                                    id="custom-q-time"
                                    type="number"
                                    min="10"
                                    placeholder="e.g. 180"
                                    value={customTimeLimit}
                                    onChange={(e) => setCustomTimeLimit(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                                <Label htmlFor="custom-q-topic">Topic (optional)</Label>
                                <Input
                                    id="custom-q-topic"
                                    placeholder="e.g. spring-boot"
                                    maxLength={255}
                                    value={customTopic}
                                    onChange={(e) => setCustomTopic(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="custom-q-criteria">Evaluation criteria (optional)</Label>
                                <Input
                                    id="custom-q-criteria"
                                    placeholder="Key points for interviewer grading..."
                                    maxLength={1000}
                                    value={customCriteria}
                                    onChange={(e) => setCustomCriteria(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <Button type="button" onClick={handleAddCustomQuestion}>
                                <Plus className="mr-1.5 size-4" />
                                Add Custom Question
                            </Button>
                        </div>
                    </TabsContent>
                </Tabs>
            </div>

            {/* Right: Selected Draft Questions (Order, Preview, Edit, Delete) */}
            <div className="flex min-h-0 flex-col gap-2.5 rounded-xl border bg-card/60 p-3 lg:col-span-5">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                    <div>
                        <h4 className="text-sm font-semibold">
                            Selected Questions ({questions.length})
                        </h4>
                        <p className="text-xs text-muted-foreground">
                            Total Weight: <span className="font-semibold text-foreground">{totalWeight} pts</span>
                        </p>
                    </div>
                    {previewableSelectedQuestions.length > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={toggleSelectedPreviewAll}
                            className="h-7 gap-1 px-2.5 text-xs"
                        >
                            {isAllSelectedExpanded ? (
                                <EyeOff className="size-3.5" />
                            ) : (
                                <Eye className="size-3.5" />
                            )}
                            <span>{isAllSelectedExpanded ? "Collapse all" : "Preview all"}</span>
                        </Button>
                    )}
                </div>

                {questions.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                        No questions selected yet. Click Add on any Question Bank item or create a Custom Question.
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                        {questions.map((q, index) => {
                            const isEditing = editingId === q.localId;
                            const isBankSnapshot = q.sourceQuestionId != null;
                            const cachedBankQuestion =
                                q.sourceQuestionId != null
                                    ? bankQuestionCache.get(q.sourceQuestionId)
                                    : undefined;
                            const isSelectedExpanded = expandedSelectedIds.has(q.localId);
                            const typeMeta =
                                INTERVIEW_TYPE_BADGE[(q.questionType as InterviewQuestionType) || "ORAL"] ??
                                INTERVIEW_TYPE_BADGE.ORAL;

                            return (
                                <div
                                    key={q.localId}
                                    className="rounded-xl border bg-card p-3 shadow-xs transition-all hover:border-primary/40"
                                >
                                    {isEditing ? (
                                        <div className="space-y-2">
                                            {!isBankSnapshot && (
                                                <textarea
                                                    className="min-h-16 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs outline-none"
                                                    value={editText}
                                                    onChange={(e) => setEditText(e.target.value)}
                                                />
                                            )}
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <Label className="text-[11px]">Max Score</Label>
                                                    <Input
                                                        type="number"
                                                        min="0.5"
                                                        step="0.5"
                                                        className="h-8 text-xs"
                                                        value={editMaxScore}
                                                        onChange={(e) => setEditMaxScore(e.target.value)}
                                                    />
                                                </div>
                                                <div>
                                                    <Label className="text-[11px]">Time Limit (s)</Label>
                                                    <Input
                                                        type="number"
                                                        min="10"
                                                        className="h-8 text-xs"
                                                        value={editTimeLimit}
                                                        onChange={(e) => setEditTimeLimit(e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <Label className="text-[11px]">Evaluation Criteria</Label>
                                                <Input
                                                    className="h-8 text-xs"
                                                    value={editCriteria}
                                                    onChange={(e) => setEditCriteria(e.target.value)}
                                                />
                                            </div>
                                            <div className="flex justify-end gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setEditingId(null)}
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() => saveEditing(q.localId)}
                                                >
                                                    Save
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge
                                                        variant="outline"
                                                        className="bg-muted/60 px-2 py-0.5 text-[11px] font-semibold"
                                                    >
                                                        Q{index + 1}
                                                    </Badge>
                                                    <span
                                                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${typeMeta.badge}`}
                                                    >
                                                        {typeMeta.label}
                                                    </span>
                                                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                        {isBankSnapshot ? "Bank snapshot" : "Custom"}
                                                    </span>
                                                    <span className="text-[11px] font-medium text-muted-foreground">
                                                        {q.maxScore ?? 10} pts
                                                    </span>
                                                    {q.timeLimitSeconds ? (
                                                        <span className="text-[10px] text-muted-foreground">
                                                            · {q.timeLimitSeconds}s
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div className="flex items-center gap-0.5">
                                                    {cachedBankQuestion && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-6 gap-1 px-1.5 text-[11px] text-primary hover:bg-primary/10"
                                                            onClick={() => toggleSelectedPreview(q.localId)}
                                                            title={
                                                                isSelectedExpanded
                                                                    ? "Hide answer preview"
                                                                    : "Preview answers"
                                                            }
                                                        >
                                                            {isSelectedExpanded ? (
                                                                <EyeOff className="size-3" />
                                                            ) : (
                                                                <Eye className="size-3" />
                                                            )}
                                                            <span>
                                                                {isSelectedExpanded ? "Hide" : "Preview"}
                                                            </span>
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-6"
                                                        disabled={index === 0}
                                                        onClick={() => moveQuestion(index, -1)}
                                                        title="Move up"
                                                    >
                                                        <ArrowUp className="size-3" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-6"
                                                        disabled={index === questions.length - 1}
                                                        onClick={() => moveQuestion(index, 1)}
                                                        title="Move down"
                                                    >
                                                        <ArrowDown className="size-3" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-6"
                                                        onClick={() => startEditing(q)}
                                                        title="Edit question settings"
                                                    >
                                                        <Pencil className="size-3" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-6 text-muted-foreground hover:text-destructive"
                                                        onClick={() => removeQuestion(q.localId)}
                                                        title="Remove question"
                                                    >
                                                        <Trash2 className="size-3" />
                                                    </Button>
                                                </div>
                                            </div>

                                            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                                                {q.questionText}
                                            </p>

                                            {q.topic?.trim() && (
                                                <div className="mt-1.5 flex flex-wrap gap-1">
                                                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                                        #{q.topic.trim()}
                                                    </span>
                                                </div>
                                            )}

                                            {q.evaluationCriteria && (
                                                <p className="mt-1 text-[11px] text-muted-foreground">
                                                    Criteria: {q.evaluationCriteria}
                                                </p>
                                            )}

                                            {isSelectedExpanded && cachedBankQuestion && (
                                                <div className="mt-2.5 space-y-2 border-t pt-2.5">
                                                    <QuestionAnswersPreview question={cachedBankQuestion} />
                                                    <div className="flex justify-center border-t border-border/40 pt-1.5">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-6 gap-1 px-2.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                                                            onClick={() => toggleSelectedPreview(q.localId)}
                                                        >
                                                            <ChevronUp className="size-3" />
                                                            <span>Collapse preview</span>
                                                        </Button>
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
