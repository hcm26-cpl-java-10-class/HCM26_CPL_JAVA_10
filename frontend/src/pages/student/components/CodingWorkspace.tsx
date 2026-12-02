import type { CodeRunRequest, CodeRunResponse, CodeTestRun, ExamAttemptQuestion } from '@/api/exam.api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import axios from 'axios';
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Play, Plus, Save, Trash2, XCircle } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { toast } from 'sonner';

interface CodingWorkspaceProps {
    question: ExamAttemptQuestion;
    index: number;
    /** Code đã lưu của sinh viên (null/rỗng = chưa sửa, hiển thị code mẫu). */
    value: string | null;
    saved: boolean;
    isSaving: boolean;
    hasSaveError: boolean;
    timerBox: ReactNode;
    notice?: ReactNode;
    onChange: (code: string) => void;
    onSave: () => void;
    onBack: () => void;
    onRetry: () => void;
    onRun: (request: CodeRunRequest) => Promise<CodeRunResponse>;
}

const STATUS_LABEL: Record<string, string> = {
    OK: 'Đạt',
    WRONG_ANSWER: 'Sai kết quả',
    COMPILE_ERROR: 'Lỗi biên dịch',
    RUNTIME_ERROR: 'Lỗi khi chạy',
    TIME_LIMIT: 'Quá thời gian',
    INFRA_ERROR: 'Hệ thống chấm lỗi',
};

function runErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const message = (error.response?.data as { message?: string } | undefined)?.message;
        if (message) return message;
        if (error.response?.status === 429) return 'Bạn chạy quá nhanh, vui lòng đợi vài giây.';
        if (!error.response) return 'Không kết nối được tới máy chủ.';
    }
    return 'Không chạy được code. Vui lòng thử lại.';
}

