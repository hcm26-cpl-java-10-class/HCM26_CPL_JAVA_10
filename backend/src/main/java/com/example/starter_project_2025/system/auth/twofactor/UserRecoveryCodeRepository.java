package com.example.starter_project_2025.system.auth.twofactor;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface UserRecoveryCodeRepository extends JpaRepository<UserRecoveryCode, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select code from UserRecoveryCode code where code.user.id = :userId and code.usedAt is null")
    List<UserRecoveryCode> findUnusedByUserIdForUpdate(@Param("userId") Long userId);

    void deleteAllByUser_Id(Long userId);
}
