package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.util.List;

public record InterviewRoomStateDTO(
        Long sessionId,
        String title,
        String description,
        String ownerName,
        String roomCode,
        String joinPath,
        InterviewSessionStatus sessionStatus,
        boolean isOwner,
        boolean allowQuestionNavigation,
        InterviewParticipantDTO activeParticipant,
        InterviewParticipantDTO myParticipant,
        List<InterviewParticipantDTO> participants
) {
}
