package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.system.interview.domain.InterviewOutboxEvent;
import com.example.starter_project_2025.system.interview.repository.InterviewOutboxRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "app.interview.outbox.enabled", havingValue = "true", matchIfMissing = true)
public class InterviewOutboxDispatcher {

    private final InterviewOutboxRepository repository;
    private final InterviewOutboxDelivery delivery;

    @Scheduled(fixedDelayString = "${app.interview.outbox.poll-interval-ms:5000}")
    public void dispatchPending() {
        for (InterviewOutboxEvent event : repository.findTop25ByDeliveredAtIsNullOrderByIdAsc()) {
            try {
                delivery.deliver(event.getId());
            } catch (RuntimeException failure) {
                log.warn("Mock interview outbox event {} will be retried", event.getEventKey(), failure);
            }
        }
    }
}
