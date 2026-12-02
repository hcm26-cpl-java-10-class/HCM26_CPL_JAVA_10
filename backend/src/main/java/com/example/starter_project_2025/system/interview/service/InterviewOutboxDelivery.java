package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewOutboxEvent;
import com.example.starter_project_2025.system.interview.repository.InterviewOutboxRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class InterviewOutboxDelivery {

    private static final TypeReference<List<Long>> RECIPIENT_LIST = new TypeReference<>() {
    };

    private final InterviewOutboxRepository repository;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;

    @Transactional
    public void deliver(Long id) {
        InterviewOutboxEvent event = repository.findForDelivery(id).orElse(null);
        if (event == null || event.getDeliveredAt() != null) {
            return;
        }

        try {
            List<Long> recipients = objectMapper.readValue(event.getRecipientIds(), RECIPIENT_LIST);
            for (Long userId : recipients) {
                notificationService.createOnce(
                        userId,
                        event.getEventKey() + "_" + userId,
                        event.getTitle(),
                        event.getMessage(),
                        event.getTargetUrl());
            }
        } catch (IOException failure) {
            throw new IllegalStateException("Unable to read mock interview outbox recipients", failure);
        }

        event.setDeliveredAt(Instant.now());
        repository.saveAndFlush(event);
    }
}
