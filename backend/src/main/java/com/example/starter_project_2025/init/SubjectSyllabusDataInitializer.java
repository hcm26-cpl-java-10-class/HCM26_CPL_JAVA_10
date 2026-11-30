package com.example.starter_project_2025.init;

import com.example.starter_project_2025.config.startup.StartupMutation;
import com.example.starter_project_2025.system.subject.Subject;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.subject.SubjectSyllabus;
import com.example.starter_project_2025.system.subject.SubjectSyllabusRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Seeds baseline syllabus outlines (chapters & variable-duration sessions) for canonical active topics.
 */
@Slf4j
@Order(15)
@Component
@ConditionalOnProperty(
        name = "app.seed.subject-syllabus.enabled",
        havingValue = "true",
        matchIfMissing = false
)
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@StartupMutation
public class SubjectSyllabusDataInitializer implements CommandLineRunner {

    static final String DEFAULT_PASS_SCORE = ">= 6.0 / 10";

    SubjectRepository subjectRepository;
    SubjectSyllabusRepository subjectSyllabusRepository;
    ObjectMapper objectMapper;

    @Override
    @Transactional
    public void run(String... args) {
        seedIfMissing("JAVA_CORE", "1.0", "JAVA_CORE-SYL", "Junior Java Developers / Freshers",
                buildJavaCoreChapters());
        seedIfMissing("SPRING_BOOT", "1.0", "SPRING_BOOT-SYL", "Backend Java Freshers",
                buildSpringBootChapters());
        seedIfMissing("DATABASE_SQL", "1.0", "DATABASE_SQL-SYL", "Software Engineers & Data Trainees",
                buildDatabaseSqlChapters());
        seedIfMissing("REACT_FRONTEND", "1.0", "REACT_FRONTEND-SYL", "Frontend & Fullstack Freshers",
                buildReactFrontendChapters());
        seedIfMissing("DEVOPS_BASIC", "1.0", "DEVOPS_BASIC-SYL", "Fullstack & Cloud Trainees",
                buildDevOpsBasicChapters());
        seedIfMissing("TESTING_QA", "1.0", "TESTING_QA-SYL", "QA & Java Backend Trainees",
                buildTestingQaChapters());
    }

    private void seedIfMissing(
            String code,
            String version,
            String docCode,
            String audience,
            List<ChapterSeed> chapterSeeds
    ) {
        Subject subject = subjectRepository.findByCodeAndVersion(code, version).orElse(null);
        if (subject == null || subjectSyllabusRepository.findBySubject_Id(subject.getId()).isPresent()) {
            return;
        }

        List<Map<String, Object>> chapters = new ArrayList<>();
        int sessionNumber = 1;
        for (int i = 0; i < chapterSeeds.size(); i++) {
            ChapterSeed cs = chapterSeeds.get(i);
            List<Map<String, Object>> sessions = new ArrayList<>();
            for (SessionSeed ss : cs.sessions()) {
                int mins = (int) Math.round(ss.durationHours() * 60);
                String durationStr = formatDurationLabel(ss.durationHours(), mins);
                Map<String, Object> sessionMap = new LinkedHashMap<>();
                sessionMap.put("session", sessionNumber++);
                sessionMap.put("content", ss.content());
                sessionMap.put("objectives", ss.objectives());
                sessionMap.put("deliveryType", ss.deliveryType());
                sessionMap.put("sessionTime", ss.sessionTime());
                sessionMap.put("duration", durationStr);
                sessionMap.put("durationHours", ss.durationHours());
                sessionMap.put("durationMins", mins);
                sessionMap.put("trainingFormat", ss.trainingFormat());
                sessionMap.put("materials", ss.materials());
                sessions.add(sessionMap);
            }
            Map<String, Object> chapterMap = new LinkedHashMap<>();
            chapterMap.put("id", i + 1);
            chapterMap.put("unitNumber", i + 1);
            chapterMap.put("title", (i + 1) + ". " + cs.title());
            chapterMap.put("sessions", sessions);
            chapters.add(chapterMap);
        }

        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("documentCode", docCode);
        meta.put("version", version);
        meta.put("effectiveDate", "01/01/2026");
        meta.put("trainingAudience", audience);
        meta.put("courseObjectives", subject.getDescription());
        meta.put("deliveryPrinciples", Map.of(
                "Trainees", "Complete pre-reading and lab exercises for every scheduled session.",
                "Trainer", "Facilitate live coding walkthroughs and code reviews.",
                "Marking", "Weighted GPA combining attendance, labs, quiz, and final practical assessment."
        ));

        try {
            SubjectSyllabus entity = SubjectSyllabus.builder()
                    .subject(subject)
                    .passScore(DEFAULT_PASS_SCORE)
                    .metaJson(objectMapper.writeValueAsString(meta))
                    .chaptersJson(objectMapper.writeValueAsString(chapters))
                    .isActive(true)
                    .build();
            subjectSyllabusRepository.save(entity);
            log.info("Seeded default syllabus for {} v{} ({} sessions)", code, version, sessionNumber - 1);
        } catch (Exception ex) {
            log.warn("Skipped seeding syllabus for {} v{}: {}", code, version, ex.getMessage());
        }
    }

