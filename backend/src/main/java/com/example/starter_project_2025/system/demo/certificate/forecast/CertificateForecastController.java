package com.example.starter_project_2025.system.demo.certificate.forecast;

import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastDTO.*;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/certificates/forecast")
@RequiredArgsConstructor
@Tag(
        name = "Certificate Forecast",
        description = "AI-powered certificate completion prediction, early warning, and learner insights"
)
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'CLASS_ADMIN', 'PROGRAM_MANAGER') or hasAuthority('COURSE_REPORT_READ') or hasAuthority('CERTIFICATE_UPDATE')")
public class CertificateForecastController {

    private final CertificateForecastService forecastService;

    @GetMapping("/overview")
    @Operation(summary = "Get certificate forecast overview metrics and issuance projection series")
    public ForecastOverviewResponse getOverview(
            @RequestParam(required = false) Long courseId,
            @RequestParam(defaultValue = "30") Integer horizonDays
    ) {
        return forecastService.getOverview(courseId, horizonDays);
    }

    @GetMapping("/learners")
    @Operation(summary = "List active uncertified learners with completion/certificate probabilities and risk levels")
    public LearnerPredictionPageResponse getLearnerPredictions(
            @RequestParam(required = false) Long courseId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) PredictionRiskLevel riskLevel,
            @RequestParam(defaultValue = "risk") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return forecastService.getLearnerPredictions(courseId, search, riskLevel, sortBy, sortDir, page, size);
    }

    @GetMapping("/learners/{enrollmentId}")
    @Operation(summary = "Get detailed learning metrics, prediction factors, and snapshot history for an enrollment")
    public LearnerPredictionDetailResponse getLearnerDetail(@PathVariable Long enrollmentId) {
        return forecastService.getLearnerDetail(enrollmentId);
    }

    @GetMapping("/learners/{enrollmentId}/history")
    @Operation(summary = "Get historical prediction snapshots for an enrollment")
    public List<PredictionHistoryPoint> getLearnerHistory(@PathVariable Long enrollmentId) {
        return forecastService.getLearnerHistory(enrollmentId);
    }

    @GetMapping("/learners/{enrollmentId}/ai-insights")
    @Operation(summary = "Get AI explanation and actionable recommendations grounded in prediction engine output")
    public AiInsightResponse getAiInsight(@PathVariable Long enrollmentId) {
        return forecastService.getAiInsight(enrollmentId);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Recalculate and persist daily certificate prediction snapshots")
    public RefreshForecastResponse refreshPredictions(
            @RequestParam(required = false) Long courseId
    ) {
        return forecastService.refreshPredictions(courseId);
    }

    @PostMapping("/learners/{enrollmentId}/remind")
    @Operation(summary = "Send an in-app learning reminder notification to an at-risk learner")
    public ReminderResponse sendReminder(
            @PathVariable Long enrollmentId,
            @RequestBody(required = false) ReminderRequest request
    ) {
        return forecastService.sendLearnerReminder(
                enrollmentId,
                request == null ? null : request.message()
        );
    }

    @PostMapping("/remind-bulk")
    @Operation(summary = "Send in-app learning reminders in bulk to at-risk learners")
    public BulkReminderResponse sendBulkReminders(
            @RequestBody(required = false) BulkReminderRequest request
    ) {
        return forecastService.sendBulkReminders(request);
    }

    @GetMapping(value = "/learners/export", produces = "text/csv; charset=UTF-8")
    @Operation(summary = "Export filtered learner forecast & at-risk report as UTF-8 CSV")
    public ResponseEntity<byte[]> exportLearnersCsv(
            @RequestParam(required = false) Long courseId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) PredictionRiskLevel riskLevel,
            @RequestParam(defaultValue = "risk") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir
    ) {
        byte[] csv = forecastService.exportLearnersCsv(courseId, search, riskLevel, sortBy, sortDir);
        String filename = "certificate-forecast-learners-" + LocalDate.now() + ".csv";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(new MediaType("text", "csv", StandardCharsets.UTF_8));
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename).build());
        return ResponseEntity.ok().headers(headers).body(csv);
    }
}
