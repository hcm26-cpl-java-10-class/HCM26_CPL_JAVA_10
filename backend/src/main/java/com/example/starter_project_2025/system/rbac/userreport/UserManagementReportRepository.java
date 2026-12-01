package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.system.rbac.user.User;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface UserManagementReportRepository extends Repository<User, Long> {

    @Query("""
            select r.name, count(distinct u.id)
            from User u join u.roles r
            group by r.id, r.name
            order by r.name
            """)
    List<Object[]> countUsersByRole();

    @Query("""
            select d.name, count(distinct u.id)
            from User u join u.departments d
            group by d.id, d.name
            order by d.name
            """)
    List<Object[]> countUsersByDepartment();

    @Query(value = """
            select year(created_at), month(created_at), count(*)
            from users
            where created_at >= :from
            group by year(created_at), month(created_at)
            order by year(created_at), month(created_at)
            """, nativeQuery = true)
    List<Object[]> countRegistrationsByMonth(@Param("from") LocalDateTime from);
}
