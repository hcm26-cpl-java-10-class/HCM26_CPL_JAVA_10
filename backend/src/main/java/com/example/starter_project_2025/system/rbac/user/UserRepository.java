
package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.system.demo.department.DepartmentMemberDTO;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends BaseCrudRepository<User, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForLoginLockout(@Param("id") Long id);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id in :ids order by u.id")
    List<User> lockForContribution(@Param("ids") java.util.Collection<Long> ids);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForTransferUpdate(@Param("id") Long id);

    Optional<User> findByEmail(String email);

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);

    @Query("select u from User u where lower(u.email) in :emails")
    List<User> findAllByEmailLowerIn(@Param("emails") java.util.Collection<String> emails);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.email = :email")
    Optional<User> findByEmailForLoginAttempt(@Param("email") String email);

    // Tìm User theo email, không phân biệt chữ hoa và chữ thường.
    Optional<User> findByEmailIgnoreCase(String email);

    // Tìm ID User theo tên hoặc email.
    @Query("""
            select u.id
            from User u
            where lower(coalesce(u.firstName, '')) like lower(concat('%', :actorName, '%'))
               or lower(coalesce(u.lastName, '')) like lower(concat('%', :actorName, '%'))
               or lower(concat(
                    coalesce(u.firstName, ''),
                    ' ',
                    coalesce(u.lastName, '')
               )) like lower(concat('%', :actorName, '%'))
               or lower(coalesce(u.email, '')) like lower(concat('%', :actorName, '%'))
            """)
    List<Long> findIdsByActorName(
            @Param("actorName") String actorName
    );

    @EntityGraph(attributePaths = {"roles", "departments"})
    @Query("select distinct u from User u where u.id in :ids")
    List<User> findAllByIdInWithRelations(@Param("ids") java.util.Collection<Long> ids);

    List<User> findByEmailEndingWithIgnoreCase(String emailSuffix);

    List<User> findByTenantIdAndIsActiveTrue(Long tenantId);

    Optional<User> findByIdAndIsActiveTrue(Long id);

    @Query(
            value = """
                    select u from User u
                    where u.tenantId = :tenantId
                      and u.isActive = true
                      and u.locked = false
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and (
                          :search is null
                          or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                              like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%'))
                      )
                    """,
            countQuery = """
                    select count(u) from User u
                    where u.tenantId = :tenantId
                      and u.isActive = true
                      and u.locked = false
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and (
                          :search is null
                          or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                              like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%'))
                      )
                    """
    )
    Page<User> searchActiveStudentsByTenantId(
            @Param("tenantId") Long tenantId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query(
            value = """
                    select distinct u from User u
                    join u.roles role
                    join role.permissions permission
                    where u.tenantId = :tenantId
                      and u.isActive = true
                      and u.locked = false
                      and role.isActive = true
                      and permission.isActive = true
                      and permission.name in ('INTERVIEW_SCORE', 'INTERVIEW_MANAGE')
                      and (
                          :search is null
                          or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                              like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                      )
                    """,
            countQuery = """
                    select count(distinct u.id) from User u
                    join u.roles role
                    join role.permissions permission
                    where u.tenantId = :tenantId
                      and u.isActive = true
                      and u.locked = false
                      and role.isActive = true
                      and permission.isActive = true
                      and permission.name in ('INTERVIEW_SCORE', 'INTERVIEW_MANAGE')
                      and (
                          :search is null
                          or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                              like lower(concat('%', :search, '%'))
                          or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                      )
                    """
    )
    Page<User> searchActiveInterviewReviewersByTenantId(
            @Param("tenantId") Long tenantId,
            @Param("search") String search,
            Pageable pageable
    );

    boolean existsByEmail(String email);

    boolean existsByUserCode(String userCode);

    @Query("select lower(u.username), u.id from User u where lower(u.username) in :usernames")
    List<Object[]> findUsernameOwners(@Param("usernames") java.util.Collection<String> usernames);

    @Query("select lower(u.employeeCode), u.id from User u where lower(u.employeeCode) in :codes")
    List<Object[]> findEmployeeCodeOwners(@Param("codes") java.util.Collection<String> codes);

    @Query("select u.userCode from User u where u.userCode in :codes")
    List<String> findExistingUserCodes(@Param("codes") java.util.Collection<String> codes);

    Optional<User> findByUsernameIgnoreCase(String username);

    Optional<User> findByEmployeeCodeIgnoreCase(String employeeCode);

    Long countByIsActive(Boolean isActive);

    Long countByLocked(Boolean locked);

    long countByLockedTrue();

    @Query("""
            select u from User u
            where u.locked = true
              and (u.lockedUntil is null or u.lockedUntil > :now)
              and (:requiresAdminUnlock = false or u.lockedUntil is null)
              and (:loginProtectionRequiresAdminUnlock = false
                   or (u.lockSource = :loginProtectionLockSource and u.lockedUntil is null))
              and (:search is null
                   or lower(u.email) like lower(concat('%', :search, '%'))
                   or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                   or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%')))
            """)
    Page<User> searchLockedAccounts(
            @Param("now") Instant now,
            @Param("requiresAdminUnlock") boolean requiresAdminUnlock,
            @Param("loginProtectionRequiresAdminUnlock") boolean loginProtectionRequiresAdminUnlock,
            @Param("loginProtectionLockSource") User.LockSource loginProtectionLockSource,
            @Param("search") String search,
            Pageable pageable
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update User u set u.locked = false, u.lockedUntil = null, u.lockSource = null, "
            + "u.lockReason = null, u.loginFailureResetAt = :now "
            + "where u.locked = true and u.lockedUntil is not null and u.lockedUntil <= :now")
    int unlockExpiredLoginLocks(@Param("now") Instant now);

    @Query("select count(u) from User u where u.locked = true or u.temporaryLockedUntil > :now")
    long countCurrentlyLockedAccounts(@Param("now") Instant now);

    @Query("""
            select u from User u
            where (u.locked = true or u.temporaryLockedUntil > :now)
              and (:requiresAdminUnlock = false or u.locked = true)
              and (:loginProtectionRequiresAdminUnlock = false
                   or (u.locked = true and u.lockReason = :loginProtectionReason))
              and (:search is null
                   or lower(u.email) like lower(concat('%', :search, '%'))
                   or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                      like lower(concat('%', :search, '%')))
            """)
    Page<User> findLockedAccounts(
            @Param("now") Instant now,
            @Param("requiresAdminUnlock") boolean requiresAdminUnlock,
            @Param("loginProtectionRequiresAdminUnlock") boolean loginProtectionRequiresAdminUnlock,
            @Param("loginProtectionReason") UserLockReason loginProtectionReason,
            @Param("search") String search,
            Pageable pageable
    );

    List<User> findAllByDepartments_Id(Long departmentId);

    @Query("""
            select distinct u.id from User u join u.roles role
            where upper(role.name) = 'ADMIN' and u.id in :userIds
            """)
    List<Long> findAdminUserIds(@Param("userIds") java.util.Collection<Long> userIds);

    List<User> findAllByDepartments_IdAndIsActiveTrue(Long departmentId);

    @Query("select distinct u from User u join u.roles role "
            + "join u.departments department "
            + "where department.id = :departmentId and u.isActive = true "
            + "and role.name = 'STUDENT' order by u.firstName, u.lastName")
    List<User> findActiveStudentsByDepartmentId(
            @Param("departmentId") Long departmentId
    );

    @Query("select count(distinct u.id) from User u join u.roles role "
            + "join u.departments department "
            + "where department.id = :departmentId and u.isActive = true "
            + "and role.name = 'STUDENT'")
    long countActiveStudentsByDepartmentId(
            @Param("departmentId") Long departmentId
    );

    @Query(
            value = "select new com.example.starter_project_2025.system.demo.department.DepartmentMemberDTO("
                    + "u.id, u.email, u.firstName, u.lastName, department.id, department.name) "
                    + "from User u join u.departments department "
                    + "where department.id = :departmentId and u.isActive = true "
                    + "and exists (select role.id from User member join member.roles role "
                    + "where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))",
            countQuery = "select count(u) from User u where u.isActive = true "
                    + "and exists (select department.id from User member "
                    + "join member.departments department where member.id = u.id "
                    + "and department.id = :departmentId) "
                    + "and exists (select role.id from User member join member.roles role "
                    + "where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))"
    )
    Page<DepartmentMemberDTO> searchActiveStudentsByDepartmentId(
            @Param("departmentId") Long departmentId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query(
            value = "select new com.example.starter_project_2025.system.demo.department.DepartmentMemberDTO("
                    + "u.id, u.email, u.firstName, u.lastName, null, null) "
                    + "from User u "
                    + "where u.isActive = true and exists (select role.id from User member "
                    + "join member.roles role where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))",
            countQuery = "select count(u) from User u "
                    + "where u.isActive = true and exists (select role.id from User member "
                    + "join member.roles role where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))"
    )
    Page<DepartmentMemberDTO> searchActiveStudents(
            @Param("search") String search,
            Pageable pageable
    );

    @Query(
            value = "select new com.example.starter_project_2025.system.demo.department.DepartmentMemberDTO("
                    + "u.id, u.email, u.firstName, u.lastName, null, null) "
                    + "from User u "
                    + "where not exists (select department.id from User member "
                    + "join member.departments department where member.id = u.id "
                    + "and department.id = :departmentId) "
                    + "and u.isActive = true and exists (select role.id from User member "
                    + "join member.roles role where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))",
            countQuery = "select count(u) from User u "
                    + "where not exists (select department.id from User member "
                    + "join member.departments department where member.id = u.id "
                    + "and department.id = :departmentId) "
                    + "and u.isActive = true and exists (select role.id from User member "
                    + "join member.roles role where member.id = u.id and role.name = 'STUDENT') "
                    + "and (:search is null or lower(u.email) like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.firstName, '')) "
                    + "like lower(concat('%', :search, '%')) "
                    + "or lower(coalesce(u.lastName, '')) "
                    + "like lower(concat('%', :search, '%')))"
    )
    Page<DepartmentMemberDTO> searchActiveStudentsOutsideDepartment(
            @Param("departmentId") Long departmentId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query("select department.id, count(distinct u.id) from User u join u.roles role "
            + "join u.departments department "
            + "where u.isActive = true and role.name = 'STUDENT' group by department.id")
    List<Object[]> countActiveStudentsPerDepartment();

    long countByRolesId(Long roleId);

    @Query("""
            select distinct u from User u
            join u.roles r
            where r.name = :roleName
              and u.isActive = true
            order by u.email asc
            """)
    List<User> findActiveUsersByRoleName(@Param("roleName") String roleName);

    @Query("""
            select distinct u from User u
            join u.roles role
            where u.tenantId = :tenantId
              and u.isActive = true
              and role.name in :roleNames
            order by u.firstName, u.lastName, u.id
            """)
    List<User> findActiveUsersByTenantIdAndRoleNameIn(
            @Param("tenantId") Long tenantId,
            @Param("roleNames") java.util.Collection<String> roleNames);

    @Query("select distinct u from User u join u.roles role "
            + "where role.name = 'ADMIN' and u.isActive = true")
    List<User> findActiveAdmins();

    List<User> findByBlockedUntilAfterOrderByBlockedUntilAsc(java.time.LocalDateTime now);

    List<User> findByBlockedUntilNotNullAndBlockedUntilBefore(java.time.LocalDateTime now);

    @Query("""
            select distinct u from User u
            join u.roles role
            join role.permissions permission
            where u.isActive = true
              and role.isActive = true
              and permission.name = 'STUDENT_TRANSFER_UPDATE'
              and (:tenantId is null or u.tenantId = :tenantId)
            order by u.email
            """)
    List<User> findActiveStudentTransferApprovers(@Param("tenantId") Long tenantId);
}
