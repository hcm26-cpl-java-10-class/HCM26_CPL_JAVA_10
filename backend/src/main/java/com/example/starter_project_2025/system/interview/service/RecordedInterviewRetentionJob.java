package com.example.starter_project_2025.system.interview.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "app.interview.recordings.enabled", havingValue = "true", matchIfMissing = true)
public class RecordedInterviewRetentionJob {

    private final RecordedInterviewService service;

    @Scheduled(fixedDelayString = "${app.interview.recordings.cleanup-interval-ms:3600000}")
    public void removeExpiredRecordings() {
        int expired = service.expireInvitationsAndDeleteVideos();
        if (expired > 0) log.info("Expired {} recorded interview invitation(s)", expired);
    }
}
