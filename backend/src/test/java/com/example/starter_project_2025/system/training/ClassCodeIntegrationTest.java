package com.example.starter_project_2025.system.training;

import com.example.starter_project_2025.system.notification.NotificationWriter;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.notification.NotificationRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.training.entity.ClassOpeningApproval.Status;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import com.example.starter_project_2025.system.trainingprogram.ProgramStatus;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgram;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgramRepository;
import com.example.starter_project_2025.exception.GlobalExceptionHandler;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import javax.sql.DataSource;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@DataJpaTest(showSql = false, properties = {
        "spring.jpa.hibernate.ddl-auto=create-drop", "spring.sql.init.mode=never",
        "logging.level.org.hibernate.SQL=OFF", "logging.level.org.hibernate.orm.jdbc.bind=OFF"})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
@Import({ClassCodeIntegrationTest.Stores.class, TrainingClassService.class, ClassCodeService.class, ClassHistoryService.class,
        ClassOpeningApprovalService.class, NotificationService.class, NotificationWriter.class, TrainingClassController.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class ClassCodeIntegrationTest {
    private static final String URL = "jdbc:h2:mem:class_codes_" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000";
    private static final LocalDate START = LocalDate.of(2026, 6, 1);

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> URL);
    }

    @TestConfiguration
    @EnableMethodSecurity
    static class Stores {
        @Bean ObjectMapper objectMapper() { return new ObjectMapper().findAndRegisterModules(); }
        @Bean java.time.Clock trainingClassClock() { return java.time.Clock.systemUTC(); }
        @Bean
        DataSource isolatedDataSource(Environment environment) throws Exception {
            if (!URL.equals(environment.getProperty("spring.datasource.url"))) throw new IllegalStateException("Test database mismatch");
            HikariDataSource dataSource = new HikariDataSource();
            dataSource.setJdbcUrl(URL);
            dataSource.setUsername("sa");
            dataSource.setPassword("");
            dataSource.setMaximumPoolSize(12);
            try (var connection = dataSource.getConnection()) {
                if (!connection.getMetaData().getURL().startsWith("jdbc:h2:mem:class_codes_")) {
                    throw new IllegalStateException("Only independent in-memory H2 is allowed");
                }
            }
            return dataSource;
        }

        @Bean
        Validator validator() { return Validation.buildDefaultValidatorFactory().getValidator(); }
    }

    @Autowired ClassCodeService codes;
    @Autowired TrainingClassService classes;
    @Autowired TrainingClassRepository repository;
    @Autowired TrainingProgramRepository programs;
    @Autowired TrainingClassController controller;
    @Autowired ClassHistoryService history;
    @Autowired ClassOpeningApprovalService approval;
    @Autowired ClassOpeningApprovalRepository approvals;
    @Autowired NotificationRepository notifications;
    @Autowired ClassActivityEntityRepository activities;
    @Autowired com.example.starter_project_2025.system.rbac.user.UserRepository users;
    @Autowired ClassEnrollmentRepository enrollments;
    @Autowired com.example.starter_project_2025.system.demo.session.SessionRepository sessions;
    @MockBean ClassStatisticsService statistics;
    @MockBean ClassReadinessService readiness;
    private MockMvc mvc;
    private final ObjectMapper json = new ObjectMapper().findAndRegisterModules();
    private TrainingProgram program;

    @BeforeEach
    void fixture() {
        approvals.deleteAll();
        activities.deleteAll();
        ReflectionTestUtils.setField(approval, "enabled", false);
        ReflectionTestUtils.setField(approval, "decisionAuthority", "");
        enrollments.deleteAll();
        sessions.deleteAll();
        repository.deleteAll();
        programs.deleteAll();
        program = program("FULLSTACK_JAVA", "Java");
        mvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new TrainingClassExceptionHandler(), new GlobalExceptionHandler())
                .setMessageConverters(new org.springframework.http.converter.json.MappingJackson2HttpMessageConverter(json)).build();
    }

    @AfterEach
    void clearPrincipal() { SecurityContextHolder.clearContext(); }

    private void authorize(String... permissions) {
        List<SimpleGrantedAuthority> authorities = new ArrayList<>();
        for (String permission : permissions) authorities.add(new SimpleGrantedAuthority(permission));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("test-class-operator", null, authorities));
    }

    private void authorize(User actor, String... permissions) {
        var authorities = java.util.Arrays.stream(permissions).map(SimpleGrantedAuthority::new).toList();
        var principal = new UserPrincipal(actor, authorities);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, authorities));
    }

    private User approvalUser() {
        return users.saveAndFlush(User.builder().email("review-" + UUID.randomUUID() + "@example.test")
                .firstName("Kiểm thử").passwordHash("unused-test-hash").build());
    }

    private TrainingClassDTO assignedClass(User manager) {
        var profile = input("APPROVAL_CLASS", program);
        profile.setClassAdmin(manager.getFullName());
        profile.setClassAdminId(manager.getId());
        profile = classes.create(profile);
        profile.setStatus("assigned");
        return classes.update(profile.getId(), profile);
    }

    private void enableReview() {
        ReflectionTestUtils.setField(approval, "enabled", true);
        ReflectionTestUtils.setField(approval, "decisionAuthority", "ROLE_TEST_OPENING_REVIEWER");
    }

    private void readinessFor(Long id, boolean ready) {
        var checks = List.of("basic", "trainer", "enrollment", "calendar", "operations").stream()
                .map(key -> new ClassReadinessService.Check(key, key, ready ? ClassReadinessService.State.READY : ClassReadinessService.State.NOT_READY, "", "", ""))
                .toList();
        when(readiness.get(id)).thenReturn(new ClassReadinessService.Readiness(id, checks, ready ? 5 : 0,
                ready ? 0 : 5, 0, 0, 5, 1, java.time.Instant.now(), null, null));
    }

    @Test
    void disabledApprovalDoesNotBlockAssignedToActive() throws Exception {
        var manager = approvalUser();
        var profile = assignedClass(manager);
        authorize(manager, "CLASS_READ", "CLASS_UPDATE");
        mvc.perform(get("/api/classes/" + profile.getId() + "/approval")).andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));
        mvc.perform(post("/api/classes/" + profile.getId() + "/approval/request")).andExpect(status().isConflict());
        profile.setStatus("active");
        assertThat(classes.update(profile.getId(), profile).getStatus()).isEqualTo("active");
        assertThat(approvals.findById(profile.getId())).isEmpty();
    }

    @Test
    void approvalChecksReadinessAndAuthorityAndRecordsOneNotificationPerDecision() throws Exception {
        enableReview();
        var manager = approvalUser();
        var reviewer = approvalUser();
        Long id = assignedClass(manager).getId();
        String path = "/api/classes/" + id + "/approval";
        authorize(manager, "CLASS_READ");
        mvc.perform(post(path + "/request")).andExpect(status().isForbidden());
        authorize(manager, "CLASS_READ", "CLASS_UPDATE", "ROLE_TEST_OPENING_REVIEWER");
        readinessFor(id, false);
        mvc.perform(post(path + "/request")).andExpect(status().isConflict());
        readinessFor(id, true);
        mvc.perform(post(path + "/request")).andExpect(status().isOk()).andExpect(jsonPath("$.attempt").value(1));
        mvc.perform(post(path + "/request")).andExpect(status().isOk()).andExpect(jsonPath("$.attempt").value(1));
        var decision = post(path + "/decision").contentType("application/json")
                .content("{\"attempt\":1,\"approved\":true,\"reason\":\"Đã kiểm tra điều kiện\"}");
        mvc.perform(decision).andExpect(status().isForbidden());
        authorize(reviewer, "CLASS_READ", "CLASS_UPDATE");
        mvc.perform(decision).andExpect(status().isForbidden());
        authorize(reviewer, "CLASS_READ", "ROLE_TEST_OPENING_REVIEWER");
        readinessFor(id, false);
        mvc.perform(decision).andExpect(status().isConflict());
        readinessFor(id, true);
        mvc.perform(decision).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.decidedBy").value(reviewer.getId()));
        mvc.perform(decision).andExpect(status().isConflict());
        assertThat(classes.get(id).getStatus()).isEqualTo("assigned");
        assertThat(notifications.findByUser_IdOrderByCreatedAtDesc(manager.getId(), PageRequest.of(0, 30)).getContent()).hasSize(1);
        assertThat(history.list(id, 0, 20, "", ClassHistoryService.Action.APPROVAL_REQUESTED).getTotalElements()).isEqualTo(1);
        assertThat(history.list(id, 0, 20, "", ClassHistoryService.Action.APPROVAL_APPROVED).getContent())
                .singleElement().satisfies(entry -> assertThat(entry.actorId()).isEqualTo(reviewer.getId()));
    }

    @Test
    void changedProfileRequiresResubmissionAndRejectionRequiresAReason() {
        enableReview();
        var manager = approvalUser();
        var reviewer = approvalUser();
        var profile = assignedClass(manager);
        Long id = profile.getId();
        readinessFor(id, true);
        authorize(manager, "CLASS_READ", "CLASS_UPDATE");
        approval.request(id);
        profile.setName("Updated after submission");
        classes.update(id, profile);
        authorize(reviewer, "CLASS_READ", "ROLE_TEST_OPENING_REVIEWER");
        assertThatThrownBy(() -> approval.decide(id, new ClassOpeningApprovalService.Decision(1, true, "Đồng ý")))
                .isInstanceOf(ConflictException.class);
        authorize(manager, "CLASS_READ", "CLASS_UPDATE");
        assertThat(approval.request(id).attempt()).isEqualTo(2);
        authorize(reviewer, "CLASS_READ", "ROLE_TEST_OPENING_REVIEWER");
        assertThatThrownBy(() -> approval.decide(id, new ClassOpeningApprovalService.Decision(1, false, "Từ chối")))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> approval.decide(id, new ClassOpeningApprovalService.Decision(2, false, " ")))
                .isInstanceOf(BadRequestException.class);
        var result = approval.decide(id, new ClassOpeningApprovalService.Decision(2, false, "Cần kiểm tra lại"));
        assertThat(result.status()).isEqualTo(Status.REJECTED);
        assertThat(result.reason()).isEqualTo("Cần kiểm tra lại");
        assertThat(result.decidedAt()).isNotNull();
        assertThat(notifications.findByUser_IdOrderByCreatedAtDesc(manager.getId(), PageRequest.of(0, 30)).getContent()).hasSize(1);
    }

    @Test
    void concurrentReviewersCannotDecideTheSameRequestTwice() throws Exception {
        enableReview();
        var manager = approvalUser();
        var firstReviewer = approvalUser();
        var secondReviewer = approvalUser();
        Long id = assignedClass(manager).getId();
        readinessFor(id, true);
        authorize(manager, "CLASS_READ", "CLASS_UPDATE");
        approval.request(id);
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> decideConcurrently(id, firstReviewer, start));
            var second = executor.submit(() -> decideConcurrently(id, secondReviewer, start));
            start.countDown();
            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
        }
        assertThat(notifications.findByUser_IdOrderByCreatedAtDesc(manager.getId(), PageRequest.of(0, 30)).getContent()).hasSize(1);
    }

    private boolean decideConcurrently(Long id, User reviewer, CountDownLatch start) throws InterruptedException {
        authorize(reviewer, "CLASS_READ", "ROLE_TEST_OPENING_REVIEWER");
        try {
            start.await();
            approval.decide(id, new ClassOpeningApprovalService.Decision(1, true, "Đã kiểm tra"));
            return true;
        } catch (ConflictException expected) {
            return false;
        } finally {
            clearPrincipal();
        }
    }

    private TrainingProgram program(String code, String technicalGroup) {
        TrainingProgram item = new TrainingProgram();
        item.setCode(code);
        item.setName(code + " curriculum");
        item.setVersion("1.0");
        item.setTechnicalGroup(technicalGroup);
        item.setIsActive(true);
        item.setStatus(ProgramStatus.ACTIVE);
        return programs.saveAndFlush(item);
    }

    private TrainingClassDTO input(String code, TrainingProgram curriculum) {
        TrainingClassDTO input = new TrainingClassDTO();
        input.setCode(code);
        input.setName(code);
        input.setSite("HCM");
        input.setTraineeType("Fresher");
        input.setProgram(curriculum.getCode());
        input.setStatus("planning");
        input.setPlannedSize(20);
        input.setStartDate(START);
        input.setEndDate(START.plusMonths(3));
        input.setClassAdmin("Test class administrator");
        input.setMasterTrainer("Existing test trainer");
        return input;
    }

    @Test
    void previewsUseRealContextWithoutReservingCodes() {
        assertThat(codes.suggest("HCM", START, "Fresher", program.getId()).code()).isEqualTo("HCM26_FR_JAVA_01");
        assertThat(codes.suggest("HN", START.plusYears(1), "Intern", program.getId()).code()).isEqualTo("HN27_IN_JAVA_01");
        assertThat(codes.suggest("DN", START, "Campus", program.getId()).code()).isEqualTo("DN26_CA_JAVA_01");
        assertThat(codes.suggest("HCM", START, "Junior", program.getId()).code()).isEqualTo("HCM26_JR_JAVA_01");
        assertThat(codes.suggest("HCM", START, "Senior", program.getId()).code()).isEqualTo("HCM26_SR_JAVA_01");
        assertThat(repository.count()).isZero();
    }

    @Test
    void previewAndCreateEndpointsRetainPermissionsAndValidateTheOtherRequiredFields() throws Exception {
        var preview = get("/api/classes/code-suggestion").param("site", "HCM")
                .param("startDate", "2026-06-01").param("traineeType", "Fresher")
                .param("programId", program.getId().toString());
        authorize("CLASS_READ");
        mvc.perform(preview).andExpect(status().isForbidden());
        authorize("CLASS_CREATE");
        mvc.perform(preview).andExpect(status().isForbidden());
        authorize("CLASS_CREATE", "PROGRAM_READ");
        mvc.perform(preview).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("HCM26_FR_JAVA_01"));
        assertThat(repository.count()).isZero();
        var body = input("STALE_PREVIEW", program);
        mvc.perform(post("/api/classes").param("autoGenerateCode", "true").param("programId", program.getId().toString())
                .contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("HCM26_FR_JAVA_01"));
        body.setPlannedSize(0);
        mvc.perform(post("/api/classes").param("autoGenerateCode", "true").param("programId", program.getId().toString())
                .contentType("application/json").content(json.writeValueAsBytes(body))).andExpect(status().isBadRequest());
        assertThat(repository.count()).isEqualTo(1);
        body.setPlannedSize(20);
        body.setCode("MANUAL_HTTP_CLASS");
        mvc.perform(post("/api/classes").contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.code").value("MANUAL_HTTP_CLASS"));
        mvc.perform(post("/api/classes").contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(status().isConflict());
        authorize("CLASS_READ");
        mvc.perform(post("/api/classes").param("autoGenerateCode", "true").param("programId", program.getId().toString())
                .contentType("application/json").content(json.writeValueAsBytes(body))).andExpect(status().isForbidden());
        assertThat(repository.count()).isEqualTo(2);
    }

    @Test
    void allocatesAtSaveInsteadOfTrustingAStalePreviewAndKeepsTheDefaultNameInSync() {
        String preview = codes.suggest("HCM", START, "Fresher", program.getId()).code();
        classes.create(input(preview, program));
        TrainingClassDTO created = codes.create(input(preview, program), program.getId());
        assertThat(created.getCode()).isEqualTo("HCM26_FR_JAVA_02");
        assertThat(created.getName()).isEqualTo(created.getCode());
        assertThat(repository.count()).isEqualTo(2);
    }

    @Test
    void countsManualAndInactiveCodesAndEscapesPrefixUnderscores() {
        TrainingClassDTO inactive = classes.create(input("HCM26_FR_JAVA_99", program));
        classes.deactivate(inactive.getId());
        classes.create(input("HCM26XFRXJAVA_999", program));
        classes.create(input("HCM26_FR_JAVA_NOT_A_NUMBER", program));
        assertThat(codes.create(input("PREVIEW_01", program), program.getId()).getCode()).isEqualTo("HCM26_FR_JAVA_100");
    }

    @Test
    void preservesManualCreationAndRejectsDuplicateCodesIncludingDifferentCase() {
        classes.create(input("MANUAL_CLASS_01", program));
        assertThatThrownBy(() -> classes.create(input("manual_class_01", program))).isInstanceOf(ConflictException.class);
        assertThat(repository.count()).isEqualTo(1);
    }

    @Test
    void databaseUniqueConstraintAlsoRejectsWritesOutsideTheService() {
        classes.create(input("MANUAL_CLASS_01", program));
        TrainingClass duplicate = new TrainingClass();
        org.springframework.beans.BeanUtils.copyProperties(input("MANUAL_CLASS_01", program), duplicate);
        assertThatThrownBy(() -> repository.saveAndFlush(duplicate)).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(repository.count()).isEqualTo(1);
    }

    @Test
    void concurrentCreatesAcrossProgramsSharingATechnicalGroupHaveDistinctSequentialCodes() throws Exception {
        TrainingProgram other = program("BACKEND_JAVA", "Java");
        CountDownLatch ready = new CountDownLatch(8);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<TrainingClassDTO>> pending = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 8; i++) {
                TrainingProgram curriculum = i % 2 == 0 ? program : other;
                pending.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Concurrent test did not start");
                    return codes.create(input("STALE_PREVIEW", curriculum), curriculum.getId());
                }));
            }
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<String> actual = new ArrayList<>();
            for (Future<TrainingClassDTO> task : pending) actual.add(task.get(40, TimeUnit.SECONDS).getCode());
            assertThat(actual).doesNotHaveDuplicates().containsExactlyInAnyOrder(
                    "HCM26_FR_JAVA_01", "HCM26_FR_JAVA_02", "HCM26_FR_JAVA_03", "HCM26_FR_JAVA_04",
                    "HCM26_FR_JAVA_05", "HCM26_FR_JAVA_06", "HCM26_FR_JAVA_07", "HCM26_FR_JAVA_08");
        }
        assertThat(repository.count()).isEqualTo(8);
    }

    @Test
    void changingClassContextDuringEditDoesNotRegenerateTheCode() {
        TrainingClassDTO created = codes.create(input("PREVIEW_01", program), program.getId());
        created.setSite("HN");
        created.setTraineeType("Intern");
        created.setStartDate(START.plusYears(1));
        created.setEndDate(START.plusYears(1).plusMonths(3));
        assertThat(classes.update(created.getId(), created).getCode()).isEqualTo("HCM26_FR_JAVA_01");
    }

    @Test
    void creatingFromASourceProfileDoesNotReuseItsIdentityOrCopyRelatedRecords() {
        TrainingClassDTO source = classes.create(input("SOURCE_CLASS", program));
        TrainingClassDTO copy = codes.create(source, program.getId());
        assertThat(copy.getId()).isNotEqualTo(source.getId());
        assertThat(copy.getCode()).isEqualTo("HCM26_FR_JAVA_01");
        assertThat(copy.getStatus()).isEqualTo("planning");
        assertThat(copy.getEnrolledTrainees()).isZero();
        assertThat(classes.get(source.getId()).getCode()).isEqualTo("SOURCE_CLASS");
        assertThat(source.getCode()).isEqualTo("SOURCE_CLASS");
    }

    @Test
    void classHistoryCapturesTheRealActorAndBeforeAfterWithoutCredentialsOrTokens() throws Exception {
        var actor = new com.example.starter_project_2025.system.rbac.user.User();
        actor.setEmail("audit-" + UUID.randomUUID() + "@example.test"); actor.setFirstName("Test"); actor.setLastName("Operator");
        actor.setPasswordHash("private-password-hash"); actor.setRoles(new java.util.HashSet<>()); users.saveAndFlush(actor);
        var principal = com.example.starter_project_2025.security.UserPrincipal.fromUser(actor);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        var input = input("AUDIT_CLASS", program);input.setName("token=secret eyJtest.signature.value");
        var created = classes.create(input);
        var entry = history.list(created.getId(), 0, 20, "", null).getContent().getFirst();
        assertThat(entry.actorId()).isEqualTo(actor.getId());assertThat(entry.actor()).isEqualTo(actor.getEmail());
        assertThat(entry.before()).isEmpty();assertThat(entry.after()).containsEntry("code", "AUDIT_CLASS");
        assertThat(json.writeValueAsString(entry)).doesNotContain("private-password-hash", "token=secret", "eyJtest.signature.value", "passwordHash", "authorities");
        var update = classes.get(created.getId());update.setStatus("assigned");update.setProgram("NEW_PROGRAM");update.setMasterTrainer("New trainer");
        classes.update(created.getId(), update);
        var changed = history.list(created.getId(), 0, 20, "", ClassHistoryService.Action.UPDATED).getContent().getFirst();
        assertThat(changed.before()).containsEntry("status", "planning").containsEntry("program", program.getCode());
        assertThat(changed.after()).containsEntry("status", "assigned").containsEntry("program", "NEW_PROGRAM").containsEntry("masterTrainer", "New trainer");
        classes.update(created.getId(), update);
        assertThat(history.list(created.getId(), 0, 20, "", null).getTotalElements()).isEqualTo(2);
    }

    @Test
    void historySupportsStablePagingSearchAndActionFilters() {
        var profile = classes.create(input("HISTORY_PAGING", program));
        for (int i=0; i<24; i++) {
            profile.setName("Change " + i);
            if (i==23) { profile.setLocation("Room " + "x".repeat(240));profile.setSkills("AUDIT_TAIL_MARKER"); }
            profile=classes.update(profile.getId(), profile);
        }
        var first=history.list(profile.getId(),0,10,"",null);var second=history.list(profile.getId(),1,10,"",null);
        assertThat(first.getTotalElements()).isEqualTo(25);assertThat(first.getTotalPages()).isEqualTo(3);
        assertThat(first.getContent()).extracting(ClassHistoryService.Entry::id)
                .doesNotContainAnyElementsOf(second.getContent().stream().map(ClassHistoryService.Entry::id).toList());
        assertThat(history.list(profile.getId(),0,20,"Change 23",null).getTotalElements()).isEqualTo(1);
        assertThat(history.list(profile.getId(),0,20,"AUDIT_TAIL_MARKER",null).getTotalElements()).isEqualTo(1);
        assertThat(history.list(profile.getId(),0,20,"",ClassHistoryService.Action.CREATED).getTotalElements()).isEqualTo(1);
    }

    @Test
    void failedUpdatesDoNotProduceHistoryAndLegacyActivitiesCannotForgeSystemAudit() throws Exception {
        var profile=classes.create(input("AUDIT_ROLLBACK",program));profile.setEndDate(profile.getStartDate());
        assertThatThrownBy(()->classes.update(profile.getId(),profile)).isInstanceOf(BadRequestException.class);
        activities.saveAndFlush(com.example.starter_project_2025.system.training.entity.ClassActivityEntity.builder()
                .trainingClass(repository.getReferenceById(profile.getId())).type("history").author("Pretend actor").content("Fake history").build());
        assertThat(history.list(profile.getId(),0,20,"",null).getTotalElements()).isEqualTo(1);
        assertThat(json.writeValueAsString(activities.findByTrainingClass_IdOrderByIdDesc(profile.getId())))
                .doesNotContain("beforeState","afterState","auditAction").contains("systemAudit");
    }

    @Test
    void historyEndpointRequiresClassReadAndReturnsStructuredSnapshots() throws Exception {
        var profile=classes.create(input("AUDIT_HTTP",program));
        authorize("CLASS_CREATE");mvc.perform(get("/api/classes/"+profile.getId()+"/history")).andExpect(status().isForbidden());
        authorize("CLASS_READ");mvc.perform(get("/api/classes/"+profile.getId()+"/history"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].action").value("CREATED"))
                .andExpect(jsonPath("$.content[0].after.code").value("AUDIT_HTTP"));
        mvc.perform(get("/api/classes/"+profile.getId()+"/history").param("size","101")).andExpect(status().isBadRequest());
    }

    @Test
    void restoresTheSameIdentityAndRecordsExactlyOneRestorationWithoutChangingLifecycle() {
        var profile=classes.create(input("RESTORE_CLASS",program));classes.deactivate(profile.getId());
        assertThat(classes.list(0,100,null,"all",null,null,null,"code","asc").content()).isEmpty();
        assertThat(classes.list(0,100,null,"all",null,null,null,"code","asc",false).content()).extracting(TrainingClassDTO::getId).contains(profile.getId());
        var restored=classes.restore(profile.getId());
        assertThat(restored.getId()).isEqualTo(profile.getId());assertThat(restored.getCode()).isEqualTo(profile.getCode());
        assertThat(restored.getStatus()).isEqualTo("planning");assertThat(restored.getIsActive()).isTrue();
        classes.restore(profile.getId());
        var log=history.list(profile.getId(),0,20,"",ClassHistoryService.Action.RESTORED);
        assertThat(log.getTotalElements()).isEqualTo(1);
        assertThat(log.getContent().getFirst().before()).containsEntry("isActive",false);
        assertThat(log.getContent().getFirst().after()).containsEntry("isActive",true);
    }

    @Test
    void restorationDoesNotReactivateInactiveEnrollmentsOrSessions() {
        var profile=classes.create(input("RESTORE_RELATIONS",program));classes.deactivate(profile.getId());
        var enrollment=new ClassEnrollment();enrollment.setTrainingClass(repository.findById(profile.getId()).orElseThrow());
        enrollment.setTraineeId(991L);enrollment.setIsActive(false);enrollments.saveAndFlush(enrollment);
        var session=new com.example.starter_project_2025.system.demo.session.Session();
        session.setClassId(profile.getId());session.setTrainerId(10L);session.setTopicId(1L);session.setTitle("Inactive session");
        session.scheduleSlot(START.atTime(9,0),START.atTime(10,0));session.setIsActive(false);sessions.saveAndFlush(session);
        classes.restore(profile.getId());
        assertThat(enrollments.findById(enrollment.getId()).orElseThrow().getIsActive()).isFalse();
        assertThat(sessions.findById(session.getId()).orElseThrow().getIsActive()).isFalse();
    }

    @Test
    void restoreRejectsUnsafeLifecycleAndCaseInsensitiveLegacyCodeConflicts() {
        var profile=classes.create(input("RESTORE_DUPLICATE",program));classes.deactivate(profile.getId());
        var duplicate=new TrainingClass();org.springframework.beans.BeanUtils.copyProperties(input("restore_duplicate",program),duplicate,"id","isActive");
        repository.saveAndFlush(duplicate);
        assertThatThrownBy(()->classes.restore(profile.getId())).isInstanceOf(ConflictException.class);
        repository.delete(duplicate);
        var inactive=repository.findById(profile.getId()).orElseThrow();inactive.setStatus("active");repository.saveAndFlush(inactive);
        assertThatThrownBy(()->classes.restore(profile.getId())).isInstanceOf(ConflictException.class);
        assertThat(repository.findById(profile.getId()).orElseThrow().getIsActive()).isFalse();
        assertThat(history.list(profile.getId(),0,20,"",ClassHistoryService.Action.RESTORED).getTotalElements()).isZero();
    }

    @Test
    void concurrentRestoreIsIdempotentAndDoesNotDuplicateTheAuditEvent() throws Exception {
        var profile=classes.create(input("RESTORE_CONCURRENT",program));classes.deactivate(profile.getId());
        try(var executor=Executors.newFixedThreadPool(2)){
            var first=executor.submit(()->classes.restore(profile.getId()));var second=executor.submit(()->classes.restore(profile.getId()));
            assertThat(first.get(20,TimeUnit.SECONDS).getId()).isEqualTo(profile.getId());
            assertThat(second.get(20,TimeUnit.SECONDS).getId()).isEqualTo(profile.getId());
        }
        assertThat(history.list(profile.getId(),0,20,"",ClassHistoryService.Action.RESTORED).getTotalElements()).isEqualTo(1);
    }

    @Test
    void restorationRequiresClassUpdateAndActiveCannotBeChangedThroughTheCreatePayload() throws Exception {
        var profile=classes.create(input("RESTORE_HTTP",program));classes.deactivate(profile.getId());
        authorize("CLASS_READ");mvc.perform(post("/api/classes/"+profile.getId()+"/restore")).andExpect(status().isForbidden());
        authorize("CLASS_UPDATE");mvc.perform(post("/api/classes/"+profile.getId()+"/restore"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(profile.getId())).andExpect(jsonPath("$.isActive").value(true));
        authorize("CLASS_CREATE");var payload=json.valueToTree(input("READONLY_ACTIVE",program));
        ((com.fasterxml.jackson.databind.node.ObjectNode)payload).put("isActive",false);
        mvc.perform(post("/api/classes").contentType("application/json").content(json.writeValueAsBytes(payload)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.isActive").value(true));
    }

    @Test
    void aConcurrentManualCreateCannotDuplicateAnAutomaticallyAllocatedCode() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            Future<TrainingClassDTO> automatic = executor.submit(() -> {
                start.await();
                return codes.create(input("PREVIEW_01", program), program.getId());
            });
            Future<Boolean> manual = executor.submit(() -> {
                start.await();
                try {
                    classes.create(input("HCM26_FR_JAVA_01", program));
                    return true;
                } catch (ConflictException expected) {
                    return false;
                }
            });
            start.countDown();
            TrainingClassDTO created = automatic.get(20, TimeUnit.SECONDS);
            boolean manualCreated = manual.get(20, TimeUnit.SECONDS);
            assertThat(created.getCode()).isEqualTo(manualCreated ? "HCM26_FR_JAVA_02" : "HCM26_FR_JAVA_01");
            assertThat(repository.count()).isEqualTo(manualCreated ? 2 : 1);
        }
    }

    @Test
    void invalidDatesRollBackWithoutConsumingASequenceAndCustomNamesArePreserved() {
        TrainingClassDTO input = input("PREVIEW_01", program);
        input.setEndDate(START);
        assertThatThrownBy(() -> codes.create(input, program.getId())).isInstanceOf(BadRequestException.class);
        assertThat(repository.count()).isZero();
        input.setEndDate(START.plusMonths(3));
        input.setName("Tên lớp do người dùng nhập");
        TrainingClassDTO created = codes.create(input, program.getId());
        assertThat(created.getCode()).isEqualTo("HCM26_FR_JAVA_01");
        assertThat(created.getName()).isEqualTo(input.getName());
    }

    @Test
    void fallsBackToTheActualProgramCodeAndRejectsInvalidCatalogOrContext() {
        TrainingProgram noGroup = program("PYTHON", null);
        assertThat(codes.suggest("HCM", START, "Fresher", noGroup.getId()).code()).isEqualTo("HCM26_FR_PYTHON_01");
        assertThatThrownBy(() -> codes.suggest("HCM", START, "Unknown", program.getId())).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> codes.suggest("invalid-site", START, "Fresher", program.getId())).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> codes.create(input("PREVIEW_01", noGroup), program.getId())).isInstanceOf(BadRequestException.class);
        program.setStatus(ProgramStatus.INACTIVE);
        programs.saveAndFlush(program);
        assertThatThrownBy(() -> codes.suggest("HCM", START, "Fresher", program.getId())).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> codes.create(input("PREVIEW_01", program), program.getId())).isInstanceOf(BadRequestException.class);
        assertThat(repository.count()).isZero();
    }
}
