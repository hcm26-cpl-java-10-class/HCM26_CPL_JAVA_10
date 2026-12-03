package com.example.starter_project_2025.system.exam.ai;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.PickItem;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveResponse;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveRequest;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SuggestResponse;
import com.example.starter_project_2025.system.exam.core.domain.ExamCategory;
import com.example.starter_project_2025.system.exam.core.domain.ExamStatus;
import com.example.starter_project_2025.system.exam.core.domain.ExamType;
import com.example.starter_project_2025.system.exam.core.dto.ExamDTO;
import com.example.starter_project_2025.system.exam.core.service.ExamServiceImpl;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class VoiceExamServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final AiGradingProperties props = new AiGradingProperties();
    private final VoiceExamService service =
            new VoiceExamService(props, null, null, null, null, null, mapper);

    VoiceExamServiceTest() {
        props.setEnabled(false);
    }

    @Test
    void sanitizeDropsInvalidValuesAndTypesNotAllowedByExamType() throws Exception {
        String json = """
                {"title":"Quiz Java","durationMinutes":9999,"examType":"MULTIPLE_CHOICE","category":"QUIZ",
                 "requests":[{"type":"MULTIPLE_CHOICE","count":50,"points":2},{"type":"ESSAY","count":2},{"type":"BAD","count":1}]}
                """;
        SuggestResponse r = service.sanitize(mapper.readTree(json), null);
        assertNull(r.examSuggestion().durationMinutes());
        assertEquals("MISSING", r.fieldSources().get("durationMinutes"));
        assertEquals(1, r.generationSuggestion().requests().size());
        assertEquals(20, r.generationSuggestion().requests().get(0).getCount());
    }

    @Test
    void textFallbackExtractsDurationAndCountsButNotFormatOrDates() {
        SuggestResponse r = service.suggest("Tạo đề 45 phút gồm 10 câu trắc nghiệm và 2 câu tự luận");
        assertEquals(45, r.examSuggestion().durationMinutes());
        assertNull(r.examSuggestion().examType());
        assertNull(r.examSuggestion().startTime());
        assertEquals("MISSING", r.fieldSources().get("examType"));
        assertEquals(2, r.generationSuggestion().requests().size());
        assertEquals("FALLBACK", r.provider());
    }

    @Test
    void sanitizeKeepsStatedWindowAndDropsEndBeforeStart() throws Exception {
        SuggestResponse ok = service.sanitize(mapper.readTree(
                "{\"startTime\":\"2026-12-05T09:00\",\"endTime\":\"2026-12-05T10:00\",\"requests\":[]}"), null);
        assertEquals("2026-12-05T09:00", ok.examSuggestion().startTime());
        assertEquals("2026-12-05T10:00", ok.examSuggestion().endTime());
        assertEquals("AI", ok.fieldSources().get("endTime"));

        SuggestResponse bad = service.sanitize(mapper.readTree(
                "{\"startTime\":\"2026-12-05T10:00\",\"endTime\":\"2026-12-05T09:00\",\"requests\":[]}"), null);
        assertEquals("2026-12-05T10:00", bad.examSuggestion().startTime());
        assertNull(bad.examSuggestion().endTime());
    }

    @Test
    void sanitizeDerivesDurationFromStatedWindow() throws Exception {
        SuggestResponse noDuration = service.sanitize(mapper.readTree(
                "{\"startTime\":\"2026-12-05T09:00\",\"endTime\":\"2026-12-05T09:30\",\"requests\":[]}"), null);
        assertEquals(30, noDuration.examSuggestion().durationMinutes());

        SuggestResponse tooLong = service.sanitize(mapper.readTree(
                "{\"durationMinutes\":60,\"startTime\":\"2026-12-05T09:00\",\"endTime\":\"2026-12-05T09:30\",\"requests\":[]}"), null);
        assertEquals(30, tooLong.examSuggestion().durationMinutes());

        SuggestResponse fits = service.sanitize(mapper.readTree(
                "{\"durationMinutes\":20,\"startTime\":\"2026-12-05T09:00\",\"endTime\":\"2026-12-05T09:30\",\"requests\":[]}"), null);
        assertEquals(20, fits.examSuggestion().durationMinutes());
    }

    @Test
    void transcribeRejectsBadAudioAndRequiresGemini() {
        MockMultipartFile bad = new MockMultipartFile("audio", "a.txt", "text/plain", new byte[10]);
        assertThrows(BadRequestException.class, () -> service.transcribe(bad));
        MockMultipartFile big = new MockMultipartFile("audio", "a.webm", "audio/webm",
                new byte[(int) VoiceExamService.MAX_AUDIO_BYTES + 1]);
        assertThrows(BadRequestException.class, () -> service.transcribe(big));
        MockMultipartFile ok = new MockMultipartFile("audio", "a.webm", "audio/webm", new byte[10]);
        assertThrows(BadRequestException.class, () -> service.transcribe(ok));
        assertThrows(BadRequestException.class, () -> service.transcribe(null));
    }

    @Test
    void validateSaveRejectsTypesNotAllowedByExamTypeAndDuplicateOrOversizedPicks() {
        ExamDTO exam = new ExamDTO();
        exam.setTitle("T");
        exam.setDurationMinutes(30);
        exam.setExamType(ExamType.MULTIPLE_CHOICE);
        exam.setCategory(ExamCategory.QUIZ);
        assertThrows(BadRequestException.class, () -> service.validateSave(new SaveRequest(exam,
                List.of(new PickItem(QuestionType.ESSAY, 1, null)), null)));
        assertThrows(BadRequestException.class, () -> service.validateSave(new SaveRequest(exam,
                List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 1, null), new PickItem(QuestionType.MULTIPLE_CHOICE, 1, null)), null)));
        assertThrows(BadRequestException.class, () -> service.validateSave(new SaveRequest(exam,
                List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 25, null)), null)));
        assertDoesNotThrow(() -> service.validateSave(new SaveRequest(exam,
                List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 3, null)), null)));
    }

    @Test
    void saveAllowsExamWithoutPicksForDraftAndPublished() {
        ExamDTO exam = new ExamDTO();
        exam.setTitle("T");
        exam.setDurationMinutes(30);
        exam.setExamType(ExamType.MULTIPLE_CHOICE);
        exam.setCategory(ExamCategory.QUIZ);
        exam.setStatus(ExamStatus.DRAFT);
        assertDoesNotThrow(() -> service.validateSave(new SaveRequest(exam, List.of(), null)));
        exam.setStatus(ExamStatus.PUBLISHED);
        assertDoesNotThrow(() -> service.validateSave(new SaveRequest(exam, List.of(), null)));
    }

    @Test
    void pickFromBankFiltersByDifficultyAndTopicAndPassesIdsToExamCreate() {
        QuestionRepository questions = mock(QuestionRepository.class);
        Question easy = bankQuestion(1L, Difficulty.EASY, "Java");
        Question medium = bankQuestion(2L, Difficulty.MEDIUM, "java");
        Question otherTopic = bankQuestion(3L, Difficulty.MEDIUM, "Spring");
        when(questions.findBankCandidates(QuestionType.MULTIPLE_CHOICE)).thenReturn(List.of(easy, medium, otherTopic));
        VoiceExamService withBank = new VoiceExamService(props, null, null, questions, null, null, mapper);

        List<Long> picked = withBank.pickFromBank(new SaveRequest(new ExamDTO(),
                List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 1, Difficulty.MEDIUM)), "JAVA"));

        assertEquals(List.of(2L), picked);
    }

    @Test
    void pickFromBankFailsWithShortageInsteadOfCreatingPartialExam() {
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.findBankCandidates(QuestionType.ESSAY)).thenReturn(List.of(bankQuestion(5L, Difficulty.HARD, null)));
        VoiceExamService withBank = new VoiceExamService(props, null, null, questions, null, null, mapper);

        assertThrows(BadRequestException.class, () -> withBank.pickFromBank(new SaveRequest(new ExamDTO(),
                List.of(new PickItem(QuestionType.ESSAY, 3, null)), null)));
    }

    @Test
    void persistCreatesExamWithPickedBankQuestionIds() {
        ExamServiceImpl examService = mock(ExamServiceImpl.class);
        QuestionRepository questions = mock(QuestionRepository.class);
        ExamDTO created = new ExamDTO();
        created.setId(7L);
        when(examService.create(any(ExamDTO.class))).thenReturn(created);
        when(questions.findBankCandidates(QuestionType.MULTIPLE_CHOICE)).thenReturn(List.of(bankQuestion(9L, Difficulty.EASY, null)));
        VoiceExamService withMocks = new VoiceExamService(props, null, examService, questions, null, null, mapper);

        ExamDTO exam = new ExamDTO();
        exam.setTitle("  T  ");
        exam.setDurationMinutes(60);
        exam.setExamType(ExamType.MULTIPLE_CHOICE);
        exam.setCategory(ExamCategory.QUIZ);
        exam.setStatus(ExamStatus.PUBLISHED);

        SaveResponse response = withMocks.persist(new SaveRequest(exam,
                List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 1, null)), null));

        assertEquals(7L, response.examId());
        assertEquals(1, response.addedCount());
        ArgumentCaptor<ExamDTO> sent = ArgumentCaptor.forClass(ExamDTO.class);
        verify(examService).create(sent.capture());
        assertEquals(List.of(9L), sent.getValue().getQuestionIds());
        assertEquals("T", sent.getValue().getTitle());
    }

    @Test
    void persistWithoutPicksSendsNoQuestionIds() {
        ExamServiceImpl examService = mock(ExamServiceImpl.class);
        ExamDTO created = new ExamDTO();
        created.setId(8L);
        when(examService.create(any(ExamDTO.class))).thenReturn(created);
        VoiceExamService withMocks = new VoiceExamService(props, null, examService, null, null, null, mapper);

        ExamDTO exam = new ExamDTO();
        exam.setTitle("T");
        exam.setDurationMinutes(60);
        exam.setExamType(ExamType.MULTIPLE_CHOICE);
        exam.setCategory(ExamCategory.QUIZ);

        assertEquals(0, withMocks.persist(new SaveRequest(exam, List.of(), null)).addedCount());
        ArgumentCaptor<ExamDTO> sent = ArgumentCaptor.forClass(ExamDTO.class);
        verify(examService).create(sent.capture());
        assertNull(sent.getValue().getQuestionIds());
    }

    private Question bankQuestion(Long id, Difficulty difficulty, String topic) {
        Question q = new Question();
        q.setId(id);
        q.setType(QuestionType.MULTIPLE_CHOICE);
        q.setDifficulty(difficulty);
        q.setTopic(topic);
        return q;
    }
}
