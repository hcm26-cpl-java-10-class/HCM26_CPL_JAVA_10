package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewAuditLog;
import com.example.starter_project_2025.system.interview.repository.InterviewAuditRepository;
import com.example.starter_project_2025.web.CorrelationIdFilter;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
@RequiredArgsConstructor
public class InterviewAuditWriter {

    private final InterviewAuditRepository repository;
    private final ObjectMapper objectMapper;

    public void write(
            Long tenantId,
            Long interviewId,
            Long actorId,
            String action,
            Object before,
            Object after) {
        try {
            repository.save(InterviewAuditLog.builder()
                    .tenantId(tenantId)
                    .interviewId(interviewId)
                    .actorId(actorId)
                    .action(action)
                    .correlationId(CorrelationIdFilter.currentId())
                    .beforeState(before == null ? null : objectMapper.writeValueAsString(before))
                    .afterState(after == null ? null : objectMapper.writeValueAsString(after))
                    .occurredAt(Instant.now())
                    .build());
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Unable to serialize mock interview audit state", failure);
        }
    }
}
