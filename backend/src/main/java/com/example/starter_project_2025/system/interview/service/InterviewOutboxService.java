package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewOutboxEvent;
import com.example.starter_project_2025.system.interview.repository.InterviewOutboxRepository;
import com.example.starter_project_2025.web.CorrelationIdFilter;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class InterviewOutboxService {

    private final InterviewOutboxRepository repository;
    private final ObjectMapper objectMapper;

    @Transactional
    public void enqueue(
            String eventKey,
            Long tenantId,
            Long actorId,
            Long aggregateId,
            String eventType,
            List<Long> recipientIds,
            String title,
            String message,
            String targetUrl) {
        if (repository.existsByEventKey(eventKey)) {
            return;
        }

        try {
            String correlationId = CorrelationIdFilter.currentId();
            if ("unknown".equals(correlationId)) {
                correlationId = UUID.randomUUID().toString();
            }
            repository.save(InterviewOutboxEvent.builder()
                    .eventKey(eventKey)
                    .tenantId(tenantId)
                    .actorId(actorId)
                    .aggregateId(aggregateId)
                    .eventType(eventType)
                    .correlationId(correlationId)
                    .recipientIds(objectMapper.writeValueAsString(
                            recipientIds == null ? List.of() : recipientIds.stream().distinct().toList()))
                    .title(title)
                    .message(message)
                    .targetUrl(targetUrl)
                    .occurredAt(Instant.now())
                    .build());
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Unable to serialize mock interview outbox recipients", failure);
        }
    }
}
