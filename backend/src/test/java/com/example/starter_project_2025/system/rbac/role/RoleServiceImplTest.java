package com.example.starter_project_2025.system.rbac.role;

import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.system.rbac.permission.PermissionRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.base.dataio.importer.parser.ParserFactory;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;

@DataJpaTest
@ActiveProfiles("test")
@ExtendWith(MockitoExtension.class)
class RoleServiceImplTest {

    @Autowired private TestEntityManager testEntityManager;
    @Autowired private RoleRepository roleRepository;
    @Mock private EntityManager entityManager;

    @Test
    void beforeUpdateAllowsDeactivatingSystemRole() {
        RoleServiceImpl service = createService();
        Role role = systemRole();
        RoleDTO request = new RoleDTO();
        request.setIsActive(false);

        assertDoesNotThrow(
                () -> service.beforeUpdate(role, request, new ValidationContext()));
    }

    @Test
    void beforeUpdateAllowsRenamingSystemRole() {
        RoleServiceImpl service = createService();
        Role role = systemRole();
        RoleDTO request = new RoleDTO();
        request.setName("RENAMED_SYSTEM_ROLE");

        assertDoesNotThrow(
                () -> service.beforeUpdate(role, request, new ValidationContext()));
    }

    @Test
    void beforeUpdateAllowsDescriptionAndPermissionChangesForSystemRole() {
        RoleServiceImpl service = createService();
        Role role = systemRole();
        RoleDTO request = new RoleDTO();
        request.setDescription("Updated description");
        request.setPermissionIds(Set.of());

        assertDoesNotThrow(
                () -> service.beforeUpdate(role, request, new ValidationContext()));
    }

    @Test
    void countsUsersForRoleIdsInOneQuery() {
        Role role = new Role();
        role.setName(UUID.randomUUID().toString());
        testEntityManager.persist(role);

        User first = user();
        first.setRoles(Set.of(role));
        testEntityManager.persist(first);

        User second = user();
        second.setRoles(Set.of(role));
        testEntityManager.persistAndFlush(second);

        List<RoleRepository.RoleUserCount> counts =
                roleRepository.countUsersByRoleIds(List.of(role.getId()));

        assertEquals(1, counts.size());
        assertEquals(role.getId(), counts.get(0).getRoleId());
        assertEquals(2L, counts.get(0).getUserCount());
    }

    private RoleServiceImpl createService() {
        return new RoleServiceImpl(
                mock(RoleMapper.class),
                mock(RoleRepository.class),
                mock(PermissionRepository.class),
                mock(UserRepository.class),
                mock(ParserFactory.class),
                entityManager);
    }

    private static Role systemRole() {
        Role role = new Role();
        role.setName("SYSTEM_ROLE");
        role.setIsSystem(true);
        role.setIsActive(true);
        return role;
    }

    private static User user() {
        User user = new User();
        user.setEmail(UUID.randomUUID() + "@role-count.test");
        user.setPasswordHash("unused");
        user.setFirstName("Role count test");
        return user;
    }
}
