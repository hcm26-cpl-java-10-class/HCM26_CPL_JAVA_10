package com.example.starter_project_2025.system.auth.loginactivity;

import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class LoginActivityRecorder {

    private final LoginActivityEventRepository eventRepository;
    private final UserRepository userRepository;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(String email) {
        userRepository.findByEmail(email).ifPresent(user ->
                eventRepository.save(new LoginActivityEvent(
                        user.getId(),
                        LoginActivityOutcome.FAILURE,
                        Instant.now()
                ))
        );
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSuccess(Long userId) {
        eventRepository.save(new LoginActivityEvent(
                userId,
                LoginActivityOutcome.SUCCESS,
                Instant.now()
        ));
    }
}