function ResultRow({ label, run }: { label: string; run: CodeTestRun }) {
    return (
        <div className={`max-h-56 h-full max-h-56 w-72 shrink-0 overflow-auto rounded-md border p-3 text-xs ${run.passed ? 'border-green-300 bg-green-50/60 dark:bg-green-950/20' : 'border-red-300 bg-red-50/60 dark:bg-red-950/20'}`}>
            <div className="flex items-center gap-2 font-medium">
                {run.passed ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                {label}: {STATUS_LABEL[run.status] ?? run.status}
            </div>
            <div className="mt-1 font-mono">
                <div>Input: {run.inputs.join(' | ')}</div>
                {run.expected != null && run.expected !== '' && <div>Mong đợi: {run.expected}</div>}
                {run.actual != null && <div>Kết quả: {run.actual}</div>}
            </div>
            {run.error && <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap font-mono text-red-700 dark:text-red-400">{run.error}</pre>}
        </div>
    );
}

export function CodingWorkspace({
                                    question, index, value, saved, isSaving, hasSaveError, timerBox, notice,
                                    onChange, onSave, onBack, onRetry, onRun,
                                }: CodingWorkspaceProps) {
    const spec = question.code;
    const starter = spec?.starterCode ?? '';
    const code = value && value.length > 0 ? value : starter;
    const params = spec?.params ?? [];
    const [customTests, setCustomTests] = useState<string[][]>([]);
    const [draft, setDraft] = useState<string[]>(() => params.map(() => ''));
    const [dialogOpen, setDialogOpen] = useState(false);
    const [resultsOpen, setResultsOpen] = useState(true);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<CodeRunResponse | null>(null);
    const [runError, setRunError] = useState<string | null>(null);
    const customRuns = result ? (result.customs ?? (result.custom ? [result.custom] : [])) : [];
    const runs = result ? [...result.tests, ...customRuns] : [];
    const allInfra = runs.length > 0 && runs.every((t) => t.status === 'INFRA_ERROR');
    const infraFailed = runs.some((t) => t.status === 'INFRA_ERROR');

    const signature = spec
        ? `public static ${spec.returnType} ${spec.functionName}(${params.map((p) => `${p.type} ${p.name}`).join(', ')})`
        : '';

    const gutterRef = useRef<HTMLDivElement>(null);
    const lineCount = code.split('\n').length;

    const addCustomTest = () => {
        if (draft.some((v) => v.trim() === '')) {
            toast.error('Nhập đủ giá trị cho tất cả tham số.');
            return;
        }
        setCustomTests((prev) => [...prev, draft.map((v) => v.trim())]);
        setDraft(params.map(() => ''));
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        const el = event.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const select = (from: number, to: number) =>
            window.requestAnimationFrame(() => el.setSelectionRange(from, to));
        const lineStartOf = (pos: number) => (pos === 0 ? 0 : code.lastIndexOf('\n', pos - 1) + 1);

        // Ctrl/Cmd + Enter: run the examples
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void run();
            return;
        }

        if (event.key === 'Tab') {
            event.preventDefault();
            const lineStart = lineStartOf(start);
            if (event.shiftKey) {
                // Outdent every selected line by up to 4 spaces
                const lines = code.slice(lineStart, end).split('\n');
                let removedFirst = 0;
                let removedTotal = 0;
                const outdented = lines.map((line, i) => {
                    const removed = line.match(/^ {1,4}/)?.[0].length ?? 0;
                    if (i === 0) removedFirst = removed;
                    removedTotal += removed;
                    return line.slice(removed);
                });
                onChange(code.slice(0, lineStart) + outdented.join('\n') + code.slice(end));
                select(Math.max(lineStart, start - removedFirst), Math.max(lineStart, end - removedTotal));
                return;
            }
            if (start !== end && code.slice(start, end).includes('\n')) {
                // Indent every selected line
                const lines = code.slice(lineStart, end).split('\n');
                onChange(code.slice(0, lineStart) + lines.map((line) => '    ' + line).join('\n') + code.slice(end));
                select(start + 4, end + 4 * lines.length);
                return;
            }
            onChange(code.slice(0, start) + '    ' + code.slice(end));
            select(start + 4, start + 4);
            return;
        }

        if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
            // Keep the previous line's indentation, add one level after an opening brace
            event.preventDefault();
            const before = code.slice(lineStartOf(start), start);
            const indent = before.match(/^[ \t]*/)?.[0] ?? '';
            const extra = before.trimEnd().endsWith('{') ? '    ' : '';
            const insert = '\n' + indent + extra;
            onChange(code.slice(0, start) + insert + code.slice(end));
            select(start + insert.length, start + insert.length);
        }
    };

    const run = async () => {
        if (running) return;
        if (code.trim().length === 0) {
            toast.error('Hãy nhập code trước khi chạy.');
            return;
        }
        setRunning(true);
        setRunError(null);
        try {
            const response = await onRun({
                questionId: question.id,
                code,
                customTests: customTests.length > 0 ? customTests : null,
            });
            setResult(response);
            setResultsOpen(true);
        } catch (error) {
            setResult(null);
            setRunError(runErrorMessage(error));
        } finally {
            setRunning(false);
        }
    };

    return (
        <main className="flex h-[calc(100dvh-3rem)] w-full flex-col gap-4 overflow-hidden">
            {notice}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    {timerBox}
                    <Button variant="outline" onClick={onBack}>
                        <ArrowLeft className="mr-1 h-4 w-4" /> Back to Exam
                    </Button>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {saved && <span className="font-medium text-green-600">Saved</span>}
                    {isSaving && <span>Saving...</span>}
                </div>
                <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" onClick={() => setDialogOpen(true)}>
                        <Plus className="mr-1 h-4 w-4" /> Add more test case{customTests.length > 0 ? ` (${customTests.length})` : ''}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => void run()} disabled={running}>
                        <Play className="mr-1 h-4 w-4" /> {running ? 'Đang chạy...' : 'Run (Ctrl+Enter)'}
                    </Button>
                    <Button
                        onClick={onSave}
                        className={saved ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-blue-600 text-white hover:bg-blue-700'}
                    >
                        <Save className="mr-1 h-4 w-4" /> {saved ? 'Saved' : 'Save Answer'}
                    </Button>
                </div>
            </header>

            {hasSaveError && (
                <p role="alert" className="shrink-0 text-sm text-destructive">
                    Connection problem: your latest changes have not reached the server. A copy is kept on this device and is sent automatically when the connection returns.{' '}
                    <Button variant="outline" size="sm" onClick={onRetry}>Retry Saving</Button>
                </p>
            )}

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-5">
                <section className="min-h-0 overflow-auto rounded-xl border p-4 md:col-span-2">
                    <h2 className="font-semibold">Question {index + 1}</h2>
                    <p className="mt-3 whitespace-pre-wrap text-sm">{question.content}</p>
                    {question.imageUrl?.trim() && (
                        <img
                            src={question.imageUrl}
                            alt={`Question ${index + 1} image`}
                            className="mt-3 max-h-64 rounded-md border object-contain shadow-sm"
                        />
                    )}
                    {spec && (
                        <>
                            <h3 className="mt-5 text-sm font-semibold">Hàm cần viết (Java)</h3>
                            <code className="mt-1 block overflow-x-auto rounded bg-muted px-3 py-2 text-xs">{signature}</code>
                            <p className="mt-2 text-xs text-muted-foreground">Time limit: {spec.timeLimitSeconds ?? 5} s per test</p>
                            <h3 className="mt-5 text-sm font-semibold">Ví dụ</h3>
                            <div className="mt-1 grid gap-2">
                                {spec.tests.map((t, i) => (
                                    <div key={i} className="rounded-md border p-2 text-xs font-mono">
                                        {params.map((p, k) => (
                                            <div key={k}>{p.name} = {t.inputs[k]}</div>
                                        ))}
                                        <div className="font-semibold">→ {t.expected}</div>
                                    </div>
                                ))}
                            </div>
                            {spec.mainCode && (
                                <details className="mt-5 rounded-md border p-2">
                                    <summary className="cursor-pointer text-sm font-semibold">Main function (read-only)</summary>
                                    <p className="mt-2 text-xs text-muted-foreground">
                                        Your <code>Solution</code> class is run by this <code>Main</code>, with{" "}
                                        <code>import java.util.*; import java.io.*;</code> added in front. You do not need to write it.
                                    </p>
                                    <pre className="mt-2 max-h-72 overflow-auto rounded bg-muted p-3 text-xs">{spec.mainCode}</pre>
                                </details>
                            )}
                        </>
                    )}
                </section>

                <section className="flex min-h-0 flex-col gap-3 rounded-xl border p-4 md:col-span-3">
                    <h2 className="shrink-0 font-semibold">Your Code</h2>
                    <div className="flex min-h-[8rem] flex-1 overflow-hidden rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring">
                        <div
                            ref={gutterRef}
                            aria-hidden="true"
                            className="select-none overflow-hidden border-r bg-muted/40 py-3 pl-2 pr-2 text-right font-mono text-sm leading-5 text-muted-foreground"
                        >
                            {Array.from({ length: lineCount }, (_, i) => (
                                <div key={i}>{i + 1}</div>
                            ))}
                        </div>
                        <textarea
                            aria-label={`Code for question ${index + 1}`}
                            spellCheck={false}
                            wrap="off"
                            className="h-full min-w-0 flex-1 resize-none overflow-auto whitespace-pre bg-transparent px-3 py-3 font-mono text-sm leading-5 outline-none"
                            value={code}
                            onChange={(event) => onChange(event.target.value)}
                            onKeyDown={handleKeyDown}
                            onScroll={(event) => {
                                if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop;
                            }}
                        />
                    </div>

                </section>
            </div>
            {(runError || infraFailed) && (
                <div
                    role="alert"
                    className="flex shrink-0 flex-wrap items-center gap-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                >
                        <span className="min-w-0 flex-1">
                            <strong>{runError ? 'Could not run your code.' : 'The code judge is busy or not responding.'}</strong>{' '}
                            {runError ?? 'This is not a problem with your code.'} Your code is still saved. Please try again in a few seconds.
                        </span>
                    <Button type="button" size="sm" variant="outline" onClick={() => void run()} disabled={running}>
                        Try again
                    </Button>
                </div>
            )}
            {!allInfra && (
                <section className="flex shrink-0 flex-col gap-2 rounded-xl border p-3">
                    <div className="flex shrink-0 items-center justify-between gap-2">
                        <p className="text-xs font-medium">
                            {result ? `Ví dụ đạt: ${result.passed}/${result.total}` : 'Kết quả test case'}
                        </p>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-expanded={resultsOpen}
                            onClick={() => setResultsOpen((open) => !open)}
                        >
                            {resultsOpen ? <ChevronDown className="mr-1 h-4 w-4" /> : <ChevronUp className="mr-1 h-4 w-4" />}
                            {resultsOpen ? 'Ẩn test case' : 'Hiện test case'}
                        </Button>
                    </div>
                    {resultsOpen && !result && (
                        <p className="py-3 text-center text-sm text-muted-foreground">
                            Chưa chạy test case nào. Bấm Run (Ctrl+Enter) để chạy các ví dụ và test bạn đã thêm.
                        </p>
                    )}
                    {resultsOpen && result && <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
                        {result.tests.map((t) => (
                            <ResultRow key={t.index} label={`Ví dụ ${t.index + 1}`} run={t} />
                        ))}
                        {customRuns.map((t, i) => (
                            <ResultRow key={`custom-${i}`} label={`Test tự nhập ${i + 1}`} run={t} />
                        ))}
                    </div>}
                </section>
            )}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Add more test case</DialogTitle>
                        <DialogDescription>
                            Nhập giá trị cho từng tham số rồi bấm Add. Bạn có thể thêm bao nhiêu test tùy ý; chúng chỉ để thử code, không tính điểm.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        {params.map((p, k) => (
                            <div key={k} className="grid gap-1">
                                <span className="text-xs text-muted-foreground">{p.name} ({p.type})</span>
                                <Input
                                    aria-label={`Custom ${p.name}`}
                                    value={draft[k] ?? ''}
                                    onChange={(e) => setDraft((prev) => prev.map((v, j) => (j === k ? e.target.value : v)))}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addCustomTest();
                                        }
                                    }}
                                />
                            </div>
                        ))}
                        <Button type="button" onClick={addCustomTest}>
                            <Plus className="mr-1 h-4 w-4" /> Add test case
                        </Button>
                    </div>
                    {customTests.length > 0 && (
                        <div className="grid gap-2">
                            <p className="text-sm font-medium">Test cases đã thêm ({customTests.length})</p>
                            {customTests.map((inputs, i) => (
                                <div key={i} className="flex items-center justify-between gap-2 rounded-md border p-2 font-mono text-xs">
                                    <span className="min-w-0 truncate">#{i + 1}: {inputs.join(' | ')}</span>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Remove test case ${i + 1}`}
                                        onClick={() => setCustomTests((prev) => prev.filter((_, j) => j !== i))}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Close</Button>
                        <Button
                            type="button"
                            onClick={() => {
                                setDialogOpen(false);
                                void run();
                            }}
                        >
                            <Play className="mr-1 h-4 w-4" /> Run now
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}