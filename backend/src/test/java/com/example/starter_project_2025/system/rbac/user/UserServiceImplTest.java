package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeTokenRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentRepository;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceImplTest {

    @Mock UserMapper userMapper;
    @Mock UserRepository userRepository;
    @Mock RoleRepository roleRepository;
    @Mock DepartmentRepository departmentRepository;
    @Mock RefreshTokenRepository refreshTokenRepository;
    @Mock OneTimeTokenRepository oneTimeTokenRepository;
    @Mock CourseEnrollmentRepository courseEnrollmentRepository;
    @Mock PasswordEncoder passwordEncoder;
    @InjectMocks UserServiceImpl service;

    @Test
    void updateReplacesDepartmentsFromSelectedIds() {
        Department oldDepartment = department(1L);
        Department newDepartment = department(2L);
        User user = userWithDepartments(oldDepartment);
        UserDTO request = UserDTO.builder().departmentIds(Set.of(2L)).build();
        when(departmentRepository.countByIdIn(Set.of(2L))).thenReturn(1L);
        when(departmentRepository.findAllById(Set.of(2L))).thenReturn(List.of(newDepartment));

        ValidationContext context = new ValidationContext();
        service.beforeUpdate(user, request, context);

        assertFalse(context.hasErrors());
        assertEquals(Set.of(newDepartment), user.getDepartments());
    }

    @Test
    void updateWithNoDepartmentIdsKeepsCurrentDepartments() {
        Department department = department(1L);
        User user = userWithDepartments(department);

        service.beforeUpdate(user, UserDTO.builder().build(), new ValidationContext());

        assertEquals(Set.of(department), user.getDepartments());
        verifyNoInteractions(departmentRepository);
    }

    @Test
    void updateWithEmptyDepartmentIdsClearsDepartments() {
        Department department = department(1L);
        User user = userWithDepartments(department);

        service.beforeUpdate(user, UserDTO.builder().departmentIds(Set.of()).build(), new ValidationContext());

        assertEquals(Set.of(), user.getDepartments());
    }

    @Test
    void updateRejectsUnknownDepartmentsWithoutChangingMembership() {
        Department currentDepartment = department(1L);
        User user = userWithDepartments(currentDepartment);
        when(departmentRepository.countByIdIn(Set.of(99L))).thenReturn(0L);
        ValidationContext context = new ValidationContext();

        service.beforeUpdate(user, UserDTO.builder().departmentIds(Set.of(99L)).build(), context);

        assertEquals(Set.of(currentDepartment), user.getDepartments());
        assertEquals(List.of("One or more departments are invalid"), context.getErrors().get("departmentIds"));
        verify(departmentRepository, never()).findAllById(any());
    }

    private User userWithDepartments(Department... departments) {
        User user = new User();
        user.setDepartments(new HashSet<>(List.of(departments)));
        return user;
    }

    private Department department(Long id) {
        Department department = new Department();
        department.setId(id);
        department.setCode("D" + id);
        department.setName("Department " + id);
        return department;
    }
}
