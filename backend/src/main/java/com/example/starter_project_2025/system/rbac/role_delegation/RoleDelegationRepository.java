package com.example.starter_project_2025.system.rbac.role_delegation;

import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface RoleDelegationRepository extends JpaRepository<RoleDelegation, Long>,
        JpaSpecificationExecutor<RoleDelegation> {

    boolean existsByDelegatee_IdAndRole_IdAndStatusIn(
            Long delegateeId,
            Long roleId,
            Collection<RoleDelegationStatus> statuses
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select delegation from RoleDelegation delegation where delegation.id = :id")
    Optional<RoleDelegation> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select delegation from RoleDelegation delegation
            where delegation.status = :status
              and delegation.startAt <= :now
            order by delegation.startAt asc
            """)
    List<RoleDelegation> findDueToStart(
            @Param("status") RoleDelegationStatus status,
            @Param("now") LocalDateTime now
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select delegation from RoleDelegation delegation
            where delegation.status = :status
              and delegation.endAt <= :now
            order by delegation.endAt asc
            """)
    List<RoleDelegation> findDueToExpire(
            @Param("status") RoleDelegationStatus status,
            @Param("now") LocalDateTime now
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select user from User user where user.id = :id")
    Optional<User> findUserByIdForUpdate(@Param("id") Long id);
}
