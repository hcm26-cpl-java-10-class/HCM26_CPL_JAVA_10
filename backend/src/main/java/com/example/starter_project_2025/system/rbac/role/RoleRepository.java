package com.example.starter_project_2025.system.rbac.role;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RoleRepository extends BaseCrudRepository<Role, Long> {

    Optional<Role> findByName(String name);

    Optional<Role> findByNameIgnoreCase(String name);

    Long countByIsActive(Boolean isActive);

    Long countByIdIn(Iterable<Long> ids);

    @Query("""
            select role.id as roleId, count(distinct u.id) as userCount
            from User u join u.roles role
            where role.id in :roleIds
            group by role.id
            """)
    List<RoleUserCount> countUsersByRoleIds(@Param("roleIds") Collection<Long> roleIds);

    interface RoleUserCount {
        Long getRoleId();
        Long getUserCount();
    }
}
