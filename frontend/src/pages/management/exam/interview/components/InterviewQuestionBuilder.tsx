import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowDown,
    ArrowUp,
    BookOpen,
    Check,
    ChevronLeft,
    ChevronRight,
    Eye,
    Pencil,
    Plus,
    Search,
    Trash2,
    X,
} from "lucide-react";
import { toast } from "sonner";

import { questionApi } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
    const [bankPage, setBankPage] = useState(0);
    const [selectedBankMap, setSelectedBankMap] = useState<Map<number, QuestionDTO>>(new Map());
    const [previewBankQuestion, setPreviewBankQuestion] = useState<QuestionDTO | null>(null);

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

    const addedSourceIds = useMemo(
        () =>
            new Set(
                questions
                    .map((q) => q.sourceQuestionId)
                    .filter((id): id is number => id != null),
            ),
        [questions],
    );

    const toggleBankSelection = (q: QuestionDTO) => {
        if (addedSourceIds.has(q.id)) return;
        setSelectedBankMap((prev) => {
            const next = new Map(prev);
            if (next.has(q.id)) next.delete(q.id);
            else next.set(q.id, q);
            return next;
        });
    };

    const handleAddSelectedFromBank = () => {
        if (selectedBankMap.size === 0) return;
        const additions: DraftInterviewQuestion[] = [];
        for (const q of selectedBankMap.values()) {
            if (!addedSourceIds.has(q.id)) {
                additions.push(bankQuestionToDraft(q));
            }
        }
        if (additions.length === 0) {
            setSelectedBankMap(new Map());
            return;
        }
        onChange([...questions, ...additions]);
        setSelectedBankMap(new Map());
        toast.success(`Added ${additions.length} question(s) from Question Bank`);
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
    };

    const moveQuestion = (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= questions.length) return;
        const copy = [...questions];
        const [moved] = copy.splice(index, 1);
        copy.splice(targetIndex, 0, moved);
        onChange(copy);
    };

    return (
        <div className="grid gap-4 lg:grid-cols-12">
            {/* Left: Question Sources (Question Bank + Custom Question) */}
            <div className="rounded-lg border bg-card p-4 lg:col-span-7">
                <Tabs defaultValue={canReadQuestionBank ? "bank" : "custom"}>
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="bank" disabled={!canReadQuestionBank}>
                            <BookOpen className="mr-1.5 size-3.5" />
                            Question Bank
                        </TabsTrigger>
                        <TabsTrigger value="custom">
                            <Plus className="mr-1.5 size-3.5" />
                            Custom Question
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="bank" className="mt-3 space-y-3">
                        {!canReadQuestionBank ? (
                            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                                Your role does not include Question Bank read permission. Use Custom Question instead.
                            </p>
                        ) : (
                            <>
                                <div className="grid gap-2 sm:grid-cols-12">
                                    <div className="relative sm:col-span-5">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            className="h-9 pl-8 text-xs"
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
                                        className="h-9 rounded-md border border-input bg-background px-2 text-xs outline-none sm:col-span-3"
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
                                        className="h-9 rounded-md border border-input bg-background px-2 text-xs outline-none sm:col-span-2"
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
                                        className="h-9 text-xs sm:col-span-2"
                                        placeholder="Exact topic"
                                        value={topicFilter}
                                        onChange={(e) => {
                                            setTopicFilter(e.target.value);
                                            setBankPage(0);
                                        }}
                                    />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                    <span>
                                        {totalBankElements} bank question(s) · MCQ imports as ORAL (content only)
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={selectedBankMap.size === 0}
                                        onClick={handleAddSelectedFromBank}
                                    >
                                        <Check className="mr-1.5 size-3.5" />
                                        Add Selected ({selectedBankMap.size})
                                    </Button>
                                </div>

                                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                                    {bankQuery.isLoading ? (
                                        <p className="py-8 text-center text-xs text-muted-foreground">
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
                                    ) : bankItems.length === 0 ? (
                                        <p className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
                                            No matching questions in the Question Bank.
                                        </p>
                                    ) : (
                                        bankItems.map((q) => {
                                            const alreadyAdded = addedSourceIds.has(q.id);
                                            const checked = alreadyAdded || selectedBankMap.has(q.id);
                                            return (
                                                <div
                                                    key={q.id}
                                                    className="flex items-start gap-2.5 rounded-md border p-2.5 text-xs transition-colors hover:bg-muted/40"
                                                >
                                                    <Checkbox
                                                        checked={checked}
                                                        disabled={alreadyAdded}
                                                        onCheckedChange={() => toggleBankSelection(q)}
                                                        aria-label={`Select question ${q.id}`}
                                                        className="mt-0.5"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <Badge variant="outline" className="text-[10px]">
                                                                {q.type === "MULTIPLE_CHOICE" ? "MCQ → ORAL" : q.type}
                                                            </Badge>
                                                            <Badge variant="secondary" className="text-[10px]">
                                                                {q.difficulty}
                                                            </Badge>
                                                            {q.topic && (
                                                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                                    {q.topic}
                                                                </span>
                                                            )}
                                                            <span className="text-[10px] text-muted-foreground">
                                                                {q.points} pts
                                                            </span>
                                                            {alreadyAdded && (
                                                                <span className="ml-auto rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-white dark:bg-slate-100 dark:text-slate-900">
                                                                    Added
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="mt-1 line-clamp-2 text-xs text-foreground">
                                                            {q.content}
                                                        </p>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-7 shrink-0"
                                                        title="Preview question content"
                                                        onClick={() => setPreviewBankQuestion(q)}
                                                    >
                                                        <Eye className="size-3.5" />
                                                    </Button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {previewBankQuestion && (
                                    <div className="rounded-md border bg-muted/40 p-3 text-xs">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 font-medium">
                                                <span>Preview #{previewBankQuestion.id}</span>
                                                <Badge variant="outline" className="text-[10px]">
                                                    {previewBankQuestion.type === "MULTIPLE_CHOICE"
                                                        ? "Imported as ORAL (no choices)"
                                                        : previewBankQuestion.type}
                                                </Badge>
                                            </div>
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="size-6"
                                                onClick={() => setPreviewBankQuestion(null)}
                                            >
                                                <X className="size-3.5" />
                                            </Button>
                                        </div>
                                        <p className="mt-2 whitespace-pre-wrap leading-relaxed text-foreground">
                                            {previewBankQuestion.content}
                                        </p>
                                        {previewBankQuestion.code?.functionName && (
                                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                                                Function signature: {previewBankQuestion.code.returnType}{" "}
                                                {previewBankQuestion.code.functionName}(...)
                                            </p>
                                        )}
                                    </div>
                                )}

                                {totalBankPages > 1 && (
                                    <div className="flex items-center justify-between border-t pt-2 text-xs">
                                        <span className="text-muted-foreground">
                                            Page {bankPage + 1} / {totalBankPages}
                                        </span>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={bankPage === 0}
                                                onClick={() => setBankPage((p) => Math.max(0, p - 1))}
                                            >
                                                <ChevronLeft className="size-3.5" />
                                                Prev
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={bankPage + 1 >= totalBankPages}
                                                onClick={() => setBankPage((p) => p + 1)}
                                            >
                                                Next
                                                <ChevronRight className="size-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="custom" className="mt-3 space-y-3">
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

            {/* Right: Selected Draft Questions (Order, Edit, Delete) */}
            <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 lg:col-span-5">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                        Selected Questions ({questions.length})
                    </h3>
                    <span className="text-xs text-muted-foreground">
                        Total Weight:{" "}
                        {questions.reduce((sum, q) => sum + Number(q.maxScore ?? 10), 0)} pts
                    </span>
                </div>

                {questions.length === 0 ? (
                    <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
                        No questions selected yet. Add from the Question Bank or write custom questions. You can also add questions later inside the interview room.
                    </div>
                ) : (
                    <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                        {questions.map((q, index) => {
                            const isEditing = editingId === q.localId;
                            const isBankSnapshot = q.sourceQuestionId != null;

                            return (
                                <div key={q.localId} className="rounded-md border p-2.5 text-xs">
                                    {isEditing ? (
                                        <div className="space-y-2">
                                            {!isBankSnapshot ? (
                                                <>
                                                    <textarea
                                                        className="min-h-16 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs outline-none"
                                                        value={editText}
                                                        onChange={(e) => setEditText(e.target.value)}
                                                    />
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <select
                                                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                                            value={editType}
                                                            onChange={(e) =>
                                                                setEditType(e.target.value as InterviewQuestionType)
                                                            }
                                                        >
                                                            {CUSTOM_TYPES.map((t) => (
                                                                <option key={t.value} value={t.value}>
                                                                    {t.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <Input
                                                            className="h-8 text-xs"
                                                            placeholder="Topic"
                                                            value={editTopic}
                                                            onChange={(e) => setEditTopic(e.target.value)}
                                                        />
                                                    </div>
                                                </>
                                            ) : (
                                                <p className="text-xs font-medium text-foreground">
                                                    {q.questionText}
                                                </p>
                                            )}

                                            <div className="grid grid-cols-2 gap-2">
                                                <Input
                                                    type="number"
                                                    min="0.5"
                                                    step="0.5"
                                                    className="h-8 text-xs"
                                                    placeholder="Max score"
                                                    value={editMaxScore}
                                                    onChange={(e) => setEditMaxScore(e.target.value)}
                                                />
                                                <Input
                                                    type="number"
                                                    min="10"
                                                    className="h-8 text-xs"
                                                    placeholder="Time limit (s)"
                                                    value={editTimeLimit}
                                                    onChange={(e) => setEditTimeLimit(e.target.value)}
                                                />
                                            </div>
                                            <Input
                                                className="h-8 text-xs"
                                                placeholder="Evaluation criteria (optional)"
                                                value={editCriteria}
                                                onChange={(e) => setEditCriteria(e.target.value)}
                                            />
                                            <div className="flex justify-end gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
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
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-muted-foreground">
                                                        Q{index + 1}
                                                    </span>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {q.questionType}
                                                    </Badge>
                                                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                        {isBankSnapshot ? "Bank snapshot" : "Custom"}
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground">
                                                        {q.maxScore ?? 10} pts
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-0.5">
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
                                            <p className="mt-1 whitespace-pre-wrap text-xs text-foreground">
                                                {q.questionText}
                                            </p>
                                            {q.evaluationCriteria && (
                                                <p className="mt-1 text-[11px] text-muted-foreground">
                                                    Criteria: {q.evaluationCriteria}
                                                </p>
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
