package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.rbac.user.Gender;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:login_attempt_concurrency;DB_CLOSE_DELAY=-1")
@Import({LoginAttemptService.class, LoginLockoutProperties.class})
class LoginAttemptConcurrencyTest {

    private static final String EMAIL = "concurrent@example.com";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private LoginAttemptService loginAttemptService;

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentFailuresAreSerializedAndStopAtTheThreshold() throws Exception {
        User user = new User();
        user.setEmail(EMAIL);
        user.setUsername("concurrent-user");
        user.setPasswordHash("encoded");
        user.setFirstName("Concurrent");
        user.setDateOfBirth(java.time.LocalDate.of(1990, 1, 1));
        user.setGender(Gender.MALE.name());
        user.setIsActive(true);
        user.setLocked(false);
        user = userRepository.saveAndFlush(user);

        int requestCount = 10;
        ExecutorService executor = Executors.newFixedThreadPool(requestCount);
        CountDownLatch ready = new CountDownLatch(requestCount);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Long>> results = new ArrayList<>();
        try {
            for (int i = 0; i < requestCount; i++) {
                results.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    return loginAttemptService.recordFailedAttempt(EMAIL);
                }));
            }

            ready.await();
            start.countDown();
            for (Future<Long> result : results) {
                result.get();
            }
        } finally {
            executor.shutdownNow();
        }

        User persisted = userRepository.findById(user.getId()).orElseThrow();
        assertEquals(5, persisted.getFailedLoginAttempts());
        assertNotNull(persisted.getTemporaryLockedUntil());
    }
}
