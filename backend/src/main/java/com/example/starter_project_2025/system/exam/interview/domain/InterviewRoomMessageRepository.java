package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;

public interface InterviewRoomMessageRepository extends BaseCrudRepository<InterviewRoomMessage, Long> {

    List<InterviewRoomMessage> findAllBySession_IdAndIsActiveTrueOrderBySentAtAscIdAsc(Long sessionId);
}
