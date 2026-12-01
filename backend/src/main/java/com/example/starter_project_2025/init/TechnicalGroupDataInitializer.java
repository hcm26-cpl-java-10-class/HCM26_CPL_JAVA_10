package com.example.starter_project_2025.init;

import com.example.starter_project_2025.config.startup.StartupMutation;
import com.example.starter_project_2025.system.technicalgroup.TechnicalGroup;
import com.example.starter_project_2025.system.technicalgroup.TechnicalGroupRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds baseline technical groups so Topics & Training Programs share dynamic database options.
 */
@Slf4j
@Order(11)
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@StartupMutation
public class TechnicalGroupDataInitializer implements CommandLineRunner {

    TechnicalGroupRepository technicalGroupRepository;

    @Override
    @Transactional
    public void run(String... args) {
        upsert("JAVA", "Java", "Enterprise Java, JVM & Spring ecosystem", 1);
        upsert("FRONTEND", "Frontend", "Web UI engineering, HTML/CSS/JS & modern frameworks", 2);
        upsert("BACKEND", "Backend", "Server-side APIs, microservices & system integration", 3);
        upsert("DATABASE", "Database", "Relational & NoSQL data modeling, SQL & performance tuning", 4);
        upsert("DEVOPS", "DevOps", "Containerization, CI/CD automation & infrastructure", 5);
        upsert("TESTING", "Testing", "QA engineering, unit testing & automated E2E suites", 6);
        upsert("REACT", "React", "React & TypeScript single-page applications", 7);
        upsert("PYTHON", "Python", "Python programming, scripting & backend services", 8);
        upsert("CPP", "CPP", "C/C++ systems and embedded programming", 9);
        upsert("COBOL", "COBOL", "Mainframe & legacy enterprise COBOL tracks", 10);
        upsert("CLOUD", "Cloud", "Cloud architecture, Kubernetes & managed services", 11);
        upsert("SECURITY", "Security", "Application security, IAM & secure coding practices", 12);
        upsert("MOBILE", "Mobile", "iOS, Android & cross-platform mobile development", 13);
        upsert("DATA_ENGINEERING", "Data Engineering", "ETL pipelines, data warehousing & big data", 14);
        upsert("AI_ML", "AI / Machine Learning", "Machine learning, GenAI & applied data science", 15);
        upsert("SOFT_SKILLS", "Soft Skills", "Communication, Agile teamwork & career readiness", 16);
        upsert("OTHERS", "Others", "Cross-cutting or specialized training tracks", 17);

        log.info("TechnicalGroupDataInitializer: ensured baseline technical groups in database.");
    }

    private void upsert(String code, String name, String description, int displayOrder) {
        if (technicalGroupRepository.findByCodeIgnoreCase(code).isPresent()
                || technicalGroupRepository.findByNameIgnoreCase(name).isPresent()) {
            return;
        }
        TechnicalGroup entity = TechnicalGroup.builder()
                .code(code)
                .name(name)
                .description(description)
                .displayOrder(displayOrder)
                .isActive(true)
                .build();
        technicalGroupRepository.save(entity);
    }
}
