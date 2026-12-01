package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.system.demo.department.DepartmentMemberDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends BaseCrudRepository<User, Long> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id in :ids order by u.id")
    List<User> lockForContribution(@Param("ids") java.util.Collection<Long> ids);

    Optional<User> findByEmail(String email);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.email = :email")
    Optional<User> findByEmailForLoginAttempt(@Param("email") String email);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :userId")
    Optional<User> findByIdForUpdate(@Param("userId") Long userId);

    /** Used by the user import: the accounts of many emails (given in lower case) in one query. */
    @Query("select u from User u where lower(u.email) in :emails")
    List<User> findAllByEmailLowerIn(@Param("emails") java.util.Collection<String> emails);

    @EntityGraph(attributePaths = {"roles", "departments"})
    @Query("select distinct u from User u where u.id in :ids")
    List<User> findAllByIdInWithRelations(@Param("ids") java.util.Collection<Long> ids);

    List<User> findByEmailEndingWithIgnoreCase(String emailSuffix);

    List<User> findByTenantIdAndIsActiveTrue(Long tenantId);

    Optional<User> findByIdAndIsActiveTrue(Long id);

    boolean existsByEmail(String email);

    boolean existsByUserCode(String userCode);

    /** Used by the user import: who owns each of many usernames (given in lower case), as {lower(username), id}, in one query. */
    @Query("select lower(u.username), u.id from User u where lower(u.username) in :usernames")
    List<Object[]> findUsernameOwners(@Param("usernames") java.util.Collection<String> usernames);

    /** Used by the user import: who owns each of many employee codes (given in lower case), as {lower(code), id}, in one query. */
    @Query("select lower(u.employeeCode), u.id from User u where lower(u.employeeCode) in :codes")
    List<Object[]> findEmployeeCodeOwners(@Param("codes") java.util.Collection<String> codes);

    /** Used by the student code generator: which of many candidate codes are already taken, in one query. */
    @Query("select u.userCode from User u where u.userCode in :codes")
    List<String> findExistingUserCodes(@Param("codes") java.util.Collection<String> codes);

    Optional<User> findByUsernameIgnoreCase(String username);

    Optional<User> findByEmployeeCodeIgnoreCase(String employeeCode);

    Long countByIsActive(Boolean isActive);

    Long countByLocked(Boolean locked);

    @Query("select count(u) from User u where u.locked = true or u.temporaryLockedUntil > :now")
    long countCurrentlyLockedAccounts(@Param("now") Instant now);

    List<User> findAllByDepartments_Id(Long departmentId);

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
}
