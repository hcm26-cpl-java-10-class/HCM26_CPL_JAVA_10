import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    courseApi,
    departmentApi,
    interviewSessionApi,
    invitationApi,
    userApi,
} from "@/api";
import { usePermissions } from "@/hooks/usePermissions";
import { InterviewInviteModal } from "./components/InterviewInviteModal";
import StudentInvitationList from "@/components/features/invitation/StudentInvitationList";
import { StudentLiveInterviewContent } from "@/pages/student/StudentLiveInterviewLandingPage";
import StudentJoinInterviewPage, {
    POST_LOGIN_REDIRECT_KEY,
    buildSafeInterviewJoinRedirect,
} from "@/pages/student/StudentJoinInterviewPage";
import StudentInterviewWaitingPage from "@/pages/student/StudentInterviewWaitingPage";

const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
    const actual = await vi.importActual<typeof import("react-router-dom")>(
        "react-router-dom",
    );
    return {
        ...actual,
        useNavigate: () => mockNavigate,
    };
});

vi.mock("@/components/layout/MainLayout", () => ({
    MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/hooks/usePermissions", () => ({
    usePermissions: vi.fn(),
}));

vi.mock("@/pages/student/components/ExamPasswordDialog", () => ({
    ExamPasswordDialog: () => null,
}));

const mockInterviewSessionApi = vi.hoisted(() => ({
    listSessionInvitations: vi.fn(),
    inviteByEmails: vi.fn(),
    inviteByUsers: vi.fn(),
    inviteByCourse: vi.fn(),
    inviteByDepartment: vi.fn(),
    revokeInvitation: vi.fn(),
    resendInvitation: vi.fn(),
    listMyInvitations: vi.fn(),
    acceptInvitation: vi.fn(),
    rejectInvitation: vi.fn(),
    listStudentSessions: vi.fn(),
    resolveByCode: vi.fn(),
    joinByCode: vi.fn(),
    getMyParticipation: vi.fn(),
    leaveSession: vi.fn(),
}));

vi.mock("@/api", () => ({
    interviewSessionApi: mockInterviewSessionApi,
    invitationApi: {
        getMyInvitations: vi.fn(),
        getCourseStudents: vi.fn(),
        accept: vi.fn(),
    },
    courseApi: {
        getPage: vi.fn(),
    },
    departmentApi: {
        getAllMembers: vi.fn(),
        getPage: vi.fn(),
    },
    userApi: {
        getPage: vi.fn(),
    },
}));

vi.mock("@/api/features/interview-session.api", () => ({
    interviewSessionApi: mockInterviewSessionApi,
}));

function createMockStore(isAuthenticated: boolean) {
    return configureStore({
        reducer: {
            auth: (state = { isAuthenticated, accessToken: isAuthenticated ? "tok" : null }) =>
                state,
        },
    });
}

function renderWithProviders(
    ui: ReactNode,
    {
        initialEntries = ["/"],
        isAuthenticated = true,
    }: { initialEntries?: string[]; isAuthenticated?: boolean } = {},
) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    const store = createMockStore(isAuthenticated);
    return render(
        <Provider store={store}>
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
            </QueryClientProvider>
        </Provider>,
    );
}