    private static String formatDurationLabel(double hours, int mins) {
        String hText = hours == Math.rint(hours) ? String.valueOf((int) hours) : String.valueOf(hours);
        return hText + "h (" + mins + "m)";
    }

    private static List<ChapterSeed> buildJavaCoreChapters() {
        // 13 sessions totaling 40h (2h, 2.5h, 3h, 3.5h, 4h per session)
        return List.of(
                new ChapterSeed("Java Language Basics & Tooling", List.of(
                        s("JDK 21 Setup, Data Types & Control Flow", "Configure JDK/IDE and master primitives, operators, and loops.", "Concept/Lecture", "Morning", 2.0, "Offline", "Slides-01-Basics.pdf"),
                        s("Methods, Arrays & String Handling", "Manipulate strings, StringBuilder, and multi-dimensional arrays.", "Assignment/Lab", "Afternoon", 3.0, "Offline", "Lab-01-Strings.zip"),
                        s("Debugging & Clean Coding Standards", "Apply naming conventions, unit assertions, and debugger breakpoints.", "Seminar/Workshop", "Morning", 3.0, "Online", "Guide-CleanCode.md")
                )),
                new ChapterSeed("Object-Oriented Programming & Collections", List.of(
                        s("Classes, Objects, Constructors & Encapsulation", "Design cohesive domain classes with proper access modifiers.", "Concept/Lecture", "Morning", 3.0, "Offline", "Slides-02-OOP.pdf"),
                        s("Inheritance, Polymorphism & Interfaces", "Model extensible hierarchies using abstract classes and interfaces.", "Concept/Lecture", "Afternoon", 3.5, "Offline", "Slides-03-Polymorphism.pdf"),
                        s("OOP Design Workshop", "Refactor procedural logic into SOLID-compliant objects.", "Assignment/Lab", "Morning", 2.5, "Offline", "Lab-02-OOP.zip"),
                        s("Generics & Collections Framework", "Choose between List, Set, Queue, and Map implementations.", "Concept/Lecture", "Afternoon", 4.0, "Offline", "Slides-04-Collections.pdf"),
                        s("Collections & Comparator Lab", "Implement custom sorting, hashing, and collection transformations.", "Assignment/Lab", "Morning", 3.0, "Offline", "Lab-03-Collections.zip")
                )),
                new ChapterSeed("Exceptions, Streams, File I/O & Final Exam", List.of(
                        s("Exception Handling & Custom Exceptions", "Handle checked/unchecked errors cleanly with try-with-resources.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-05-Exceptions.pdf"),
                        s("Lambda Expressions & Stream API", "Write declarative pipelines with map, filter, reduce, and Collectors.", "Concept/Lecture", "Morning", 3.5, "Online", "Slides-06-Streams.pdf"),
                        s("File NIO.2 & JSON Serialization Lab", "Read/write files safely and process structured records.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-04-StreamsIO.zip"),
                        s("Mid-Module Knowledge Quiz", "Assess core syntax, OOP, and Collections mastery.", "Test/Quiz", "Morning", 2.0, "Online", "Quiz-JavaCore"),
                        s("Final Practical Capstone Exam", "Build a complete console & file-backed Java Core application.", "Exam", "Afternoon", 4.0, "Offline", "Exam-JavaCore-Practical")
                ))
        );
    }

