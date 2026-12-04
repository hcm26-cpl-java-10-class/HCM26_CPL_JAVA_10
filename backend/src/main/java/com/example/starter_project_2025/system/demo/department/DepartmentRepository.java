package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DepartmentRepository
        extends BaseCrudRepository<Department, Long> {

    long countByIdIn(Iterable<Long> ids);

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCaseAndIdNot(
            String code, Long id
    );

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(
            String name, Long id
    );

    Optional<Department> findByCodeIgnoreCase(String code);

    List<Department> findAllByTenantIsNull();

    List<Department> findAllByTenant_Id(Long tenantId);

    List<Department> findAllByTenant_IdAndIdIn(
            Long tenantId,
            Collection<Long> ids
    );

    @Query("""
            select count(distinct u.id)
            from User u join u.departments d
            where d.id = :departmentId
              and (d.tenant is null or u.tenantId = d.tenant.id)
            """)
    long countUsersByDepartmentId(@Param("departmentId") Long departmentId);

    @Query("select count(distinct u.id) from User u join u.departments d where d.id = :departmentId")
    long countAllUsersLinkedToDepartment(@Param("departmentId") Long departmentId);

    @Query("select count(e) from CourseEnrollment e where e.department.id = :departmentId")
    long countCourseEnrollmentsByDepartmentId(@Param("departmentId") Long departmentId);

    @Query("""
            select count(distinct u.id)
            from User u join u.departments d join u.roles role
            where d.id = :departmentId and u.isActive = true
              and role.name = 'STUDENT'
              and (d.tenant is null or u.tenantId = d.tenant.id)
            """)
    long countActiveStudentsByDepartmentId(@Param("departmentId") Long departmentId);

    @Query(
            value = """
                    select distinct u from User u join u.departments d
                    where d.id = :departmentId
                      and (d.tenant is null or u.tenantId = d.tenant.id)
                      and (:roleName is null or exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and upper(role.name) = upper(:roleName)
                      ))
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%')))
                    """,
            countQuery = """
                    select count(distinct u.id) from User u join u.departments d
                    where d.id = :departmentId
                      and (d.tenant is null or u.tenantId = d.tenant.id)
                      and (:roleName is null or exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and upper(role.name) = upper(:roleName)
                      ))
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%')))
                    """
    )
    Page<User> findDepartmentUsers(
            @Param("departmentId") Long departmentId,
            @Param("roleName") String roleName,
            @Param("search") String search,
            Pageable pageable
    );

    @Query("""
            select distinct role.name from User u
            join u.departments d join u.roles role
            where d.id = :departmentId
              and (d.tenant is null or u.tenantId = d.tenant.id)
            order by role.name
            """)
    List<String> findDepartmentUserRoles(@Param("departmentId") Long departmentId);

    @Query(
            value = """
                    select distinct u from User u join u.departments d
                    where d.id = :departmentId and u.isActive = true
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and (d.tenant is null or u.tenantId = d.tenant.id)
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%')))
                    """,
            countQuery = """
                    select count(distinct u.id) from User u join u.departments d
                    where d.id = :departmentId and u.isActive = true
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and (d.tenant is null or u.tenantId = d.tenant.id)
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%')))
                    """
    )
    Page<User> findActiveStudentMembers(
            @Param("departmentId") Long departmentId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query(
            value = """
                    select distinct u from User u
                    where u.tenantId = :tenantId and u.isActive = true
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and not exists (
                          select d.id from User member join member.departments d
                          where member.id = u.id and d.id = :departmentId
                      )
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%')))
                    """,
            countQuery = """
                    select count(distinct u.id) from User u
                    where u.tenantId = :tenantId and u.isActive = true
                      and exists (
                          select role.id from User member join member.roles role
                          where member.id = u.id and role.name = 'STUDENT'
                      )
                      and not exists (
                          select d.id from User member join member.departments d
                          where member.id = u.id and d.id = :departmentId
                      )
                      and (:search is null
                           or lower(u.email) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%')))
                    """
    )
    Page<User> findAssignableStudents(
            @Param("departmentId") Long departmentId,
            @Param("tenantId") Long tenantId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query(
            value = """
                    select distinct u from User u
                    where u.tenantId = :tenantId and u.isActive = true
                      and not exists (
                          select d.id from User member join member.departments d
                          where member.id = u.id and d.id = :departmentId
                      )
                      and (:search is null
                           or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%')))
                    """,
            countQuery = """
                    select count(distinct u.id) from User u
                    where u.tenantId = :tenantId and u.isActive = true
                      and not exists (
                          select d.id from User member join member.departments d
                          where member.id = u.id and d.id = :departmentId
                      )
                      and (:search is null
                           or lower(coalesce(u.email, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.firstName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.lastName, '')) like lower(concat('%', :search, '%'))
                           or lower(coalesce(u.userCode, '')) like lower(concat('%', :search, '%')))
                    """
    )
    Page<User> findAssignableUsers(
            @Param("departmentId") Long departmentId,
            @Param("tenantId") Long tenantId,
            @Param("search") String search,
            Pageable pageable
    );
}
