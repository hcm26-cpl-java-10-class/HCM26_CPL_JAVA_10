package com.example.starter_project_2025.system.rbac.role_delegation;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class RoleDelegationScheduler {

    RoleDelegationService service;

    @Scheduled(fixedRate = 60000)
    public void processDueDelegations() {
        service.processDueDelegations();
    }
}
