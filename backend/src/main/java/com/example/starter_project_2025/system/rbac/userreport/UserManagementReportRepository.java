package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.system.rbac.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface UserManagementReportRepository extends Repository<User, Long> {

    @Query("""
            select r.id, r.name, count(distinct u.id)
            from User u join u.roles r
            where (:fromDate is null or u.createdAt >= :fromDate)
              and (:toDate is null or u.createdAt < :toDate)
              and (:roleId is null or r.id = :roleId)
              and (:departmentId is null or exists (
                  select d.id from User departmentUser join departmentUser.departments d
                  where departmentUser.id = u.id and d.id = :departmentId
              ))
              and (:withoutDepartment = false or u.departments is empty)
              and (:status is null
                   or (:status = 'ACTIVE' and u.isActive = true and u.locked = false)
                   or (:status = 'INACTIVE' and u.isActive = false and u.locked = false)
                   or (:status = 'LOCKED' and u.locked = true))
              and (:activityStatus is null
                   or (:activityStatus = 'NEVER_LOGGED_IN' and u.lastLoginAt is null)
                   or (:activityStatus = 'INACTIVE_90_DAYS' and u.lastLoginAt < :inactiveSince))
              and (:search is null
                   or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                   or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                   or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                      like concat('%', :search, '%'))
            group by r.id, r.name
            order by r.name
            """)
    List<Object[]> countUsersByRole(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("roleId") Long roleId,
            @Param("departmentId") Long departmentId,
            @Param("withoutDepartment") boolean withoutDepartment,
            @Param("status") String status,
            @Param("activityStatus") String activityStatus,
            @Param("inactiveSince") LocalDateTime inactiveSince,
            @Param("search") String search);

    @Query("""
            select d.id, d.name, count(distinct u.id)
            from User u join u.departments d
            where (:fromDate is null or u.createdAt >= :fromDate)
              and (:toDate is null or u.createdAt < :toDate)
              and (:roleId is null or exists (
                  select r.id from User roleUser join roleUser.roles r
                  where roleUser.id = u.id and r.id = :roleId
              ))
              and (:departmentId is null or d.id = :departmentId)
              and (:withoutDepartment = false or u.departments is empty)
              and (:status is null
                   or (:status = 'ACTIVE' and u.isActive = true and u.locked = false)
                   or (:status = 'INACTIVE' and u.isActive = false and u.locked = false)
                   or (:status = 'LOCKED' and u.locked = true))
              and (:activityStatus is null
                   or (:activityStatus = 'NEVER_LOGGED_IN' and u.lastLoginAt is null)
                   or (:activityStatus = 'INACTIVE_90_DAYS' and u.lastLoginAt < :inactiveSince))
              and (:search is null
                   or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                   or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                   or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                      like concat('%', :search, '%'))
            group by d.id, d.name
            order by d.name
            """)
    List<Object[]> countUsersByDepartment(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("roleId") Long roleId,
            @Param("departmentId") Long departmentId,
            @Param("withoutDepartment") boolean withoutDepartment,
            @Param("status") String status,
            @Param("activityStatus") String activityStatus,
            @Param("inactiveSince") LocalDateTime inactiveSince,
            @Param("search") String search);

    @Query("""
            select count(u),
                   sum(case when u.isActive = true and u.locked = false then 1 else 0 end),
                   sum(case when u.isActive = false and u.locked = false then 1 else 0 end),
                   sum(case when u.locked = true then 1 else 0 end),
                   sum(case when u.departments is empty then 1 else 0 end),
                   sum(case when u.lastLoginAt is null then 1 else 0 end),
                   sum(case when u.lastLoginAt is not null and u.lastLoginAt < :inactiveSince then 1 else 0 end)
            from User u
            where (:fromDate is null or u.createdAt >= :fromDate)
              and (:toDate is null or u.createdAt < :toDate)
              and (:roleId is null or exists (
                  select r.id from User roleUser join roleUser.roles r
                  where roleUser.id = u.id and r.id = :roleId
              ))
              and (:departmentId is null or exists (
                  select d.id from User departmentUser join departmentUser.departments d
                  where departmentUser.id = u.id and d.id = :departmentId
              ))
              and (:withoutDepartment = false or u.departments is empty)
              and (:status is null
                   or (:status = 'ACTIVE' and u.isActive = true and u.locked = false)
                   or (:status = 'INACTIVE' and u.isActive = false and u.locked = false)
                   or (:status = 'LOCKED' and u.locked = true))
              and (:activityStatus is null
                   or (:activityStatus = 'NEVER_LOGGED_IN' and u.lastLoginAt is null)
                   or (:activityStatus = 'INACTIVE_90_DAYS' and u.lastLoginAt < :inactiveSince))
              and (:search is null
                   or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                   or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                   or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                      like concat('%', :search, '%'))
            """)
    List<Object[]> countReportStatuses(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("roleId") Long roleId,
            @Param("departmentId") Long departmentId,
            @Param("withoutDepartment") boolean withoutDepartment,
            @Param("status") String status,
            @Param("activityStatus") String activityStatus,
            @Param("inactiveSince") LocalDateTime inactiveSince,
            @Param("search") String search);

    @Query(value = """
            select year(u.created_at), month(u.created_at), count(distinct u.id)
            from users u
            where u.created_at >= :fromDate and u.created_at < :toDate
              and (:roleId is null or exists (
                  select 1 from user_roles ur where ur.user_id = u.id and ur.role_id = :roleId
              ))
              and (:departmentId is null or exists (
                  select 1 from user_departments ud
                  where ud.user_id = u.id and ud.department_id = :departmentId
              ))
              and (:withoutDepartment = false or not exists (
                  select 1 from user_departments ud where ud.user_id = u.id
              ))
              and (:status is null
                   or (:status = 'ACTIVE' and u.is_active = true and u.locked = false)
                   or (:status = 'INACTIVE' and u.is_active = false and u.locked = false)
                   or (:status = 'LOCKED' and u.locked = true))
              and (:activityStatus is null
                   or (:activityStatus = 'NEVER_LOGGED_IN' and u.last_login_at is null)
                   or (:activityStatus = 'INACTIVE_90_DAYS' and u.last_login_at < :inactiveSince))
              and (:search is null
                   or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                   or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                   or lower(concat(coalesce(u.first_name, ''), ' ', coalesce(u.last_name, '')))
                      like concat('%', :search, '%'))
            group by year(u.created_at), month(u.created_at)
            order by year(u.created_at), month(u.created_at)
            """, nativeQuery = true)
    List<Object[]> countRegistrationsByMonth(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("roleId") Long roleId,
            @Param("departmentId") Long departmentId,
            @Param("withoutDepartment") boolean withoutDepartment,
            @Param("status") String status,
            @Param("activityStatus") String activityStatus,
            @Param("inactiveSince") LocalDateTime inactiveSince,
            @Param("search") String search);

    @Query(value = """
            select distinct u from User u
            where (:fromDate is null or u.createdAt >= :fromDate)
              and (:toDate is null or u.createdAt < :toDate)
              and (:roleId is null or exists (
                  select r.id from User roleUser join roleUser.roles r
                  where roleUser.id = u.id and r.id = :roleId
              ))
              and (:departmentId is null or exists (
                  select d.id from User departmentUser join departmentUser.departments d
                  where departmentUser.id = u.id and d.id = :departmentId
              ))
              and (:withoutDepartment = false or u.departments is empty)
              and (:status is null
                   or (:status = 'ACTIVE' and u.isActive = true and u.locked = false)
                   or (:status = 'INACTIVE' and u.isActive = false and u.locked = false)
                   or (:status = 'LOCKED' and u.locked = true))
              and (:activityStatus is null
                   or (:activityStatus = 'NEVER_LOGGED_IN' and u.lastLoginAt is null)
                   or (:activityStatus = 'INACTIVE_90_DAYS' and u.lastLoginAt < :inactiveSince))
              and (:search is null
                   or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                   or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                   or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                      like concat('%', :search, '%'))
            """,
            countQuery = """
                    select count(distinct u.id) from User u
                    where (:fromDate is null or u.createdAt >= :fromDate)
                      and (:toDate is null or u.createdAt < :toDate)
                      and (:roleId is null or exists (
                          select r.id from User roleUser join roleUser.roles r
                          where roleUser.id = u.id and r.id = :roleId
                      ))
                      and (:departmentId is null or exists (
                          select d.id from User departmentUser join departmentUser.departments d
                          where departmentUser.id = u.id and d.id = :departmentId
                      ))
                      and (:withoutDepartment = false or u.departments is empty)
                      and (:status is null
                           or (:status = 'ACTIVE' and u.isActive = true and u.locked = false)
                           or (:status = 'INACTIVE' and u.isActive = false and u.locked = false)
                           or (:status = 'LOCKED' and u.locked = true))
                      and (:activityStatus is null
                           or (:activityStatus = 'NEVER_LOGGED_IN' and u.lastLoginAt is null)
                           or (:activityStatus = 'INACTIVE_90_DAYS' and u.lastLoginAt < :inactiveSince))
                      and (:search is null
                           or lower(coalesce(u.email, '')) like concat('%', :search, '%')
                           or lower(coalesce(u.username, '')) like concat('%', :search, '%')
                           or lower(concat(coalesce(u.firstName, ''), ' ', coalesce(u.lastName, '')))
                              like concat('%', :search, '%'))
                    """)
    Page<User> findReportUsers(
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("roleId") Long roleId,
            @Param("departmentId") Long departmentId,
            @Param("withoutDepartment") boolean withoutDepartment,
            @Param("status") String status,
            @Param("activityStatus") String activityStatus,
            @Param("inactiveSince") LocalDateTime inactiveSince,
            @Param("search") String search,
            Pageable pageable);

    @Query("select distinct u from User u left join fetch u.roles left join fetch u.departments where u.id in :ids")
    List<User> findReportUsersWithRolesAndDepartments(@Param("ids") List<Long> ids);

    @Query("select r.id, r.name from Role r where r.isActive = true order by r.name")
    List<Object[]> findActiveRoles();

    @Query("select d.id, d.name from Department d where d.isActive = true order by d.name")
    List<Object[]> findActiveDepartments();
}
