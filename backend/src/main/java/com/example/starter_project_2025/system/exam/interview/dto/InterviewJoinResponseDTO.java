package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewRoomMode;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.util.List;

/**
 * Response returned when an authorized student enters the waiting room / live interview by code or invitation.
 */
public record InterviewJoinResponseDTO(
        Long sessionId,
        String title,
        String ownerName,
        String roomCode,
        InterviewSessionStatus sessionStatus,
        InterviewRoomMode roomMode,
        Long participantId,
        InterviewParticipantStatus participantStatus,
        int queueOrder,
        boolean allowQuestionNavigation,
        Long activeQuestionId,
        List<InterviewSessionQuestionDTO> questions
) {
}
