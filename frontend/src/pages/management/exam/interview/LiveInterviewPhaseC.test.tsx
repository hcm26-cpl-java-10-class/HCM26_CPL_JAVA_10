import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { interviewSessionApi, questionApi } from "@/api";
import { usePermissions } from "@/hooks/usePermissions";
import LiveInterviewLandingPage from "./LiveInterviewLandingPage";
import StudentLiveInterviewLandingPage from "@/pages/student/StudentLiveInterviewLandingPage";
import {
    bankQuestionToDraft,
    extractRoomCodeInput,
} from "./components/interviewSessionUtils";

vi.mock("@/components/layout/MainLayout", () => ({
    MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/hooks/usePermissions", () => ({
    usePermissions: vi.fn(),
}));

vi.mock("@/api", () => ({
    interviewSessionApi: {
        listTeachingSessions: vi.fn(),
        listStudentSessions: vi.fn(),
        listMyInvitations: vi.fn(),
        createSession: vi.fn(),
        resolveByCode: vi.fn(),
        joinByCode: vi.fn(),
        acceptInvitation: vi.fn(),
        rejectInvitation: vi.fn(),
        cancelSession: vi.fn(),
        archiveSession: vi.fn(),
        unarchiveSession: vi.fn(),
        deleteSession: vi.fn(),
    },
    questionApi: {
        getPage: vi.fn(),
    },
}));

