package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptRepository;
import com.example.starter_project_2025.system.exam.core.domain.Exam;
import com.example.starter_project_2025.system.exam.core.domain.ExamRepository;
import com.example.starter_project_2025.system.exam.interview.domain.ExamInterviewQuestion;
import com.example.starter_project_2025.system.exam.interview.domain.ExamInterviewQuestionRepository;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewQuestionStatus;
import com.example.starter_project_2025.system.exam.interview.dto.CreateInterviewQuestionRequest;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewAttemptSummaryDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewQuestionDTO;
import com.example.starter_project_2025.system.exam.interview.dto.StudentInterviewQuestionDTO;
import com.example.starter_project_2025.system.exam.interview.dto.StudentInterviewSessionDTO;
import com.example.starter_project_2025.system.exam.interview.dto.UpdateInterviewQuestionRequest;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptStatus;
import com.example.starter_project_2025.system.exam.invitation.domain.Invitation;
import com.example.starter_project_2025.system.exam.invitation.domain.InvitationRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ExamInterviewService {

    private final ExamRepository examRepository;
    private final ExamAttemptRepository attemptRepository;
    private final QuestionRepository questionRepository;
    private final ExamInterviewQuestionRepository interviewQuestionRepository;
    private final InvitationRepository invitationRepository;

    @Transactional
    public List<InterviewAttemptSummaryDTO> listAttempts(Long examId) {
        Exam exam = ensureExamExists(examId);

        // 1. Tự động khởi tạo phiên phỏng vấn (Attempt) cho các sinh viên được mời nhưng chưa có attempt
        List<Invitation> invitations = invitationRepository.findByExamId(examId);
        for (Invitation inv : invitations) {
            if ("INTERVIEW".equalsIgnoreCase(inv.getInvitationType()) && inv.getUser() != null) {
                User student = inv.getUser();
                boolean hasAttempt = attemptRepository.findAllByExam_IdAndStudent_IdOrderByAttemptNumberAsc(examId, student.getId())
                        .stream().anyMatch(a -> Boolean.TRUE.equals(a.getIsActive()));
                if (!hasAttempt) {
                    ExamAttempt newAttempt = new ExamAttempt();
                    newAttempt.setExam(exam);
                    newAttempt.setStudent(student);
                    newAttempt.setAttemptNumber(1);
                    newAttempt.setStatus(ExamAttemptStatus.IN_PROGRESS);
                    newAttempt.setStartedAt(Instant.now());
                    newAttempt.setIsActive(true);
                    attemptRepository.save(newAttempt);
                }
            }
        }

        return attemptRepository.findAllByExam_Id(examId).stream()
                .filter(a -> Boolean.TRUE.equals(a.getIsActive()))
                .sorted(Comparator.comparing(ExamAttempt::getStartedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(attempt -> {
                    long qCount = interviewQuestionRepository.countByExam_IdAndAttempt_IdAndIsActiveTrue(examId, attempt.getId());
                    String name = attempt.getStudent() != null ? attempt.getStudent().getFullName() : "Unknown";
                    String email = attempt.getStudent() != null ? attempt.getStudent().getEmail() : "";
                    Long studentId = attempt.getStudent() != null ? attempt.getStudent().getId() : null;
                    return new InterviewAttemptSummaryDTO(
                            attempt.getId(),
                            examId,
                            studentId,
                            name,
                            email,
                            attempt.getStatus().name(),
                            attempt.getStartedAt(),
                            attempt.getFinalScore(),
                            qCount
                    );
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewQuestionDTO> listQuestions(Long examId, Long attemptId) {
        ensureAttemptBelongsToExam(examId, attemptId);
        return interviewQuestionRepository
                .findAllByExam_IdAndAttempt_IdAndIsActiveTrueOrderByAskedOrderAscIdAsc(examId, attemptId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public InterviewQuestionDTO addQuestion(Long examId, Long attemptId, CreateInterviewQuestionRequest request) {
        Exam exam = ensureExamExists(examId);
        ExamAttempt attempt = ensureAttemptBelongsToExam(examId, attemptId);

        String text = request.questionText() != null ? request.questionText().trim() : "";
        String type = request.questionType() != null && !request.questionType().isBlank()
                ? request.questionType().trim()
                : "ORAL";
        String topic = request.topic() != null && !request.topic().isBlank()
                ? request.topic().trim()
                : null;
        BigDecimal maxScore = request.maxScore() != null ? request.maxScore() : BigDecimal.TEN;

        if (request.sourceQuestionId() != null) {
            Question source = questionRepository.findById(request.sourceQuestionId())
                    .orElseThrow(() -> new ResourceNotFoundException("Source question not found"));
            if (text.isEmpty()) {
                text = source.getContent();
            }
            if (request.questionType() == null || request.questionType().isBlank()) {
                type = source.getType().name();
            }
            if (topic == null) {
                topic = source.getTopic();
            }
            if (request.maxScore() == null && source.getPoints() > 0) {
                maxScore = BigDecimal.valueOf(source.getPoints());
            }
        }

        if (text.isEmpty()) {
            throw new BadRequestException("Question text is required when no sourceQuestionId is provided");
        }

        long currentCount = interviewQuestionRepository.countByExam_IdAndAttempt_IdAndIsActiveTrue(examId, attemptId);

        ExamInterviewQuestion entity = new ExamInterviewQuestion();
        entity.setExam(exam);
        entity.setAttempt(attempt);
        entity.setSourceQuestionId(request.sourceQuestionId());
        entity.setQuestionText(text);
        entity.setQuestionType(type);
        entity.setTopic(topic);
        entity.setMaxScore(maxScore);
        entity.setAskedOrder((int) currentCount + 1);
        entity.setStatus(InterviewQuestionStatus.ASKING);

        return toDto(interviewQuestionRepository.save(entity));
    }

    @Transactional
    public InterviewQuestionDTO updateQuestion(
            Long examId,
            Long attemptId,
            Long questionId,
            UpdateInterviewQuestionRequest request
    ) {
        ExamInterviewQuestion entity = interviewQuestionRepository
                .findByIdAndExam_IdAndAttempt_IdAndIsActiveTrue(questionId, examId, attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview question not found"));

        if (request.questionText() != null && !request.questionText().trim().isEmpty()) {
            entity.setQuestionText(request.questionText().trim());
        }
        if (request.maxScore() != null) {
            entity.setMaxScore(request.maxScore());
        }
        if (request.score() != null) {
            if (request.score().compareTo(entity.getMaxScore()) > 0) {
                throw new BadRequestException("Score cannot exceed maxScore (" + entity.getMaxScore() + ")");
            }
            entity.setScore(request.score());
        }
        if (request.status() != null) {
            entity.setStatus(request.status());
        }
        if (request.interviewerNote() != null) {
            entity.setInterviewerNote(request.interviewerNote());
        }

        return toDto(interviewQuestionRepository.save(entity));
    }

    @Transactional
    public void deleteQuestion(Long examId, Long attemptId, Long questionId) {
        ExamInterviewQuestion entity = interviewQuestionRepository
                .findByIdAndExam_IdAndAttempt_IdAndIsActiveTrue(questionId, examId, attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview question not found"));
        entity.setIsActive(false);
        interviewQuestionRepository.save(entity);
    }

    @Transactional
    public StudentInterviewSessionDTO getStudentCurrentInterview(Long examId, UserPrincipal principal) {
        if (principal == null || principal.getUser() == null) {
            throw new AccessDeniedException("Authentication required");
        }
        Exam exam = ensureExamExists(examId);
        Long studentId = principal.getUser().getId();

        List<ExamAttempt> attempts = attemptRepository
                .findAllByExam_IdAndStudent_IdOrderByAttemptNumberAsc(examId, studentId)
                .stream()
                .filter(a -> Boolean.TRUE.equals(a.getIsActive()))
                .toList();

        ExamAttempt currentAttempt;
        if (attempts.isEmpty()) {
            // Kiểm tra sinh viên có lời mời phỏng vấn không
            boolean hasInvitation = invitationRepository.findByExamIdAndUserId(examId, studentId).isPresent();
            if (!hasInvitation) {
                throw new ResourceNotFoundException("No invitation or active exam attempt found for interview");
            }
            // Khởi tạo phiên phỏng vấn mới giống Google Meet
            currentAttempt = new ExamAttempt();
            currentAttempt.setExam(exam);
            currentAttempt.setStudent(principal.getUser());
            currentAttempt.setAttemptNumber(1);
            currentAttempt.setStatus(ExamAttemptStatus.IN_PROGRESS);
            currentAttempt.setStartedAt(Instant.now());
            currentAttempt.setIsActive(true);
            currentAttempt = attemptRepository.save(currentAttempt);
        } else {
            currentAttempt = attempts.get(attempts.size() - 1);
        }

        List<StudentInterviewQuestionDTO> questions = interviewQuestionRepository
                .findAllByExam_IdAndAttempt_IdAndIsActiveTrueOrderByAskedOrderAscIdAsc(examId, currentAttempt.getId())
                .stream()
                .map(this::toStudentDto)
                .toList();

        StudentInterviewQuestionDTO activeQuestion = questions.stream()
                .filter(q -> q.status() == InterviewQuestionStatus.ASKING)
                .reduce((first, second) -> second)
                .orElse(null);

        return new StudentInterviewSessionDTO(
                exam.getId(),
                exam.getTitle(),
                currentAttempt.getId(),
                currentAttempt.getStatus().name(),
                activeQuestion,
                questions
        );
    }

    private Exam ensureExamExists(Long examId) {
        return examRepository.findById(examId)
                .filter(e -> Boolean.TRUE.equals(e.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Exam not found"));
    }

    private ExamAttempt ensureAttemptBelongsToExam(Long examId, Long attemptId) {
        ExamAttempt attempt = attemptRepository.findById(attemptId)
                .filter(a -> Boolean.TRUE.equals(a.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Attempt not found"));
        if (attempt.getExam() == null || !attempt.getExam().getId().equals(examId)) {
            throw new BadRequestException("Attempt does not belong to this exam");
        }
        return attempt;
    }

    private StudentInterviewQuestionDTO toStudentDto(ExamInterviewQuestion entity) {
        return new StudentInterviewQuestionDTO(
                entity.getId(),
                entity.getExam().getId(),
                entity.getAttempt().getId(),
                entity.getQuestionText(),
                entity.getQuestionType(),
                entity.getTopic(),
                entity.getAskedOrder(),
                entity.getStatus(),
                entity.getCreatedAt()
        );
    }

    private InterviewQuestionDTO toDto(ExamInterviewQuestion entity) {
        return new InterviewQuestionDTO(
                entity.getId(),
                entity.getExam().getId(),
                entity.getAttempt().getId(),
                entity.getSourceQuestionId(),
                entity.getQuestionText(),
                entity.getQuestionType(),
                entity.getTopic(),
                entity.getAskedOrder(),
                entity.getMaxScore(),
                entity.getScore(),
                entity.getStatus(),
                entity.getInterviewerNote(),
                entity.getCreatedAt()
        );
    }
}
