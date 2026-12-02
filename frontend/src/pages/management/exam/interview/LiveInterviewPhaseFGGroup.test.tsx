import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { interviewSessionApi } from "@/api/features/interview-session.api";
import { useGroupInterviewRtc } from "@/hooks/useGroupInterviewRtc";
import { usePermissions } from "@/hooks/usePermissions";
import TeacherInterviewRoomPage from "./TeacherInterviewRoomPage";
import { GroupVideoGrid } from "./components/GroupVideoGrid";
import StudentInterviewWaitingPage from "@/pages/student/StudentInterviewWaitingPage";

vi.mock("@/components/layout/MainLayout", () => ({
    MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/hooks/usePermissions", () => ({
    usePermissions: vi.fn(),
}));

vi.mock("@/hooks/useLiveInterviewRtc", () => ({
    useLiveInterviewRtc: vi.fn(() => ({
        status: "off",
        localStream: null,
        remoteStream: null,
        remoteMediaState: { camEnabled: true, micEnabled: true },
        camEnabled: true,
        micEnabled: true,
        mediaError: null,
        setCamEnabled: vi.fn(),
        setMicEnabled: vi.fn(),
        toggleCam: vi.fn(),
        toggleMic: vi.fn(),
        reconnect: vi.fn(),
        sendEvent: vi.fn(),
    })),
}));

vi.mock("@/hooks/useGroupInterviewRtc", () => ({
    useGroupInterviewRtc: vi.fn(() => ({
        status: "live",
        localStream: null,
        remotePeers: [
            {
                peerKey: "STUDENT:701",
                role: "STUDENT",
                userId: 21,
                participantId: 701,
                displayName: "Nguyen Van An",
                stream: null,
                camEnabled: false,
                micEnabled: true,
            },
        ],
        camEnabled: true,
        micEnabled: true,
        mediaError: null,
        toggleCam: vi.fn(),
        toggleMic: vi.fn(),
        reconnect: vi.fn(),
    })),
}));

vi.mock("@/api/features/interview-session.api", () => ({
    interviewSessionApi: {
        getRoomState: vi.fn(),
        callAllWaiting: vi.fn(),
        listSessionQuestions: vi.fn(),
        setActiveQuestion: vi.fn(),
        setPushedQuestions: vi.fn(),
        getParticipantEvaluations: vi.fn(),
        evaluateQuestion: vi.fn(),
        saveOverallEvaluation: vi.fn(),
        getMyParticipation: vi.fn(),
        getMyQa: vi.fn(),
        saveMyAnswer: vi.fn(),
        listRoomMessages: vi.fn(),
        sendRoomMessage: vi.fn(),
    },
}));