function renderWithProviders(ui: ReactNode) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={client}>
            <MemoryRouter>{ui}</MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("Phase C — Live Interview Landing & Create Flow", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(interviewSessionApi.listTeachingSessions).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.listStudentSessions).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.listMyInvitations).mockResolvedValue([]);
        vi.mocked(questionApi.getPage).mockResolvedValue({
            content: [
                {
                    id: 101,
                    isActive: true,
                    content: "What is Dependency Injection in Spring?",
                    type: "MULTIPLE_CHOICE",
                    difficulty: "MEDIUM",
                    topic: "spring",
                    points: 5,
                    options: [
                        { id: 1, content: "Option A", correct: true },
                        { id: 2, content: "Option B", correct: false },
                    ],
                },
            ],
            items: [],
            page: 0,
            size: 8,
            totalPages: 1,
            totalElements: 1,
            hasNext: false,
            hasPrevious: false,
        });
    });

    it("extracts room codes from links and converts MCQ bank questions to ORAL without options", () => {
        expect(extractRoomCodeInput("http://localhost:5173/interviews/join?code=abcd2345")).toBe("ABCD2345");
        expect(extractRoomCodeInput("  wxyz9876  ")).toBe("WXYZ9876");

        const draft = bankQuestionToDraft({
            id: 101,
            isActive: true,
            content: "Explain IoC",
            type: "MULTIPLE_CHOICE",
            difficulty: "EASY",
            topic: "spring",
            points: 5,
            options: [{ id: 1, content: "Choice 1", correct: true }],
        });

        expect(draft.questionType).toBe("ORAL");
        expect(draft.questionText).toBe("Explain IoC");
        expect(draft.sourceQuestionId).toBe(101);
        expect(draft.maxScore).toBe(5);
        expect((draft as unknown as Record<string, unknown>).options).toBeUndefined();
    });

    it("hides teacher creation/management controls when activeRole is STUDENT", async () => {
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "STUDENT",
            hasPermission: (p: string) => p === "EXAM_TAKE",
        } as ReturnType<typeof usePermissions>);

        renderWithProviders(<LiveInterviewLandingPage />);

        expect(await screen.findByRole("heading", { name: "Join a Live Interview" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Create New Interview/i })).not.toBeInTheDocument();
    });

    it("allows student to resolve a room code and shows invitation requirement message", async () => {
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "STUDENT",
            hasPermission: (p: string) => p === "EXAM_TAKE",
        } as ReturnType<typeof usePermissions>);

        vi.mocked(interviewSessionApi.resolveByCode).mockResolvedValue({
            sessionId: 12,
            title: "Java Backend Interview",
            description: null,
            ownerName: "Teacher A",
            roomCode: null,
            scheduledStart: null,
            scheduledEnd: null,
            sessionStatus: "WAITING",
            isOwner: false,
            canJoin: false,
            denyReason: "INVITATION_NOT_ACCEPTED",
            denyMessage: "Please accept your interview invitation before joining.",
            myInvitationStatus: "PENDING",
            myParticipantStatus: null,
            participantId: null,
        });

        const user = userEvent.setup();
        renderWithProviders(<StudentLiveInterviewLandingPage />);

        await user.type(screen.getByLabelText("Interview code or join link"), "http://localhost:5173/interviews/join?code=room1234");
        await user.click(screen.getByRole("button", { name: /Check & Join/i }));

        await waitFor(() => expect(interviewSessionApi.resolveByCode).toHaveBeenCalledWith("ROOM1234"));
        expect(await screen.findByText(/Please accept your interview invitation before joining/i)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Go to My Invitations/i })).toBeInTheDocument();
    });

    it("validates, previews, and creates an interview session with Question Bank snapshot and custom question", async () => {
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "TEACHER",
            hasPermission: (p: string) => p === "EXAM_UPDATE" || p === "QUESTION_READ",
        } as ReturnType<typeof usePermissions>);

        vi.mocked(interviewSessionApi.createSession).mockResolvedValue({
            id: 55,
            title: "Spring Boot Live",
            description: "Core concepts",
            ownerId: 10,
            ownerName: "Teacher A",
            ownerEmail: "teacher@example.com",
            roomCode: "SPRG2026",
            joinPath: "/interviews/join?code=SPRG2026",
            scheduledStart: null,
            scheduledEnd: null,
            durationMinutes: 20,
            status: "WAITING",
            allowQuestionNavigation: false,
            questionCount: 2,
            participantCount: 0,
            invitationCount: 0,
            createdAt: null,
            updatedAt: null,
            questions: [],
        });

        const user = userEvent.setup();
        renderWithProviders(<LiveInterviewLandingPage />);

        await user.click(await screen.findByRole("button", { name: /Create New Interview/i }));

        // Validation blocks empty title
        await user.click(screen.getByRole("button", { name: /Next: Questions/i }));
        expect(await screen.findByText("Interview title is required.")).toBeInTheDocument();

        await user.type(screen.getByLabelText(/Interview Title/i), "Spring Boot Live");
        await user.click(screen.getByRole("button", { name: /Next: Questions/i }));

        // Preview inline answers & Preview All
        expect(await screen.findByText("What is Dependency Injection in Spring?")).toBeInTheDocument();
        expect(screen.queryByText("Option A")).not.toBeInTheDocument();

        await user.click(screen.getByLabelText("Preview question 101"));
        expect(await screen.findByText("Option A")).toBeInTheDocument();
        expect(screen.getByText("Option B")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Collapse all/i }));
        expect(screen.queryByText("Option A")).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Preview all/i }));
        expect(await screen.findByText("Option A")).toBeInTheDocument();

        // Instant add Question Bank MCQ item -> converted to ORAL without needing "Add Selected"
        await user.click(screen.getByLabelText("Select question 101"));
        expect(screen.getByText("Selected Questions (1)")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Add Selected/i })).not.toBeInTheDocument();

        // Add custom ESSAY question
        await user.click(screen.getByRole("tab", { name: /Custom Question/i }));
        await user.type(screen.getByLabelText("Question content"), "Explain transaction propagation");
        await user.selectOptions(screen.getByLabelText("Type"), "ESSAY");
        await user.click(screen.getByRole("button", { name: /Add Custom Question/i }));

        // Preview & Submit
        await user.click(screen.getByRole("button", { name: /Preview \(2 Qs\)/i }));
        expect(await screen.findByText("Spring Boot Live")).toBeInTheDocument();
        expect(screen.getByText("Question Snapshots (2)")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Create Interview Session/i }));

        await waitFor(() => expect(interviewSessionApi.createSession).toHaveBeenCalledTimes(1));
        expect(vi.mocked(interviewSessionApi.createSession).mock.calls[0][0].initialQuestions).toEqual([
            expect.objectContaining({ sourceQuestionId: 101, maxScore: 5 }),
            expect.objectContaining({
                questionText: "Explain transaction propagation",
                questionType: "ESSAY",
                maxScore: 10,
            }),
        ]);

        expect(await screen.findByText("Interview Session Created")).toBeInTheDocument();
        expect(screen.getByText("#55")).toBeInTheDocument();
        expect(screen.getByText("SPRG2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Copy Code/i })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Copy Link/i })).toBeInTheDocument();
    });

    it("separates Active and Archive / History interviews and supports Archive and Delete", async () => {
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "TEACHER",
            hasPermission: (p: string) => p === "EXAM_UPDATE",
        } as ReturnType<typeof usePermissions>);

        vi.mocked(interviewSessionApi.listTeachingSessions).mockResolvedValue([
            {
                id: 10,
                title: "Active Interview Room",
                description: null,
                ownerId: 1,
                ownerName: "Teacher A",
                roomCode: "ACT1010",
                joinPath: "/interviews/join?code=ACT1010",
                scheduledStart: null,
                scheduledEnd: null,
                durationMinutes: 20,
                status: "WAITING",
                roomMode: "ONE_TO_ONE",
                archived: false,
                questionCount: 2,
                participantCount: 0,
                invitationCount: 1,
                myInvitationStatus: null,
                myParticipantStatus: null,
                createdAt: null,
            },
            {
                id: 11,
                title: "Old Cancelled Session",
                description: null,
                ownerId: 1,
                ownerName: "Teacher A",
                roomCode: "OLD1111",
                joinPath: "/interviews/join?code=OLD1111",
                scheduledStart: null,
                scheduledEnd: null,
                durationMinutes: 20,
                status: "CANCELLED",
                roomMode: "ONE_TO_ONE",
                archived: false,
                questionCount: 1,
                participantCount: 0,
                invitationCount: 0,
                myInvitationStatus: null,
                myParticipantStatus: null,
                createdAt: null,
            },
        ]);
        vi.mocked(interviewSessionApi.archiveSession).mockResolvedValue({} as never);
        vi.mocked(interviewSessionApi.deleteSession).mockResolvedValue(undefined);

        const user = userEvent.setup();
        renderWithProviders(<LiveInterviewLandingPage />);

        expect(await screen.findByText("Active Interview Room")).toBeInTheDocument();
        expect(screen.queryByText("Old Cancelled Session")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Active \(1\)/i })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Archive \/ History \(1\)/i })).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /^Archive$/i }));
        await waitFor(() => expect(interviewSessionApi.archiveSession).toHaveBeenCalledWith(10));

        await user.click(screen.getByRole("button", { name: /Archive \/ History \(1\)/i }));
        expect(await screen.findByText("Old Cancelled Session")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /^Delete$/i }));
        await user.click(await screen.findByRole("button", { name: /Confirm Delete/i }));
        await waitFor(() => expect(interviewSessionApi.deleteSession).toHaveBeenCalledWith(11));
    });
});