    private static List<ChapterSeed> buildSpringBootChapters() {
        // 15 sessions totaling 48h
        return List.of(
                new ChapterSeed("Spring IoC & Boot Architecture", List.of(
                        s("IoC Container, Beans & Dependency Injection", "Understand Spring application context, scopes, and lifecycle.", "Concept/Lecture", "Morning", 2.5, "Offline", "Slides-01-SpringIoC.pdf"),
                        s("Spring Boot Auto-Configuration & Profiles", "Configure YAML/properties, profiles, and actuator endpoints.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-01-BootSetup.zip"),
                        s("RESTful Controller Design & Validation", "Design resource endpoints with DTOs and Bean Validation.", "Concept/Lecture", "Morning", 3.0, "Offline", "Slides-02-RestAPI.pdf")
                )),
                new ChapterSeed("Spring Data JPA & Persistence", List.of(
                        s("JPA Entities, Relationships & Mapping", "Map OneToMany, ManyToMany, and embedded audit fields.", "Concept/Lecture", "Afternoon", 4.0, "Offline", "Slides-03-JPA.pdf"),
                        s("Spring Data Repositories & JPQL", "Write derived queries, Specifications, and paginated endpoints.", "Assignment/Lab", "Morning", 3.0, "Offline", "Lab-02-Repositories.zip"),
                        s("Transactions, Locking & Query Optimization", "Prevent N+1 queries and configure @Transactional boundaries.", "Concept/Lecture", "Afternoon", 3.5, "Online", "Slides-04-Transactions.pdf"),
                        s("MapStruct & Layered Service Architecture Lab", "Separate Controller, Service, Repository, and Mapper cleanly.", "Assignment/Lab", "Morning", 3.5, "Offline", "Lab-03-LayeredCrud.zip")
                )),
                new ChapterSeed("Spring Security, JWT & Exception Handling", List.of(
                        s("Centralized Exception Handling (@RestControllerAdvice)", "Return standardized field-level validation and error payloads.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-05-Errors.pdf"),
                        s("Spring Security Filter Chain & JWT Auth", "Implement stateless JWT generation, refresh tokens, and RBAC.", "Concept/Lecture", "Morning", 4.0, "Offline", "Slides-06-Security.pdf"),
                        s("Method Security (@PreAuthorize) & RBAC Lab", "Enforce role and permission guards across REST endpoints.", "Assignment/Lab", "Afternoon", 3.0, "Offline", "Lab-04-Security.zip"),
                        s("OpenAPI / Swagger & Integration Testing", "Write MockMvc tests and document endpoints via Springdoc.", "Assignment/Lab", "Morning", 3.0, "Online", "Lab-05-MockMvc.zip")
                )),
                new ChapterSeed("Caching, Scheduling & Final Assessment", List.of(
                        s("File Upload, Email & Async Scheduling", "Process multipart uploads and background scheduled tasks.", "Concept/Lecture", "Afternoon", 2.5, "Online", "Slides-07-Async.pdf"),
                        s("Enterprise Backend Mini-Project Workshop", "Integrate multi-module REST APIs with full test coverage.", "Seminar/Workshop", "Morning", 3.5, "Offline", "Workshop-Project.md"),
                        s("Final Theory Quiz", "Evaluate Spring Boot, JPA, and Security concepts.", "Test/Quiz", "Afternoon", 2.0, "Online", "Quiz-SpringBoot"),
                        s("Final Practical Assessment", "Implement and test a secured Spring Boot REST module.", "Exam", "Morning", 4.0, "Offline", "Exam-SpringBoot")
                ))
        );
    }

