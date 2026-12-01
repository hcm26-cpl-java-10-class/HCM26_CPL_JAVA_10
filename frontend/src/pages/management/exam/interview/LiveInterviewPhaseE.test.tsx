import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { interviewSessionApi } from "@/api/features/interview-session.api";
import { useLiveInterviewRtc } from "@/hooks/useLiveInterviewRtc";
import { usePermissions } from "@/hooks/usePermissions";
import TeacherInterviewRoomPage from "./TeacherInterviewRoomPage";
import StudentInterviewWaitingPage from "@/pages/student/StudentInterviewWaitingPage";

vi.mock("@/components/layout/MainLayout", () => ({
    MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/hooks/usePermissions", () => ({
    usePermissions: vi.fn(),
}));

const mockRtcReturn = {
    status: "waiting" as const,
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
};

vi.mock("@/hooks/useLiveInterviewRtc", () => ({
    useLiveInterviewRtc: vi.fn(() => mockRtcReturn),
}));

vi.mock("@/api/features/interview-session.api", () => ({
    interviewSessionApi: {
        getRoomState: vi.fn(),
        callParticipant: vi.fn(),
        completeParticipant: vi.fn(),
        endSession: vi.fn(),
        getMyParticipation: vi.fn(),
        enterLiveCall: vi.fn(),
        leaveLiveCall: vi.fn(),
        leaveSession: vi.fn(),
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

describe("Phase E — Live Interview 1-1 Room & WebRTC Lifecycle", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "TEACHER",
            hasPermission: () => true,
        } as unknown as ReturnType<typeof usePermissions>);
    });

    it("TeacherInterviewRoomPage renders queue, enforces 1-1 call control, and starts WebRTC when activeParticipant exists", async () => {
        const user = userEvent.setup();

        vi.mocked(interviewSessionApi.getRoomState).mockResolvedValue({
            sessionId: 12,
            title: "Java Core Oral",
            description: null,
            ownerName: "Teacher User",
            roomCode: "ROOM1234",
            joinPath: "/interviews/join?code=ROOM1234",
            sessionStatus: "IN_PROGRESS",
            isOwner: true,
            allowQuestionNavigation: false,
            activeParticipant: {
                id: 501,
                sessionId: 12,
                studentId: 21,
                studentName: "Nguyen Van An",
                studentEmail: "an@example.com",
                status: "IN_INTERVIEW",
                queueOrder: 1,
                joinedAt: null,
                calledAt: null,
                startedAt: null,
                completedAt: null,
            },
            myParticipant: null,
            participants: [
                {
                    id: 501,
                    sessionId: 12,
                    studentId: 21,
                    studentName: "Nguyen Van An",
                    studentEmail: "an@example.com",
                    status: "IN_INTERVIEW",
                    queueOrder: 1,
                    joinedAt: null,
                    calledAt: null,
                    startedAt: null,
                    completedAt: null,
                },
                {
                    id: 502,
                    sessionId: 12,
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

        vi.mocked(interviewSessionApi.completeParticipant).mockResolvedValue({
            id: 501,
            sessionId: 12,
            studentId: 21,
            studentName: "Nguyen Van An",
            studentEmail: "an@example.com",
            status: "COMPLETED",
            queueOrder: 1,
            joinedAt: null,
            calledAt: null,
            startedAt: null,
            completedAt: "2026-12-01T10:00:00Z",
        });

        renderRoute(<TeacherInterviewRoomPage />, "/interviews/:sessionId/room", "/interviews/12/room");

        expect(await screen.findByText("Java Core Oral")).toBeInTheDocument();
        expect(screen.getByText("#1 Nguyen Van An")).toBeInTheDocument();
        expect(screen.getByText("#2 Tran Thi Binh")).toBeInTheDocument();

        // Waiting student's Accept button must be disabled while another student is IN_INTERVIEW.
        const callBtn = screen.getByRole("button", { name: /^Accept$/i });
        expect(callBtn).toBeDisabled();

        // WebRTC hook is enabled for TEACHER with sessionId=12 and activeParticipantId=501.
        expect(useLiveInterviewRtc).toHaveBeenCalledWith(
            expect.objectContaining({
                sessionId: 12,
                participantId: 501,
                role: "TEACHER",
                enabled: true,
            }),
        );

        await user.click(screen.getByRole("button", { name: /End Call & Complete Candidate/i }));
        await waitFor(() => {
            expect(interviewSessionApi.completeParticipant).toHaveBeenCalledWith(12, 501);
        });
    });

    it("TeacherInterviewRoomPage blocks management room UI under Role Switch Preview to STUDENT", async () => {
        vi.mocked(usePermissions).mockReturnValue({
            activeRole: "STUDENT",
            hasPermission: () => true,
        } as unknown as ReturnType<typeof usePermissions>);

        renderRoute(<TeacherInterviewRoomPage />, "/interviews/:sessionId/room", "/interviews/12/room");

        expect(await screen.findByText("Teacher Room Restricted")).toBeInTheDocument();
        expect(interviewSessionApi.getRoomState).not.toHaveBeenCalled();
    });

    it("StudentInterviewWaitingPage shows Join Live Call when CALLED and enables 2-way WebRTC when IN_INTERVIEW", async () => {
        const user = userEvent.setup();

        vi.mocked(interviewSessionApi.getMyParticipation)
            .mockResolvedValueOnce({
                sessionId: 88,
                title: "Architecture Oral Exam",
                ownerName: "Teacher Carol",
                roomCode: "INT8888",
                sessionStatus: "IN_PROGRESS",
                participantId: 404,
                participantStatus: "CALLED",
                queueOrder: 1,
                allowQuestionNavigation: false,
                questions: [],
            })
            .mockResolvedValue({
                sessionId: 88,
                title: "Architecture Oral Exam",
                ownerName: "Teacher Carol",
                roomCode: "INT8888",
                sessionStatus: "IN_PROGRESS",
                participantId: 404,
                participantStatus: "IN_INTERVIEW",
                queueOrder: 1,
                allowQuestionNavigation: false,
                questions: [],
            });

        vi.mocked(interviewSessionApi.enterLiveCall).mockResolvedValue({
            id: 404,
            sessionId: 88,
            studentId: 20,
            studentName: "Student One",
            studentEmail: null,
            status: "IN_INTERVIEW",
            queueOrder: 1,
            joinedAt: null,
            calledAt: null,
            startedAt: "2026-12-01T10:00:00Z",
            completedAt: null,
        });

        renderRoute(
            <StudentInterviewWaitingPage />,
            "/student/interviews/:sessionId",
            "/student/interviews/88",
        );

        const joinBtn = await screen.findByRole("button", { name: /Join Live Call/i });
        expect(joinBtn).toBeInTheDocument();

        await user.click(joinBtn);

        await waitFor(() => {
            expect(interviewSessionApi.enterLiveCall).toHaveBeenCalledWith(88);
        });

        await waitFor(() => {
            expect(useLiveInterviewRtc).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    sessionId: 88,
                    participantId: 404,
                    role: "STUDENT",
                    enabled: true,
                }),
            );
        });
        expect(await screen.findByRole("button", { name: /Leave Call/i })).toBeInTheDocument();
    });
});
