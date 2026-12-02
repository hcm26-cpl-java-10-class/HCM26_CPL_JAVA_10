package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewAnalysisStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:mock-interview-repository;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class MockInterviewRepositoryTest {

    @Autowired
    private MockInterviewRepository repository;
    @Autowired
    private RecordedInterviewInvitationRepository invitationRepository;
    @Autowired
    private UserRepository userRepository;

    @Test
    void scheduleConflictQueryRunsAgainstJpaSchema() {
        assertTrue(repository.findPotentialScheduleConflicts(
                1L,
                2L,
                3L,
                Instant.parse("2030-01-01T09:00:00Z"),
                Instant.parse("2030-01-01T11:00:00Z"),
                InterviewSessionStatus.CANCELLED).isEmpty());
    }

    @Test
    void durableAnalysisQueueQueryRunsAgainstJpaSchema() {
        assertTrue(invitationRepository.findNextAnalysisJobs(
                RecordedInterviewStatus.SUBMITTED,
                RecordedInterviewAnalysisStatus.QUEUED,
                RecordedInterviewAnalysisStatus.RETRY_WAIT,
                RecordedInterviewAnalysisStatus.PROCESSING,
                Instant.now(),
                PageRequest.of(0, 1)).isEmpty());
    }

    @Test
    void activeReviewerSearchQueryRunsAgainstJpaSchema() {
        assertTrue(userRepository.searchActiveInterviewReviewersByTenantId(
                1L, null, PageRequest.of(0, 10)).isEmpty());
    }
}