    private static List<ChapterSeed> buildDatabaseSqlChapters() {
        // 10 sessions totaling 32h
        return List.of(
                new ChapterSeed("Relational Modeling & Normalization", List.of(
                        s("ERD Modeling & Relational Algebra", "Translate business entities into ER diagrams and foreign keys.", "Concept/Lecture", "Morning", 2.5, "Offline", "Slides-01-ERD.pdf"),
                        s("Normalization (1NF, 2NF, 3NF, BCNF)", "Eliminate update anomalies and redundant table structures.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-01-Normalization.sql"),
                        s("DDL Constraints, Keys & Schema Design", "Create tables with check constraints, unique keys, and cascades.", "Assignment/Lab", "Morning", 3.0, "Offline", "Lab-02-DDL.sql")
                )),
                new ChapterSeed("SQL Querying, Joins & Aggregation", List.of(
                        s("Joins, Subqueries & CTEs", "Combine multi-table datasets using INNER/LEFT joins and WITH CTEs.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-02-Joins.pdf"),
                        s("Window Functions & Analytical Queries", "Use ROW_NUMBER, RANK, PARTITION BY, and running totals.", "Assignment/Lab", "Morning", 4.0, "Offline", "Lab-03-WindowFn.sql"),
                        s("Views, Stored Procedures & Triggers", "Encapsulate reusable database logic and audit triggers.", "Concept/Lecture", "Afternoon", 3.5, "Online", "Slides-03-Proc.pdf"),
                        s("Complex Reporting Queries Lab", "Build analytical SQL reports over sample business schemas.", "Assignment/Lab", "Morning", 2.5, "Offline", "Lab-04-Reports.sql")
                )),
                new ChapterSeed("Indexing, ACID Transactions & Final Exam", List.of(
                        s("B-Tree Indexing & Execution Plan Tuning", "Analyze EXPLAIN plans and optimize slow SQL predicates.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-04-Tuning.pdf"),
                        s("ACID, Isolation Levels & Concurrency Control", "Prevent dirty reads, phantom reads, and deadlocks.", "Concept/Lecture", "Morning", 3.0, "Online", "Slides-05-ACID.pdf"),
                        s("Final SQL Practical & Theory Exam", "Design normalized schema and solve optimization tasks.", "Exam", "Afternoon", 4.0, "Offline", "Exam-Database-SQL")
                ))
        );
    }

    private static List<ChapterSeed> buildReactFrontendChapters() {
        // 13 sessions totaling 40h
        return List.of(
                new ChapterSeed("TypeScript & React Core Foundations", List.of(
                        s("Modern TypeScript for React Developers", "Apply strict interfaces, generics, union types, and utility types.", "Concept/Lecture", "Morning", 2.0, "Offline", "Slides-01-TS.pdf"),
                        s("Components, Props, JSX & Tailwind UI", "Build composable accessible UI components with Tailwind CSS.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-02-Components.pdf"),
                        s("Hooks: useState, useEffect & Custom Hooks", "Manage component state and side-effects without stale closures.", "Assignment/Lab", "Morning", 3.5, "Offline", "Lab-01-Hooks.zip"),
                        s("Forms with React Hook Form & Zod", "Build validated multi-field dialogs with schema inference.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-02-Forms.zip")
                )),
                new ChapterSeed("Routing, Server State & Auth Flows", List.of(
                        s("React Router v7 & Protected Routes", "Configure nested layouts, dynamic params, and RBAC route guards.", "Concept/Lecture", "Morning", 3.0, "Offline", "Slides-03-Router.pdf"),
                        s("Axios Interceptors & TanStack Query", "Fetch, cache, paginate, and invalidate server state cleanly.", "Assignment/Lab", "Afternoon", 4.0, "Offline", "Lab-03-Query.zip"),
                        s("Redux Toolkit Client State & Auth Session", "Manage global auth context, permissions, and token refresh.", "Concept/Lecture", "Morning", 3.0, "Online", "Slides-04-Redux.pdf"),
                        s("Data Tables, Filtering & Excel/CSV Export", "Implement search, debouncing, pagination, and export flows.", "Assignment/Lab", "Afternoon", 2.5, "Offline", "Lab-04-Tables.zip"),
                        s("Interactive Charts & Dashboard Composition", "Visualize metrics cleanly using Recharts and responsive grids.", "Assignment/Lab", "Morning", 3.5, "Online", "Lab-05-Charts.zip")
                )),
                new ChapterSeed("Testing, Performance & Capstone", List.of(
                        s("Component Testing with Vitest & Testing Library", "Write unit and UI integration tests for user flows.", "Concept/Lecture", "Afternoon", 3.0, "Offline", "Slides-05-Vitest.pdf"),
                        s("Memoization, Code Splitting & Accessibility", "Optimize re-renders and ensure keyboard/ARIA accessibility.", "Seminar/Workshop", "Morning", 3.0, "Online", "Workshop-Perf.md"),
                        s("Frontend Knowledge Quiz", "Evaluate TypeScript, React Hooks, and state patterns.", "Test/Quiz", "Afternoon", 2.0, "Online", "Quiz-React"),
                        s("Final Frontend Practical Exam", "Build and test a complete CRUD workspace module.", "Exam", "Morning", 4.0, "Offline", "Exam-React")
                ))
        );
    }

