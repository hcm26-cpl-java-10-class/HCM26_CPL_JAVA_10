package com.example.starter_project_2025.system.rbac.role_access_request;

import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RoleAccessRequestRepository extends
        JpaRepository<RoleAccessRequest, Long>,
        JpaSpecificationExecutor<RoleAccessRequest> {

    boolean existsByRequester_IdAndRequestedRole_IdAndStatus(
            Long requesterId,
            Long requestedRoleId,
            RoleAccessRequestStatus status
    );

    List<RoleAccessRequest> findAllByRequester_IdAndStatus(
            Long requesterId,
            RoleAccessRequestStatus status
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select user from User user where user.id = :id")
    Optional<User> findUserByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select request from RoleAccessRequest request where request.id = :id")
    Optional<RoleAccessRequest> findByIdForUpdate(@Param("id") Long id);
}