function renderRoute(ui: ReactNode, path: string, initialEntry: string) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[initialEntry]}>
                <Routes>
                    <Route path={path} element={ui} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("Phase F, G & Group Call — Questions, Answers, Comments & Class Call", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(interviewSessionApi.listRoomMessages).mockResolvedValue([]);
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "TEACHER",
            hasPermission: () => true,
        } as unknown as ReturnType<typeof usePermissions>);
    });

    it("Teacher GROUP room allows Call All Waiting, pushes question, and saves score & comment", async () => {
        const user = userEvent.setup();

        vi.mocked(interviewSessionApi.getRoomState).mockResolvedValue({
            sessionId: 30,
            title: "Java Class Group Oral",
            description: null,
            ownerName: "Teacher User",
            roomCode: "CLS2026",
            joinPath: "/interviews/join?code=CLS2026",
            sessionStatus: "IN_PROGRESS",
            roomMode: "GROUP",
            isOwner: true,
            allowQuestionNavigation: false,
            activeQuestionId: null,
            activeParticipant: null,
            activeParticipants: [],
            myParticipant: null,
            participants: [
                {
                    id: 701,
                    sessionId: 30,
                    studentId: 21,
                    studentName: "Nguyen Van An",
                    studentEmail: "an@example.com",
                    status: "WAITING",
                    queueOrder: 1,
                    joinedAt: null,
                    calledAt: null,
                    startedAt: null,
                    completedAt: null,
                },
                {
                    id: 702,
                    sessionId: 30,
                    studentId: 22,
                    studentName: "Tran Thi Binh",
                    studentEmail: "binh@example.com",
                    status: "WAITING",
                    queueOrder: 2,
                    joinedAt: null,
                    calledAt: null,
                    startedAt: null,
                    completedAt: null,
                },
            ],
        });

        vi.mocked(interviewSessionApi.callAllWaiting).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.listSessionQuestions).mockResolvedValue([
            {
                id: 901,
                sessionId: 30,
                sourceQuestionId: null,
                questionText: "Explain Spring IoC container",
                questionType: "ESSAY",
                topic: "Spring",
                evaluationCriteria: "Mention BeanFactory & ApplicationContext",
                timeLimitSeconds: 180,
                maxScore: 10,
                displayOrder: 1,
            },
            {
                id: 902,
                sessionId: 30,
                sourceQuestionId: null,
                questionText: "Difference between @Component and @Bean",
                questionType: "ORAL",
                topic: "Spring",
                evaluationCriteria: null,
                timeLimitSeconds: 120,
                maxScore: 5,
                displayOrder: 2,
            },
        ]);
        vi.mocked(interviewSessionApi.setPushedQuestions).mockImplementation(
            async (_sessionId, questionIds) => ({
                activeQuestionId: questionIds.length > 0 ? questionIds[questionIds.length - 1] : null,
                pushedQuestionIds: questionIds,
            }),
        );
        vi.mocked(interviewSessionApi.getParticipantEvaluations).mockResolvedValue({
            sessionId: 30,
            sessionTitle: "Java Class Group Oral",
            participantId: 701,
            studentId: 21,
            studentName: "Nguyen Van An",
            studentEmail: "an@example.com",
            participantStatus: "IN_INTERVIEW",
            allowQuestionNavigation: false,
            activeQuestionId: 901,
            pushedQuestionIds: [901],
            totalScore: null,
            rawEarnedScore: null,
            rawMaxScore: null,
            overallFeedback: null,
            evaluatedAt: null,
            items: [
                {
                    questionId: 901,
                    sourceQuestionId: null,
                    questionText: "Explain Spring IoC container",
                    questionType: "ESSAY",
                    topic: "Spring",
                    evaluationCriteria: "Mention BeanFactory & ApplicationContext",
                    timeLimitSeconds: 180,
                    maxScore: 10,
                    displayOrder: 1,
                    evaluationId: 11,
                    answerText: "IoC manages bean lifecycle.",
                    answerStatus: "SUBMITTED",
                    answeredAt: "2026-12-01T11:00:00Z",
                    score: null,
                    feedback: null,
                    evaluationStatus: "PENDING",
                    gradedAt: null,
                },
                {
                    questionId: 902,
                    sourceQuestionId: null,
                    questionText: "Difference between @Component and @Bean",
                    questionType: "ORAL",
                    topic: "Spring",
                    evaluationCriteria: null,
                    timeLimitSeconds: 120,
                    maxScore: 5,
                    displayOrder: 2,
                    evaluationId: null,
                    answerText: "",
                    answerStatus: null,
                    answeredAt: null,
                    score: null,
                    feedback: null,
                    evaluationStatus: "PENDING",
                    gradedAt: null,
                },
            ],
        });
        vi.mocked(interviewSessionApi.evaluateQuestion).mockResolvedValue({
            sessionId: 30,
            sessionTitle: "Java Class Group Oral",
            participantId: 701,
            studentId: 21,
            studentName: "Nguyen Van An",
            studentEmail: "an@example.com",
            participantStatus: "IN_INTERVIEW",
            allowQuestionNavigation: false,
            activeQuestionId: 901,
            totalScore: 8.5,
            rawEarnedScore: 8.5,
            rawMaxScore: 10,
            overallFeedback: null,
            evaluatedAt: "2026-12-01T11:05:00Z",
            items: [
                {
                    questionId: 901,
                    sourceQuestionId: null,
                    questionText: "Explain Spring IoC container",
                    questionType: "ESSAY",
                    topic: "Spring",
                    evaluationCriteria: "Mention BeanFactory & ApplicationContext",
                    timeLimitSeconds: 180,
                    maxScore: 10,
                    displayOrder: 1,
                    evaluationId: 11,
                    answerText: "IoC manages bean lifecycle.",
                    answerStatus: "SUBMITTED",
                    answeredAt: "2026-12-01T11:00:00Z",
                    score: 8.5,
                    feedback: "Clear answer!",
                    evaluationStatus: "GRADED",
                    gradedAt: "2026-12-01T11:05:00Z",
                },
                {
                    questionId: 902,
                    sourceQuestionId: null,
                    questionText: "Difference between @Component and @Bean",
                    questionType: "ORAL",
                    topic: "Spring",
                    evaluationCriteria: null,
                    timeLimitSeconds: 120,
                    maxScore: 5,
                    displayOrder: 2,
                    evaluationId: null,
                    answerText: "",
                    answerStatus: null,
                    answeredAt: null,
                    score: null,
                    feedback: null,
                    evaluationStatus: "PENDING",
                    gradedAt: null,
                },
            ],
        });

        renderRoute(<TeacherInterviewRoomPage />, "/interviews/:sessionId/room", "/interviews/30/room");

        expect(await screen.findByText("Java Class Group Oral")).toBeInTheDocument();
        expect(screen.getByText("Live Meeting")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Invite$/i })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Copy Join Link/i })).toBeInTheDocument();

        vi.mocked(interviewSessionApi.listRoomMessages).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.sendRoomMessage).mockResolvedValue({
            id: 501,
            sessionId: 30,
            senderId: 10,
            senderName: "Teacher User",
            senderRole: "HOST",
            fromMe: true,
            messageText: "Hello everyone!",
            sentAt: "2026-12-02T09:40:00Z",
        });

        await user.type(screen.getByLabelText("Room comment message"), "Hello everyone!");
        await user.click(screen.getByRole("button", { name: /^Send$/i }));
        await waitFor(() =>
            expect(interviewSessionApi.sendRoomMessage).toHaveBeenCalledWith(30, "Hello everyone!"),
        );
        expect(await screen.findByText("Hello everyone!")).toBeInTheDocument();
        expect(useGroupInterviewRtc).toHaveBeenCalledWith(
            expect.objectContaining({ sessionId: 30, enabled: true }),
        );

        const callAllBtn = await screen.findByRole("button", { name: /Accept All \(2\)/i });
        await user.click(callAllBtn);
        await waitFor(() => expect(interviewSessionApi.callAllWaiting).toHaveBeenCalledWith(30));

        const pushButtons = await screen.findAllByRole("button", { name: /Push Active/i });
        await user.click(pushButtons[0]);
        await waitFor(() =>
            expect(interviewSessionApi.setPushedQuestions).toHaveBeenCalledWith(30, [901]),
        );

        await user.click(screen.getByRole("button", { name: /Push All \(2\)/i }));
        await waitFor(() =>
            expect(interviewSessionApi.setPushedQuestions).toHaveBeenCalledWith(30, [901, 902]),
        );

        expect(await screen.findByText("Done / Graded (1)")).toBeInTheDocument();
        expect(screen.getByText("Not Answered Yet (1)")).toBeInTheDocument();
        expect(screen.queryByText("Candidate has not submitted a written answer yet.")).not.toBeInTheDocument();

        expect(await screen.findByText("IoC manages bean lifecycle.")).toBeInTheDocument();
        await user.type(screen.getByPlaceholderText("Score"), "8.5");
        await user.type(
            screen.getByPlaceholderText("Comment / feedback visible to student..."),
            "Clear answer!",
        );
        await user.click(screen.getByRole("button", { name: /^Save$/i }));

        await waitFor(() =>
            expect(interviewSessionApi.evaluateQuestion).toHaveBeenCalledWith(
                30,
                701,
                901,
                expect.objectContaining({ score: 8.5, feedback: "Clear answer!" }),
            ),
        );
        expect(await screen.findByText("8.50 / 10")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Show \(1\)/i }));
        expect(
            await screen.findByText("Candidate has not submitted a written answer yet."),
        ).toBeInTheDocument();
    });

    it("Student GROUP view displays active question, submits answer, and displays teacher comments & score", async () => {
        const user = userEvent.setup();

        vi.mocked(interviewSessionApi.getMyParticipation).mockResolvedValue({
            sessionId: 30,
            title: "Java Class Group Oral",
            ownerName: "Teacher User",
            roomCode: "CLS2026",
            sessionStatus: "IN_PROGRESS",
            roomMode: "GROUP",
            participantId: 701,
            participantStatus: "IN_INTERVIEW",
            queueOrder: 1,
            allowQuestionNavigation: false,
            activeQuestionId: 901,
            questions: [],
        });

        vi.mocked(interviewSessionApi.getMyQa).mockResolvedValue({
            sessionId: 30,
            sessionTitle: "Java Class Group Oral",
            participantId: 701,
            studentId: 21,
            studentName: "Nguyen Van An",
            studentEmail: null,
            participantStatus: "IN_INTERVIEW",
            allowQuestionNavigation: false,
            activeQuestionId: 901,
            totalScore: 9,
            rawEarnedScore: 9,
            rawMaxScore: 10,
            overallFeedback: "Great job overall!",
            evaluatedAt: "2026-12-01T11:05:00Z",
            items: [
                {
                    questionId: 901,
                    sourceQuestionId: null,
                    questionText: "Explain Spring IoC container",
                    questionType: "CODING",
                    topic: "Spring",
                    evaluationCriteria: null,
                    timeLimitSeconds: null,
                    maxScore: 10,
                    displayOrder: 1,
                    evaluationId: 11,
                    answerText: "",
                    answerStatus: null,
                    answeredAt: null,
                    score: 9,
                    feedback: "Well structured solution",
                    evaluationStatus: "GRADED",
                    gradedAt: "2026-12-01T11:05:00Z",
                },
            ],
        });

        vi.mocked(interviewSessionApi.saveMyAnswer).mockResolvedValue({
            sessionId: 30,
            sessionTitle: "Java Class Group Oral",
            participantId: 701,
            studentId: 21,
            studentName: "Nguyen Van An",
            studentEmail: null,
            participantStatus: "IN_INTERVIEW",
            allowQuestionNavigation: false,
            activeQuestionId: 901,
            totalScore: 9,
            rawEarnedScore: 9,
            rawMaxScore: 10,
            overallFeedback: "Great job overall!",
            evaluatedAt: "2026-12-01T11:05:00Z",
            items: [
                {
                    questionId: 901,
                    sourceQuestionId: null,
                    questionText: "Explain Spring IoC container",
                    questionType: "CODING",
                    topic: "Spring",
                    evaluationCriteria: null,
                    timeLimitSeconds: null,
                    maxScore: 10,
                    displayOrder: 1,
                    evaluationId: 11,
                    answerText: "@Bean public Foo foo() { return new Foo(); }",
                    answerStatus: "SUBMITTED",
                    answeredAt: "2026-12-01T11:06:00Z",
                    score: 9,
                    feedback: "Well structured solution",
                    evaluationStatus: "GRADED",
                    gradedAt: "2026-12-01T11:05:00Z",
                },
            ],
        });

        renderRoute(
            <StudentInterviewWaitingPage />,
            "/student/live-interviews/:sessionId",
            "/student/live-interviews/30",
        );

        expect(await screen.findByText("Explain Spring IoC container")).toBeInTheDocument();
        expect(screen.getByText("Score: 9.00 / 10")).toBeInTheDocument();
        expect(screen.getByText("Great job overall!")).toBeInTheDocument();
        expect(screen.getByText("Well structured solution")).toBeInTheDocument();

        const answerBox = screen.getByLabelText(/Answer for Question 1/i);
        await user.type(answerBox, "@Bean public Foo foo() {{ return new Foo(); }}");
        await user.click(screen.getByRole("button", { name: /Submit Answer/i }));

        await waitFor(() =>
            expect(interviewSessionApi.saveMyAnswer).toHaveBeenCalledWith(
                30,
                901,
                expect.objectContaining({ answerStatus: "SUBMITTED" }),
            ),
        );

        vi.mocked(interviewSessionApi.sendRoomMessage).mockResolvedValue({
            id: 502,
            sessionId: 30,
            senderId: 21,
            senderName: "Nguyen Van An",
            senderRole: "PARTICIPANT",
            fromMe: true,
            messageText: "Ready to answer!",
            sentAt: "2026-12-02T09:41:00Z",
        });
        await user.type(screen.getByLabelText("Room comment message"), "Ready to answer!");
        await user.click(screen.getByRole("button", { name: /^Send$/i }));
        await waitFor(() =>
            expect(interviewSessionApi.sendRoomMessage).toHaveBeenCalledWith(30, "Ready to answer!"),
        );
        expect(await screen.findByText("Ready to answer!")).toBeInTheDocument();
    });

    it("GroupVideoGrid uses spotlight PiP for 2 people and switches to equal grid when a 3rd person joins", () => {
        const { container, rerender } = render(
            <GroupVideoGrid
                localStream={null}
                localCamEnabled={false}
                localMicEnabled={true}
                localLabel="You (Host)"
                remotePeers={[
                    {
                        peerKey: "STUDENT:701",
                        role: "STUDENT",
                        userId: 21,
                        participantId: 701,
                        displayName: "Nguyen Van An",
                        stream: null,
                        camEnabled: false,
                        micEnabled: true,
                    },
                ]}
            />,
        );

        // 2 people -> spotlight main container + small corner PiP (no multi-column equal grid)
        expect(container.querySelector(".sm\\:grid-cols-2")).toBeNull();
        expect(screen.getByText(/Nguyen Van An — Camera Off/i)).toBeInTheDocument();
        expect(screen.getByText("Your Cam Off")).toBeInTheDocument();

        // 3rd person joins -> equal grid layout activates
        rerender(
            <GroupVideoGrid
                localStream={null}
                localCamEnabled={false}
                localMicEnabled={true}
                localLabel="You (Host)"
                remotePeers={[
                    {
                        peerKey: "STUDENT:701",
                        role: "STUDENT",
                        userId: 21,
                        participantId: 701,
                        displayName: "Nguyen Van An",
                        stream: null,
                        camEnabled: false,
                        micEnabled: true,
                    },
                    {
                        peerKey: "STUDENT:702",
                        role: "STUDENT",
                        userId: 22,
                        participantId: 702,
                        displayName: "Tran Thi Binh",
                        stream: null,
                        camEnabled: false,
                        micEnabled: true,
                    },
                ]}
            />,
        );

        expect(container.querySelector(".sm\\:grid-cols-2")).not.toBeNull();
        expect(screen.getAllByText("Nguyen Van An").length).toBeGreaterThan(0);
        expect(screen.getAllByText("Tran Thi Binh").length).toBeGreaterThan(0);
    });
});