describe("Phase D — Live Interview Invitation & Join Flow", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
        localStorage.clear();
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "STUDENT",
            hasPermission: () => true,
        } as unknown as ReturnType<typeof usePermissions>);
        vi.mocked(interviewSessionApi.listSessionInvitations).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.listMyInvitations).mockResolvedValue([]);
        vi.mocked(interviewSessionApi.listStudentSessions).mockResolvedValue([]);
        vi.mocked(invitationApi.getMyInvitations).mockResolvedValue([]);
        vi.mocked(courseApi.getPage).mockResolvedValue({ content: [] } as never);
        vi.mocked(departmentApi.getPage).mockResolvedValue({ content: [] } as never);
        vi.mocked(userApi.getPage).mockResolvedValue({ content: [] } as never);
    });

    it("Teacher InterviewInviteModal invites by email and displays EMAIL_NOT_REGISTERED result", async () => {
        const user = userEvent.setup();
        vi.mocked(interviewSessionApi.inviteByEmails).mockResolvedValue({
            totalRequested: 2,
            invitedCount: 1,
            skippedCount: 0,
            notRegisteredCount: 1,
            failedCount: 0,
            items: [
                {
                    email: "student@example.com",
                    userId: 11,
                    fullName: "Student One",
                    invitationId: 101,
                    status: "INVITED",
                    reason: "Invited successfully",
                },
                {
                    email: "unknown@example.com",
                    userId: null,
                    fullName: null,
                    invitationId: null,
                    status: "EMAIL_NOT_REGISTERED",
                    reason: "No registered active account for this email",
                },
            ],
        });

        renderWithProviders(
            <InterviewInviteModal
                open={true}
                onOpenChange={vi.fn()}
                sessionId={5}
                sessionTitle="Backend Java Interview"
            />,
        );

        const textarea = await screen.findByPlaceholderText(/student1@example.com/i);
        await user.type(textarea, "student@example.com, unknown@example.com");
        await user.click(screen.getByRole("button", { name: /Invite 2 Email\(s\)/i }));

        await waitFor(() => {
            expect(interviewSessionApi.inviteByEmails).toHaveBeenCalledWith(
                5,
                expect.objectContaining({
                    emails: ["student@example.com", "unknown@example.com"],
                }),
            );
        });

        expect(await screen.findByText(/EMAIL_NOT_REGISTERED/i)).toBeInTheDocument();
        expect(
            screen.getByText(/No registered active account for this email/i),
        ).toBeInTheDocument();
    });

    it("invites selected department members by the backend id field", async () => {
        const user = userEvent.setup();
        vi.mocked(departmentApi.getPage).mockResolvedValue({ content: [{ id: 7, name: "Engineering" }] } as never);
        vi.mocked(departmentApi.getAllMembers).mockResolvedValue([{ id: 41, email: "member@example.test", firstName: "Student", lastName: "One" }]);
        vi.mocked(interviewSessionApi.inviteByDepartment).mockResolvedValue({ totalRequested: 1, invitedCount: 1, skippedCount: 0, notRegisteredCount: 0, failedCount: 0, items: [] });
        renderWithProviders(<InterviewInviteModal open={true} onOpenChange={vi.fn()} sessionId={5} sessionTitle="Interview" />);
        await user.click(screen.getByRole("tab", { name: "By Department" }));
        await screen.findByRole("option", { name: "Engineering" });
        await user.selectOptions(screen.getByLabelText("Select department"), "7");
        await user.click((await screen.findByRole("row", { name: /Student One/ })).querySelector('button[role="checkbox"]')!);
        await user.click(screen.getByRole("button", { name: "Invite 1 Department Student(s)" }));
        await waitFor(() => expect(interviewSessionApi.inviteByDepartment).toHaveBeenCalledWith(5, expect.objectContaining({ targetId: 7, userIds: [41] })));
    });

    it("StudentInvitationList separates Assessment and Live Interview invitations and supports Accept/Reject/Join", async () => {
        const user = userEvent.setup();
        vi.mocked(invitationApi.getMyInvitations).mockResolvedValue([
            {
                id: 1,
                examId: 99,
                examTitle: "Midterm Java Exam",
                status: "PENDING",
                invitationType: "EXAM",
                createdAt: "2026-12-01T08:00:00",
            } as never,
        ]);
        vi.mocked(interviewSessionApi.listMyInvitations).mockResolvedValue([
            {
                id: 10,
                sessionId: 50,
                sessionTitle: "Spring Boot Oral Interview",
                sessionDescription: null,
                ownerName: "Teacher Alice",
                sessionStatus: "WAITING",
                roomCode: null,
                joinPath: null,
                scheduledStart: "2026-12-02T09:00:00",
                scheduledEnd: null,
                durationMinutes: 30,
                studentId: 7,
                studentName: "Student Bob",
                studentEmail: "bob@example.com",
                status: "PENDING",
                invitationSource: "EMAIL",
                sourceCourseId: null,
                sourceDepartmentId: null,
                note: "Please prepare",
                sentAt: null,
                acceptedAt: null,
                rejectedAt: null,
                revokedAt: null,
                revokedReason: null,
                expiresAt: null,
                createdAt: "2026-12-01T09:00:00",
            },
            {
                id: 11,
                sessionId: 51,
                sessionTitle: "System Design Live Interview",
                sessionDescription: null,
                ownerName: "Teacher Alice",
                sessionStatus: "WAITING",
                roomCode: "INT-ABCD",
                joinPath: "/interviews/join?code=INT-ABCD",
                scheduledStart: "2026-12-02T10:00:00",
                scheduledEnd: null,
                durationMinutes: 30,
                studentId: 7,
                studentName: "Student Bob",
                studentEmail: "bob@example.com",
                status: "ACCEPTED",
                invitationSource: "COURSE",
                sourceCourseId: 3,
                sourceDepartmentId: null,
                note: null,
                sentAt: null,
                acceptedAt: "2026-12-01T09:30:00",
                rejectedAt: null,
                revokedAt: null,
                revokedReason: null,
                expiresAt: null,
                createdAt: "2026-12-01T09:10:00",
            },
        ]);
        vi.mocked(interviewSessionApi.acceptInvitation).mockResolvedValue({
            id: 10,
            sessionId: 50,
            sessionTitle: "Spring Boot Oral Interview",
            sessionDescription: null,
            ownerName: "Teacher Alice",
            sessionStatus: "WAITING",
            roomCode: "INT-5050",
            joinPath: "/interviews/join?code=INT-5050",
            scheduledStart: "2026-12-02T09:00:00",
            scheduledEnd: null,
            durationMinutes: 30,
            studentId: 7,
            studentName: "Student Bob",
            studentEmail: "bob@example.com",
            status: "ACCEPTED",
            invitationSource: "EMAIL",
            sourceCourseId: null,
            sourceDepartmentId: null,
            note: "Please prepare",
            sentAt: null,
            acceptedAt: "2026-12-01T10:00:00",
            rejectedAt: null,
            revokedAt: null,
            revokedReason: null,
            expiresAt: null,
            createdAt: "2026-12-01T09:00:00",
        });
        vi.mocked(interviewSessionApi.joinByCode).mockResolvedValue({
            sessionId: 51,
            title: "System Design Live Interview",
            ownerName: "Teacher Alice",
            roomCode: "INT-ABCD",
            sessionStatus: "WAITING",
            participantId: 901,
            participantStatus: "WAITING",
            queueOrder: 1,
            allowQuestionNavigation: false,
            questions: [],
        });

        renderWithProviders(<StudentInvitationList />);

        expect(await screen.findByText("Spring Boot Oral Interview")).toBeInTheDocument();
        expect(screen.getByText("Midterm Java Exam")).toBeInTheDocument();

        // Filter to Live Interviews only
        await user.click(screen.getByRole("button", { name: "Live Interviews" }));
        expect(screen.queryByText("Midterm Java Exam")).not.toBeInTheDocument();
        expect(screen.getByText("Spring Boot Oral Interview")).toBeInTheDocument();

        // Accept pending interview invitation
        await user.click(screen.getByRole("button", { name: "Accept" }));
        await waitFor(() => {
            expect(interviewSessionApi.acceptInvitation).toHaveBeenCalledWith(10);
        });

        // Join accepted interview invitation
        const joinButtons = await screen.findAllByRole("button", {
            name: "Join Live Interview",
        });
        await user.click(joinButtons[joinButtons.length - 1]);
        await waitFor(() => {
            expect(interviewSessionApi.joinByCode).toHaveBeenCalledWith({
                roomCode: "INT-ABCD",
            });
            expect(mockNavigate).toHaveBeenCalledWith("/student/interviews/51");
        });
    });

    it("StudentLiveInterviewContent Check & Join resolves code and joins waiting room", async () => {
        const user = userEvent.setup();
        vi.mocked(interviewSessionApi.resolveByCode).mockResolvedValue({
            sessionId: 77,
            title: "Frontend React Interview",
            description: null,
            ownerName: "Teacher Bob",
            roomCode: "INT-7777",
            scheduledStart: null,
            scheduledEnd: null,
            sessionStatus: "WAITING",
            isOwner: false,
            canJoin: true,
            denyReason: null,
            denyMessage: null,
            myInvitationStatus: "ACCEPTED",
            myParticipantStatus: null,
            participantId: null,
        });
        vi.mocked(interviewSessionApi.joinByCode).mockResolvedValue({
            sessionId: 77,
            title: "Frontend React Interview",
            ownerName: "Teacher Bob",
            roomCode: "INT-7777",
            sessionStatus: "WAITING",
            participantId: 301,
            participantStatus: "WAITING",
            queueOrder: 2,
            allowQuestionNavigation: false,
            questions: [],
        });

        renderWithProviders(<StudentLiveInterviewContent />);

        await user.type(
            screen.getByLabelText(/Interview code or join link/i),
            "INT-7777",
        );
        await user.click(screen.getByRole("button", { name: /Check & Join/i }));

        expect(await screen.findByText(/Eligible to join: Frontend React Interview/i)).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Join Waiting Room/i }));
        await waitFor(() => {
            expect(interviewSessionApi.joinByCode).toHaveBeenCalledWith({
                roomCode: "INT-7777",
            });
            expect(mockNavigate).toHaveBeenCalledWith("/student/interviews/77");
        });
    });

    it("StudentJoinInterviewPage saves safe post_login_redirect and redirects to /login when unauthenticated", async () => {
        expect(buildSafeInterviewJoinRedirect("INT-2026")).toBe(
            "/interviews/join?code=INT-2026",
        );
        expect(buildSafeInterviewJoinRedirect("https://evil.com")).toBeNull();

        renderWithProviders(<StudentJoinInterviewPage />, {
            initialEntries: ["/interviews/join?code=INT-2026"],
            isAuthenticated: false,
        });

        await waitFor(() => {
            expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe(
                "/interviews/join?code=INT-2026",
            );
            expect(mockNavigate).toHaveBeenCalledWith("/login", { replace: true });
        });
    });

    it("StudentInterviewWaitingPage restores participant state on refresh via getMyParticipation", async () => {
        vi.mocked(interviewSessionApi.getMyParticipation).mockResolvedValue({
            sessionId: 88,
            title: "Architecture Oral Exam",
            ownerName: "Teacher Carol",
            roomCode: "INT-8888",
            sessionStatus: "WAITING",
            participantId: 404,
            participantStatus: "WAITING",
            queueOrder: 3,
            allowQuestionNavigation: true,
            questions: [
                {
                    id: 1,
                    sessionId: 88,
                    sourceQuestionId: null,
                    questionText: "Explain CAP theorem.",
                    questionType: "ORAL",
                    topic: "Distributed Systems",
                    evaluationCriteria: null,
                    timeLimitSeconds: 120,
                    maxScore: 10,
                    displayOrder: 1,
                },
            ],
        });

        renderWithProviders(
            <Routes>
                <Route
                    path="/student/interviews/:sessionId"
                    element={<StudentInterviewWaitingPage />}
                />
            </Routes>,
            { initialEntries: ["/student/interviews/88"] },
        );

        expect(await screen.findByText("Architecture Oral Exam")).toBeInTheDocument();
        expect(screen.getByText("#3")).toBeInTheDocument();
        expect(screen.getByText("INT-8888")).toBeInTheDocument();
        expect(screen.getByText("Explain CAP theorem.")).toBeInTheDocument();
        expect(interviewSessionApi.getMyParticipation).toHaveBeenCalledWith(88);
    });

    it("StudentJoinInterviewPage routes owner to teacher room, auto-joins accepted student, and lets pending student accept & join", async () => {
        // 1. Teacher opening join link routes straight to teacher room
        vi.mocked(interviewSessionApi.resolveByCode).mockResolvedValueOnce({
            sessionId: 77,
            title: "Owner Interview",
            description: null,
            ownerName: "Teacher A",
            roomCode: "OWN777",
            scheduledStart: null,
            scheduledEnd: null,
            sessionStatus: "WAITING",
            isOwner: true,
            canJoin: true,
            denyReason: null,
            denyMessage: null,
            myInvitationStatus: null,
            myParticipantStatus: null,
            participantId: null,
        });

        const ownerView = renderWithProviders(<StudentJoinInterviewPage />, {
            initialEntries: ["/interviews/join?code=OWN777"],
            isAuthenticated: true,
        });

        await waitFor(() => {
            expect(mockNavigate).toHaveBeenCalledWith("/interviews/77/room", { replace: true });
        });
        ownerView.unmount();
        mockNavigate.mockClear();

        // 2. Accepted student auto-joins waiting room
        vi.mocked(interviewSessionApi.resolveByCode).mockResolvedValueOnce({
            sessionId: 78,
            title: "Accepted Interview",
            description: null,
            ownerName: "Teacher A",
            roomCode: "ACC789",
            scheduledStart: null,
            scheduledEnd: null,
            sessionStatus: "WAITING",
            isOwner: false,
            canJoin: true,
            denyReason: null,
            denyMessage: null,
            myInvitationStatus: "ACCEPTED",
            myParticipantStatus: null,
            participantId: null,
        });
        vi.mocked(interviewSessionApi.joinByCode).mockResolvedValueOnce({
            sessionId: 78,
            title: "Accepted Interview",
            ownerName: "Teacher A",
            roomCode: "ACC789",
            sessionStatus: "WAITING",
            participantId: 901,
            participantStatus: "WAITING",
            queueOrder: 1,
            allowQuestionNavigation: false,
            questions: [],
        });

        const studentView = renderWithProviders(<StudentJoinInterviewPage />, {
            initialEntries: ["/interviews/join?code=ACC789"],
            isAuthenticated: true,
        });

        await waitFor(() => {
            expect(interviewSessionApi.joinByCode).toHaveBeenCalledWith({ roomCode: "ACC789" });
            expect(mockNavigate).toHaveBeenCalledWith("/student/interviews/78", { replace: true });
        });
        studentView.unmount();
        mockNavigate.mockClear();

        // 3. Pending student can accept and join directly from the join link
        vi.mocked(interviewSessionApi.resolveByCode).mockResolvedValueOnce({
            sessionId: 79,
            title: "Pending Interview",
            description: null,
            ownerName: "Teacher A",
            roomCode: "PEN790",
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
        vi.mocked(interviewSessionApi.listMyInvitations).mockResolvedValueOnce([
            {
                id: 501,
                sessionId: 79,
                sessionTitle: "Pending Interview",
                ownerName: "Teacher A",
                roomCode: null,
                joinPath: null,
                studentId: 12,
                studentName: "Student A",
                studentEmail: "student@example.com",
                invitationSource: "USER",
                sessionDescription: null,
                durationMinutes: null,
                sourceCourseId: null,
                sourceDepartmentId: null,
                createdAt: null,
                revokedAt: null,
                revokedReason: null,
                status: "PENDING",
                note: null,
                sentAt: "2026-12-01T10:00:00",
                acceptedAt: null,
                rejectedAt: null,
                expiresAt: null,
                scheduledStart: null,
                scheduledEnd: null,
                sessionStatus: "WAITING",
            },
        ]);
        vi.mocked(interviewSessionApi.acceptInvitation).mockResolvedValueOnce({} as never);
        vi.mocked(interviewSessionApi.joinByCode).mockResolvedValueOnce({
            sessionId: 79,
            title: "Pending Interview",
            ownerName: "Teacher A",
            roomCode: "PEN790",
            sessionStatus: "WAITING",
            participantId: 902,
            participantStatus: "WAITING",
            queueOrder: 1,
            allowQuestionNavigation: false,
            questions: [],
        });

        const user = userEvent.setup();
        renderWithProviders(<StudentJoinInterviewPage />, {
            initialEntries: ["/interviews/join?code=PEN790"],
            isAuthenticated: true,
        });

        await user.click(await screen.findByRole("button", { name: /Accept Invitation & Join/i }));

        await waitFor(() => {
            expect(interviewSessionApi.acceptInvitation).toHaveBeenCalledWith(501);
            expect(interviewSessionApi.joinByCode).toHaveBeenCalledWith({ roomCode: "PEN790" });
            expect(mockNavigate).toHaveBeenCalledWith("/student/interviews/79", { replace: true });
        });
    });
});
