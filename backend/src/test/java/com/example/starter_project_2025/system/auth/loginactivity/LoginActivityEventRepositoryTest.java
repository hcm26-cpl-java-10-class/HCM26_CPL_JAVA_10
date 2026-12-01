package com.example.starter_project_2025.system.auth.loginactivity;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;
import java.time.Duration;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DataJpaTest
class LoginActivityEventRepositoryTest {

    @Autowired
    private LoginActivityEventRepository repository;

    @Test
    void aggregatesFailuresAndSuccessesWithinEachWindow() {
        Instant now = Instant.now();
        repository.save(new LoginActivityEvent(4L, LoginActivityOutcome.FAILURE, now.minus(5, ChronoUnit.MINUTES)));
        repository.save(new LoginActivityEvent(4L, LoginActivityOutcome.FAILURE, now.minus(2, ChronoUnit.HOURS)));
        repository.save(new LoginActivityEvent(4L, LoginActivityOutcome.SUCCESS, now.minus(30, ChronoUnit.MINUTES)));
        repository.saveAndFlush(new LoginActivityEvent(4L, LoginActivityOutcome.FAILURE, now.minus(8, ChronoUnit.DAYS)));

        LoginActivityAggregate aggregate = repository.aggregateSince(
                        LoginActivityOutcome.FAILURE,
                        LoginActivityOutcome.SUCCESS,
                        now.minus(15, ChronoUnit.MINUTES),
                        now.minus(1, ChronoUnit.DAYS),
                        now.minus(7, ChronoUnit.DAYS),
                        now.minus(30, ChronoUnit.DAYS))
                .getFirst();

        assertEquals(1L, aggregate.failuresLast15Minutes());
        assertEquals(2L, aggregate.failuresLast24Hours());
        assertEquals(2L, aggregate.failuresLast7Days());
        assertEquals(1L, aggregate.successesLast24Hours());
        assertEquals(4L, aggregate.eventsLast30Days());
        assertEquals(0, Duration.between(now.minus(5, ChronoUnit.MINUTES), aggregate.lastActivityAt()).toMillis());
    }

    @Test
    void pagesRecentActivityInDescendingOrderAndExcludesOlderEvents() {
        Instant now = Instant.now();
        repository.save(new LoginActivityEvent(9L, LoginActivityOutcome.FAILURE, now.minus(3, ChronoUnit.DAYS)));
        repository.save(new LoginActivityEvent(9L, LoginActivityOutcome.SUCCESS, now.minus(1, ChronoUnit.DAYS)));
        repository.saveAndFlush(new LoginActivityEvent(9L, LoginActivityOutcome.FAILURE, now.minus(31, ChronoUnit.DAYS)));

        Page<LoginActivityEvent> page = repository.findByUserIdAndOccurredAtAfterOrderByOccurredAtDesc(
                9L,
                now.minus(30, ChronoUnit.DAYS),
                PageRequest.of(0, 1)
        );

        assertEquals(2, page.getTotalElements());
        assertEquals(1, page.getContent().size());
        assertEquals(LoginActivityOutcome.SUCCESS, page.getContent().get(0).getOutcome());
    }
}
