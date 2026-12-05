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
public class RecordedInterviewAnalysisJobWorker {

    private final RecordedInterviewService service;
    private final RecordedInterviewAiService aiService;

    @Scheduled(fixedDelayString = "${app.interview.analysis.poll-interval-ms:5000}")
    public void processNextJob() {
        Long invitationId = service.claimNextAnalysisJob();
        if (invitationId == null) return;

        try {
            RecordedInterviewService.AnalysisRequest request = service.loadAnalysisRequest(invitationId);
            var analysis = aiService.analyze(
                    request.video(), request.questions(), request.rubric(), request.focusViolationCount());
            service.completeAnalysis(invitationId, analysis);
        } catch (RuntimeException failure) {
            service.failAnalysis(invitationId, failure);
            log.error("Recorded interview AI analysis job {} failed: {}", invitationId, failure.getMessage());
        }
    }
}
