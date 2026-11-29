package com.example.starter_project_2025.system.calendar;

import com.example.starter_project_2025.system.external_api.ExternalApiService;
import com.example.starter_project_2025.system.demo.session.SessionService.CalendarScope;
import com.example.starter_project_2025.system.external_api.dto.ExternalTrainerDTO;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.trainer.TrainerRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Resolves trainer IDs separately for each directory and the user's active class enrollments.
 *
 * Matching is strictly by normalized email — never by numeric User.id equality or display name.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class CalendarPersonalScopeResolver {

    ExternalApiService externalApiService;
    ClassEnrollmentRepository classEnrollmentRepository;
    TrainerRepository trainers;

    public CalendarScope resolveFor(User user) {
        if (user == null || user.getEmail() == null || user.getEmail().isBlank()) {
            return new CalendarScope(Set.of(), Set.of(), Set.of());
        }

        String normalizedEmail = user.getEmail().trim().toLowerCase(Locale.ROOT);
        return new CalendarScope(Set.copyOf(trainers.findActiveRecordIdsByNormalizedEmail(normalizedEmail)),
                resolveExternalTrainerIds(normalizedEmail), resolveEnrolledClassIds(normalizedEmail));
    }

    private Set<Long> resolveExternalTrainerIds(String normalizedEmail) {
        Set<Long> matched = new LinkedHashSet<>();
        try {
            List<ExternalTrainerDTO> externalTrainers = externalApiService.fetchTrainers(null);
            if (externalTrainers == null) {
                return matched;
            }
            for (ExternalTrainerDTO trainer : externalTrainers) {
                if (trainer == null || trainer.getId() == null || trainer.getEmail() == null || trainer.getEmail().isBlank()) {
                    continue;
                }
                if (normalizedEmail.equals(trainer.getEmail().trim().toLowerCase(Locale.ROOT))) {
                    matched.add(trainer.getId());
                }
            }
        } catch (RuntimeException ex) {
            log.warn("Unable to resolve external trainer identity for personal calendar: {}", ex.getMessage());
        }
        return matched;
    }

    private Set<Long> resolveEnrolledClassIds(String normalizedEmail) {
        Set<Long> matched = new LinkedHashSet<>();
        List<ClassEnrollment> enrollments =
                classEnrollmentRepository.findActiveByPersonalEmailsIgnoreCase(List.of(normalizedEmail));
        if (enrollments == null) {
            return matched;
        }
        for (ClassEnrollment enrollment : enrollments) {
            if (enrollment == null
                    || !Boolean.TRUE.equals(enrollment.getIsActive())
                    || enrollment.getStatus() != ClassEnrollment.Status.ACTIVE
                    || enrollment.getTrainingClass() == null
                    || enrollment.getTrainingClass().getId() == null
                    || !Boolean.TRUE.equals(enrollment.getTrainingClass().getIsActive())) {
                continue;
            }
            matched.add(enrollment.getTrainingClass().getId());
        }
        return matched;
    }
}
