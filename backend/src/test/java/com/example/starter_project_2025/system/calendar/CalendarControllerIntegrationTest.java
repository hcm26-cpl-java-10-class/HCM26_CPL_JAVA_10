package com.example.starter_project_2025.system.calendar;

import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.demo.session.Session;
import com.example.starter_project_2025.system.demo.session.SessionDTO;
import com.example.starter_project_2025.system.demo.session.SessionRepository;
import com.example.starter_project_2025.system.external_api.LocalExternalApiService;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.subject.Subject;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.trainer.Trainer;
import com.example.starter_project_2025.system.trainer.TrainerRepository;
import com.example.starter_project_2025.system.trainer.TrainerStatus;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "local"})
@TestPropertySource(properties = "app.seed.team-allocation.enabled=false")
@Transactional
class CalendarControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SessionRepository sessionRepository;

    @Autowired
    private RefreshTokenService refreshTokenService;

    @Autowired
    private UserDetailsService userDetailsService;

    @Autowired
    private LocalExternalApiService localExternalApiService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private TrainingClassRepository trainingClassRepository;

    @Autowired
    private ClassEnrollmentRepository classEnrollmentRepository;

    @Autowired
    private TrainerRepository trainerRepository;

    @Autowired
    private SubjectRepository subjectRepository;

    private String adminToken;

    @BeforeEach
    void setUp() {
        UserDetails admin = userDetailsService.loadUserByUsername("admin@example.com");
        adminToken = refreshTokenService.generateAccessToken(
                new UsernamePasswordAuthenticationToken(admin, null, admin.getAuthorities()));
    }

    @Test
    void getCalendarSessions_filtersAndValidatesDateRange() throws Exception {
        mockMvc.perform(get("/api/calendar/sessions")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("from", "2026-10-01T00:00:00")
                        .param("to", "2026-10-05T23:59:59")
                        .param("classId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());

        mockMvc.perform(get("/api/calendar/sessions")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("from", "2026-10-10T00:00:00")
                        .param("to", "2026-10-01T00:00:00"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createBatchAndDeleteByClassId_validateConflictsAtomically() throws Exception {
        long testClassId = saveClass("CAL_BATCH", LocalDate.of(2028, 6, 1), LocalDate.of(2028, 6, 30)).getId();
        var topic = new Subject();
        topic.setCode("CAL_BATCH_TOPIC"); topic.setName("Calendar batch topic");
        topic.setVersion("1"); topic.setDurationHours(20);
        topic = subjectRepository.saveAndFlush(topic);
        var trainer = trainerRepository.saveAndFlush(Trainer.create("CAL_BATCH_TRAINER", "Calendar trainer",
                "batch-trainer@example.test", null, TrainerStatus.ACTIVE, List.of(topic)));

        List<SessionDTO> validBatch = List.of(
                SessionDTO.builder()
                        .classId(testClassId).topicId(topic.getId()).trainerId(trainer.getId())
                        .contextSource(Session.ContextSource.INTERNAL)
                        .title("[JAVA_CORE] Batch 1")
                        .startTime(LocalDateTime.of(2028, 6, 1, 8, 0))
                        .endTime(LocalDateTime.of(2028, 6, 1, 12, 0))
                        .location("Lab 201").build(),
                SessionDTO.builder()
                        .classId(testClassId).topicId(topic.getId()).trainerId(trainer.getId())
                        .contextSource(Session.ContextSource.INTERNAL)
                        .title("[JAVA_CORE] Batch 2")
                        .startTime(LocalDateTime.of(2028, 6, 1, 13, 0))
                        .endTime(LocalDateTime.of(2028, 6, 1, 17, 0))
                        .location("Lab 201").build()
        );

        mockMvc.perform(post("/api/sessions/batch")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validBatch)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));

        assertEquals(2, sessionRepository.findByClassId(testClassId).size());

        List<SessionDTO> conflictingBatch = List.of(
                SessionDTO.builder()
                        .classId(testClassId).topicId(topic.getId()).trainerId(trainer.getId())
                        .contextSource(Session.ContextSource.INTERNAL)
                        .title("[JAVA_CORE] Overlap 1")
                        .startTime(LocalDateTime.of(2028, 6, 2, 8, 0))
                        .endTime(LocalDateTime.of(2028, 6, 2, 12, 0))
                        .location("Lab 201").build(),
                SessionDTO.builder()
                        .classId(testClassId).topicId(topic.getId()).trainerId(trainer.getId())
                        .contextSource(Session.ContextSource.INTERNAL)
                        .title("[JAVA_CORE] Overlap 2")
                        .startTime(LocalDateTime.of(2028, 6, 2, 10, 0))
                        .endTime(LocalDateTime.of(2028, 6, 2, 13, 0))
                        .location("Lab 201").build()
        );

        mockMvc.perform(post("/api/sessions/batch")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(conflictingBatch)))
                .andExpect(status().isConflict());

        // Atomic rollback ensures Overlap 1 was not persisted either
        assertEquals(2, sessionRepository.findByClassId(testClassId).size());

        mockMvc.perform(delete("/api/sessions/class/" + testClassId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        assertEquals(0, sessionRepository.findByClassId(testClassId).size());
    }

    @Test
    void personalScopeAndClassDeletionRequireAnExplicitSource() throws Exception {
        var enrolledClass = saveClass("LOC_SCOPE_01", LocalDate.of(2028, 7, 1), LocalDate.of(2028, 9, 1));

        // A legacy ID can match both directories without proving membership in either.
        sessionRepository.saveAndFlush(Session.builder()
                .classId(enrolledClass.getId()).topicId(1L).trainerId(1L)
                .title("[JAVA_CORE] Verified Trainer 1 Session")
                .startTime(LocalDateTime.of(2028, 7, 10, 8, 0))
                .endTime(LocalDateTime.of(2028, 7, 10, 10, 0))
                .location("Lab 201").status(Session.SessionStatus.SCHEDULED).build());

        for (var source : Session.ContextSource.values()) {
            sessionRepository.saveAndFlush(Session.builder()
                    .classId(enrolledClass.getId()).topicId(1L).trainerId(1L)
                    .contextSource(source).title(source.name() + " collision test")
                    .startTime(LocalDateTime.of(2028, 7, 12, 8, 0)).endTime(LocalDateTime.of(2028, 7, 12, 10, 0))
                    .status(Session.SessionStatus.SCHEDULED).build());
        }

        // 2. New local session created with an unverified trainer name -> must store UNVERIFIED_TRAINER_ID (0L), not 1L
        localExternalApiService.createClassSession(enrolledClass.getId(), Map.of(
                "topic", "[JAVA_CORE] New Unverified Local Session",
                "trainer", "External Guest Lecturer",
                "room", "Lab 202",
                "date", "2028-07-10",
                "slot", "13:00 - 15:00"
        ));

        // 3. Legacy local session that defaulted to trainerId = 1L while only storing a trainer name in note
        sessionRepository.saveAndFlush(Session.builder()
                .classId(enrolledClass.getId()).topicId(1L).trainerId(1L)
                .title("[JAVA_CORE] Legacy Note-Only Trainer Session")
                .note("Trainer: Nguyễn Ngọc Tân (Trainer)")
                .startTime(LocalDateTime.of(2028, 7, 11, 8, 0))
                .endTime(LocalDateTime.of(2028, 7, 11, 10, 0))
                .location("Lab 203").status(Session.SessionStatus.SCHEDULED).build());

        // Verify the newly created unverified local session was NOT assigned trainerId = 1L
        Session createdUnverified = sessionRepository.findByClassId(enrolledClass.getId()).stream()
                .filter(s -> "[JAVA_CORE] New Unverified Local Session".equals(s.getTitle()))
                .findFirst().orElseThrow();
        assertEquals(LocalExternalApiService.UNVERIFIED_TRAINER_ID, createdUnverified.getTrainerId());

        Role studentRole = roleRepository.findByName("STUDENT").orElseThrow();

        User trainerOneUser = new User();
        trainerOneUser.setEmail("trainer.tan@example.com");
        trainerOneUser.setFirstName("Tan");
        trainerOneUser.setLastName("Trainer");
        trainerOneUser.setPasswordHash("{noop}password");
        trainerOneUser.setIsActive(true);
        trainerOneUser.setRoles(Set.of(studentRole));
        userRepository.saveAndFlush(trainerOneUser);

        UserDetails trainerDetails = userDetailsService.loadUserByUsername("trainer.tan@example.com");
        String trainerToken = refreshTokenService.generateAccessToken(
                new UsernamePasswordAuthenticationToken(trainerDetails, null, trainerDetails.getAuthorities()));

        // Matching an external trainer ID never grants access to the internal trainer with that ID.
        mockMvc.perform(get("/api/calendar/my-sessions")
                        .header("Authorization", "Bearer " + trainerToken)
                        .param("from", "2028-07-01T00:00:00")
                        .param("to", "2028-07-31T00:00:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].title").value("EXTERNAL collision test"));

        // Enrollment grants access only to sessions identified as part of the internal class.
        User traineeUser = new User();
        traineeUser.setEmail("enrolled.trainee@example.com");
        traineeUser.setFirstName("Enrolled");
        traineeUser.setLastName("Trainee");
        traineeUser.setPasswordHash("{noop}password");
        traineeUser.setIsActive(true);
        traineeUser.setRoles(Set.of(studentRole));
        userRepository.saveAndFlush(traineeUser);

        ClassEnrollment enrollment = new ClassEnrollment();
        enrollment.setTrainingClass(enrolledClass);
        enrollment.setTraineeId(7777L);
        enrollment.setFullName("Enrolled Trainee");
        enrollment.setPersonalEmail("enrolled.trainee@example.com");
        enrollment.setStatus(ClassEnrollment.Status.ACTIVE);
        enrollment.setIsActive(true);
        classEnrollmentRepository.saveAndFlush(enrollment);

        UserDetails traineeDetails = userDetailsService.loadUserByUsername("enrolled.trainee@example.com");
        String traineeToken = refreshTokenService.generateAccessToken(
                new UsernamePasswordAuthenticationToken(traineeDetails, null, traineeDetails.getAuthorities()));

        mockMvc.perform(get("/api/calendar/my-sessions")
                        .header("Authorization", "Bearer " + traineeToken)
                        .param("from", "2028-07-01T00:00:00")
                        .param("to", "2028-07-31T00:00:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].contextSource").value("INTERNAL"));

        mockMvc.perform(get("/api/sessions")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("classId", enrolledClass.getId().toString())
                        .param("contextSource", "INTERNAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].contextSource").value("INTERNAL"));

        mockMvc.perform(get("/api/sessions")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("classId", enrolledClass.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(5)));

        mockMvc.perform(delete("/api/sessions/class/" + enrolledClass.getId())
                        .header("Authorization", "Bearer " + adminToken)).andExpect(status().isNoContent());
        var remaining = sessionRepository.findByClassId(enrolledClass.getId());
        assertEquals(4, remaining.size());
        assertEquals(3L, remaining.stream().filter(session -> session.getContextSource() == null).count());
        assertEquals(1L, remaining.stream().filter(session -> session.getContextSource() == Session.ContextSource.EXTERNAL).count());
    }

    @Test
    void savingClassScheduleReplacesOnlyInternalSessionsAndCreatesAnInternalSession() throws Exception {
        var item = saveClass("CAL_REPLACE", LocalDate.of(2028, 6, 1), LocalDate.of(2028, 6, 30));
        var topic = new Subject();
        topic.setCode("CAL_REPLACE_TOPIC");
        topic.setName("Calendar replacement topic");
        topic.setVersion("1");
        topic.setDurationHours(4);
        topic = subjectRepository.saveAndFlush(topic);
        long classId = item.getId();
        long topicId = topic.getId();
        LocalDateTime existingStart = LocalDateTime.of(2028, 6, 5, 8, 0);

        var matchingRows = new java.util.ArrayList<Session>();
        for (var source : new Session.ContextSource[]{Session.ContextSource.INTERNAL, Session.ContextSource.EXTERNAL, null}) {
            var session = Session.builder()
                    .classId(classId).topicId(topicId).trainerId(1L).contextSource(source)
                    .title("Existing " + source).status(Session.SessionStatus.SCHEDULED)
                    .startTime(existingStart).endTime(existingStart.plusHours(4)).build();
            matchingRows.add(sessionRepository.saveAndFlush(session));
        }

        String path = "/api/classes/" + classId + "/schedule";
        mockMvc.perform(put(path)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("entries",
                                List.of(Map.of("courseId", topicId, "date", "2028-06-06", "slot", 1))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries", hasSize(1)))
                .andExpect(jsonPath("$.entries[0].date").value("2028-06-06"));

        var saved = sessionRepository.findByClassId(classId);
        assertEquals(3, saved.size());
        assertFalse(sessionRepository.existsById(matchingRows.get(0).getId()));
        assertEquals(Session.ContextSource.EXTERNAL, sessionRepository.findById(matchingRows.get(1).getId()).orElseThrow().getContextSource());
        assertNull(sessionRepository.findById(matchingRows.get(2).getId()).orElseThrow().getContextSource());
        var created = sessionRepository.findInternalByClassId(classId);
        assertEquals(1, created.size());
        assertEquals(LocalDate.of(2028, 6, 6), created.getFirst().getStartTime().toLocalDate());
        assertEquals(0L, created.getFirst().getTrainerId());
    }

    private TrainingClass saveClass(String code, LocalDate start, LocalDate end) {
        var item = new TrainingClass();
        item.setCode(code);
        item.setName("Calendar test class " + code);
        item.setStatus("active");
        item.setStartDate(start);
        item.setEndDate(end);
        item.setPlannedSize(25);
        return trainingClassRepository.saveAndFlush(item);
    }
}

