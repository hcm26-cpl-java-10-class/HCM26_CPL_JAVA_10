package com.example.starter_project_2025.system.exam.ai;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.PickItem;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveRequest;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveResponse;
import com.example.starter_project_2025.system.exam.core.domain.Exam;
import com.example.starter_project_2025.system.exam.core.domain.ExamCategory;
import com.example.starter_project_2025.system.exam.core.domain.ExamRepository;
import com.example.starter_project_2025.system.exam.core.domain.ExamStatus;
import com.example.starter_project_2025.system.exam.core.domain.ExamType;
import com.example.starter_project_2025.system.exam.core.dto.ExamDTO;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Create-with-AI against the real database: bank questions are picked and copied into the new exam. */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Transactional
class VoiceExamPersistenceIntegrationTest {

    @Autowired
    private VoiceExamService voiceExamService;

    @Autowired
    private QuestionRepository questionRepository;

    @Autowired
    private ExamRepository examRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private UserRepository userRepository;

    @BeforeEach
    void loginAsTeacher() {
        Role teacherRole = roleRepository.findByName("TEACHER").orElseGet(() -> roleRepository.save(Role.builder().name("TEACHER").build()));
        User teacher = userRepository.findByEmail("voice_teacher@example.com").orElseGet(() -> userRepository.save(User.builder()
                .email("voice_teacher@example.com")
                .firstName("Voice")
                .lastName("Teacher")
                .passwordHash("hashed")
                .roles(Set.of(teacherRole))
                .isActive(true)
                .isGuest(false)
                .locked(false)
                .build()));
        UserPrincipal principal = new UserPrincipal(teacher, List.of(
                new SimpleGrantedAuthority("EXAM_CREATE"),
                new SimpleGrantedAuthority("EXAM_READ"),
                new SimpleGrantedAuthority("EXAM_UPDATE"),
                new SimpleGrantedAuthority("ROLE_TEACHER")));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @Test
    @DisplayName("Create with AI copies active bank questions matching the criteria into the new exam")
    void copiesMatchingBankQuestionsIntoExam() {
        String topic = uniqueTopic();
        saveBankQuestion(topic, Difficulty.EASY);
        saveBankQuestion(topic, Difficulty.EASY);
        saveBankQuestion(topic, Difficulty.HARD);

        SaveResponse response = voiceExamService.saveDraft("ai-key-" + UUID.randomUUID(),
                aiSaveRequest(List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 2, Difficulty.EASY)), topic));

        assertEquals(2, response.addedCount());
        Exam exam = examRepository.findById(response.examId()).orElseThrow();
        assertEquals(2, exam.getQuestions().size());
        exam.getQuestions().forEach(q -> assertEquals(Difficulty.EASY, q.getDifficulty()));
    }

    @Test
    @DisplayName("Create with AI creates no exam when the bank has too few matching questions")
    void rollsBackWhenBankIsShort() {
        String topic = uniqueTopic();
        saveBankQuestion(topic, Difficulty.EASY);
        long examsBefore = examRepository.count();

        assertThrows(BadRequestException.class, () -> voiceExamService.saveDraft("ai-key-" + UUID.randomUUID(),
                aiSaveRequest(List.of(new PickItem(QuestionType.MULTIPLE_CHOICE, 2, null)), topic)));

        assertEquals(examsBefore, examRepository.count());
    }

    private static String uniqueTopic() {
        return "topic-" + UUID.randomUUID();
    }

    private void saveBankQuestion(String topic, Difficulty difficulty) {
        Question q = new Question();
        q.setContent("Bank question " + UUID.randomUUID());
        q.setType(QuestionType.MULTIPLE_CHOICE);
        q.setDifficulty(difficulty);
        q.setTopic(topic);
        q.setPoints(1);
        q.setIsActive(true);
        questionRepository.save(q);
    }

    private SaveRequest aiSaveRequest(List<PickItem> picks, String topic) {
        ExamDTO exam = new ExamDTO();
        exam.setTitle("AI exam " + UUID.randomUUID());
        exam.setDurationMinutes(30);
        exam.setExamType(ExamType.MULTIPLE_CHOICE);
        exam.setCategory(ExamCategory.QUIZ);
        exam.setStatus(ExamStatus.DRAFT);
        return new SaveRequest(exam, picks, topic);
    }
}
