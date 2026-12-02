package com.example.starter_project_2025.system.auth.loginactivity;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class LoginActivityRecorderTest {

    private static final String EMAIL = "user@example.com";

    private LoginActivityEventRepository eventRepository;
    private UserRepository userRepository;
    private LoginActivityRecorder recorder;

    @BeforeEach
    void setUp() {
        eventRepository = mock(LoginActivityEventRepository.class);
        userRepository = mock(UserRepository.class);
        recorder = new LoginActivityRecorder(eventRepository, userRepository);
    }

    @Test
    void recordsFailureOnlyForAnExistingAccount() {
        User user = new User();
        user.setId(7L);
        when(userRepository.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(eventRepository.countByUserIdAndOutcomeAndOccurredAtGreaterThanEqual(
                eq(7L), eq(LoginActivityOutcome.FAILURE), any())).thenReturn(1L);

        recorder.recordFailure(EMAIL);

        verify(eventRepository).save(argThat(event ->
                event.getUserId().equals(7L)
                        && event.getOutcome() == LoginActivityOutcome.FAILURE
                        && event.getOccurredAt() != null
        ));
        verify(userRepository).findByEmailIgnoreCase(EMAIL);
    }

    @Test
    void doesNotPersistUnknownEmails() {
        when(userRepository.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.empty());

        recorder.recordFailure(EMAIL);

        verify(eventRepository, never()).save(any(LoginActivityEvent.class));
    }
}
