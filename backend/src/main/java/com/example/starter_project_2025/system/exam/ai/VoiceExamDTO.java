package com.example.starter_project_2025.system.exam.ai;

import com.example.starter_project_2025.system.exam.ai.AiQuestionGeneratorDTO.QuestionTypeRequestItem;
import com.example.starter_project_2025.system.exam.core.domain.ExamCategory;
import com.example.starter_project_2025.system.exam.core.domain.ExamType;
import com.example.starter_project_2025.system.exam.core.dto.ExamDTO;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;

public final class VoiceExamDTO {

    private VoiceExamDTO() {
    }

    /** startTime/endTime use the form format yyyy-MM-ddTHH:mm (local time), or null when not stated. */
    public record ExamSuggestion(
            String title,
            Integer durationMinutes,
            ExamType examType,
            ExamCategory category,
            String startTime,
            String endTime
    ) {
    }

    public record GenerationSuggestion(
            String topic,
            String language,
            List<QuestionTypeRequestItem> requests
    ) {
    }

    /** fieldSources: field name -> AI | DEFAULT | MISSING. */
    public record SuggestResponse(
            String transcript,
            ExamSuggestion examSuggestion,
            GenerationSuggestion generationSuggestion,
            Map<String, String> fieldSources,
            String courseMention,
            String provider
    ) {
    }

    public record TranscribeResponse(String transcript) {
    }

    public record SuggestRequest(String transcript) {
    }

    /** Criteria for one question type. Difficulty null = any; the server picks from the question bank. */
    public record PickItem(
            @NotNull QuestionType type,
            @Min(0) @Max(20) int count,
            Difficulty difficulty
    ) {
    }

    /** Same exam body as the manual create form, plus the bank selection criteria. */
    public record SaveRequest(
            @NotNull @Valid ExamDTO exam,
            @NotNull @Size(max = 3) @Valid List<PickItem> picks,
            @Size(max = 200) String topic
    ) {
    }

    public record SaveResponse(Long examId, String status, int addedCount) {
    }
}
