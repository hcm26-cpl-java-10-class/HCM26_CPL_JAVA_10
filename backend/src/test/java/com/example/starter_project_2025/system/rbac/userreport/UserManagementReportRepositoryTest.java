package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DataJpaTest
@ActiveProfiles("test")
class UserManagementReportRepositoryTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private UserRepository userRepository;

    @Test
    void countsPermanentAndCurrentlyTemporaryLockedAccountsOnly() {
        Instant now = Instant.now();
        entityManager.persist(user(true, null));
        entityManager.persist(user(false, now.plusSeconds(60)));
        entityManager.persist(user(false, now.minusSeconds(60)));
        entityManager.flush();

        assertEquals(2, userRepository.countCurrentlyLockedAccounts(now));
    }

    private User user(boolean permanentlyLocked, Instant temporaryLockedUntil) {
        User user = new User();
        user.setEmail(UUID.randomUUID() + "@report.test");
        user.setPasswordHash("unused");
        user.setFirstName("Report test");
        user.setLocked(permanentlyLocked);
        user.setTemporaryLockedUntil(temporaryLockedUntil);
        return user;
    }
}
