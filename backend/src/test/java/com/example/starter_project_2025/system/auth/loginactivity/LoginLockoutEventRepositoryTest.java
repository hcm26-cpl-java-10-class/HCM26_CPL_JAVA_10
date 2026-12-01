package com.example.starter_project_2025.system.auth.loginactivity;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DataJpaTest
class LoginLockoutEventRepositoryTest {

    @Autowired
    private LoginLockoutEventRepository repository;

    @Test
    void countsOnlyLockoutsAfterTheThirtyDayCutoff() {
        Instant now = Instant.now();
        repository.saveAllAndFlush(List.of(
                new LoginLockoutEvent(7L, now.minusSeconds(29L * 24 * 60 * 60)),
                new LoginLockoutEvent(7L, now.minusSeconds(2L * 24 * 60 * 60)),
                new LoginLockoutEvent(9L, now.minusSeconds(31L * 24 * 60 * 60))
        ));

        assertEquals(2, repository.countByLockedAtAfter(now.minusSeconds(30L * 24 * 60 * 60)));
        List<Object[]> perUser = repository.countByUserSince(now.minusSeconds(30L * 24 * 60 * 60));
        assertEquals(1, perUser.size());
        assertEquals(7L, ((Number) perUser.get(0)[0]).longValue());
        assertEquals(2L, ((Number) perUser.get(0)[1]).longValue());
    }
}
