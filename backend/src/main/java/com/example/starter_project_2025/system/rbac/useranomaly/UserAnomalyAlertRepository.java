package com.example.starter_project_2025.system.rbac.useranomaly;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserAnomalyAlertRepository extends JpaRepository<UserAnomalyAlert, Long> {

    java.util.Optional<UserAnomalyAlert> findFirstByUserId(Long userId);
}