    private static List<ChapterSeed> buildDevOpsBasicChapters() {
        // 7 sessions totaling 24h
        return List.of(
                new ChapterSeed("Linux, Docker & Containerization", List.of(
                        s("Linux CLI, Networking & Process Essentials", "Navigate shells, permissions, ports, and system logs.", "Concept/Lecture", "Morning", 3.0, "Offline", "Slides-01-Linux.pdf"),
                        s("Docker Images, Dockerfiles & Multi-Stage Builds", "Package Spring Boot and React apps into minimal containers.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-01-Dockerfile.zip"),
                        s("Docker Compose & Multi-Service Networking", "Orchestrate backend, frontend, MySQL, and Redis locally.", "Assignment/Lab", "Morning", 3.5, "Offline", "Lab-02-Compose.zip")
                )),
                new ChapterSeed("CI/CD Pipelines, Cloud & Assessment", List.of(
                        s("GitHub Actions CI Pipelines & Automated Testing", "Automate build, test, lint, and artifact checks on PRs.", "Concept/Lecture", "Afternoon", 4.0, "Online", "Slides-02-CICD.pdf"),
                        s("Reverse Proxy (Nginx), TLS & Env Management", "Serve SPAs and proxy backend APIs safely without leaking secrets.", "Assignment/Lab", "Morning", 3.5, "Offline", "Lab-03-Nginx.zip"),
                        s("Container Monitoring & Log Troubleshooting", "Inspect container health checks, metrics, and runtime logs.", "Seminar/Workshop", "Afternoon", 2.5, "Online", "Workshop-Ops.md"),
                        s("Final DevOps Practical Assessment", "Containerize and configure CI for a full-stack app.", "Exam", "Morning", 4.0, "Offline", "Exam-DevOps")
                ))
        );
    }

    private static List<ChapterSeed> buildTestingQaChapters() {
        // 7 sessions totaling 20h
        return List.of(
                new ChapterSeed("Software Testing Fundamentals & Test Design", List.of(
                        s("Testing Pyramid, Test Plans & Defect Lifecycle", "Write effective test cases using boundary & equivalence partitioning.", "Concept/Lecture", "Morning", 2.0, "Offline", "Slides-01-QA.pdf"),
                        s("Unit Testing with JUnit 5 & Assertions", "Test domain logic, edge cases, and exception scenarios.", "Assignment/Lab", "Afternoon", 3.0, "Offline", "Lab-01-JUnit5.zip"),
                        s("Mocking Dependencies with Mockito", "Isolate service units using stubs, spies, and ArgumentCaptor.", "Assignment/Lab", "Morning", 3.0, "Offline", "Lab-02-Mockito.zip")
                )),
                new ChapterSeed("API, Integration & Automated E2E Testing", List.of(
                        s("REST API Testing with MockMvc & Postman", "Verify HTTP status codes, JSON contracts, and RBAC rules.", "Assignment/Lab", "Afternoon", 3.5, "Offline", "Lab-03-ApiTest.zip"),
                        s("Database Integration Testing & Testcontainers", "Test repositories and migrations against real DB behavior.", "Concept/Lecture", "Morning", 2.5, "Online", "Slides-02-Integration.pdf"),
                        s("Frontend & E2E Test Automation Overview", "Structure reliable regression suites with Vitest and Playwright.", "Seminar/Workshop", "Afternoon", 2.0, "Online", "Workshop-E2E.md"),
                        s("Final QA Automation Practical Exam", "Deliver unit and API integration tests for a sample service.", "Exam", "Morning", 4.0, "Offline", "Exam-QA")
                ))
        );
    }

    private static SessionSeed s(
            String content,
            String objectives,
            String deliveryType,
            String sessionTime,
            double durationHours,
            String trainingFormat,
            String materials
    ) {
        return new SessionSeed(content, objectives, deliveryType, sessionTime, durationHours, trainingFormat, materials);
    }

    private record ChapterSeed(String title, List<SessionSeed> sessions) {}

    private record SessionSeed(
            String content,
            String objectives,
            String deliveryType,
            String sessionTime,
            double durationHours,
            String trainingFormat,
            String materials
    ) {}
}
