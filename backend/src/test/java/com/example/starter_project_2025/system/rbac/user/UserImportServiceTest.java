package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserImportServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private PlatformTransactionManager transactionManager;
    private StudentUserCodeGenerator studentUserCodeGenerator;
    private UserImportService service;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        studentUserCodeGenerator = org.mockito.Mockito.mock(StudentUserCodeGenerator.class);
        UserImportProperties properties = new UserImportProperties();
        service = new UserImportService(
                new UserImportFileReader(properties),
                new UserImportCatalog(roleRepository, departmentRepository),
                userRepository,
                refreshTokenService,
                passwordEncoder,
                transactionManager,
                studentUserCodeGenerator
        );
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void rejectsWholeFileBeforeSavingWhenOneRowIsInvalid() throws Exception {
        Role student = Role.builder().name("STUDENT").build();
        when(roleRepository.findAll()).thenReturn(List.of(student));
        when(userRepository.findAllByEmailLowerIn(anyCollection())).thenReturn(List.of());
        MockMultipartFile file = upload("""
                Email,First Name,Date of Birth,Gender,Roles
                valid@example.com,Valid,2000-01-31,MALE,STUDENT
                invalid@example.com,,2000-01-31,MALE,STUDENT
                """);

        ImportResult result = service.importFile(file);

        assertEquals(2, result.getTotalCount());
        assertEquals(0, result.getSuccessCount());
        assertEquals(1, result.getFailureCount());
        assertTrue(result.isRolledBack());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void preservesLockedAndInactiveStateWhenUpdatingExistingUser() throws Exception {
        stubTransaction();
        User existing = new User();
        existing.setId(7L);
        existing.setEmail("existing@example.com");
        existing.setLocked(true);
        existing.setIsActive(false);
        when(userRepository.findAllByEmailLowerIn(anyCollection())).thenReturn(List.of(existing));
        when(userRepository.findAllByIdInWithRelations(anyCollection())).thenReturn(List.of(existing));
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        MockMultipartFile file = upload("""
                Email,Description
                existing@example.com,Updated profile
                """);
        ImportResult result = service.importFile(file);

        assertEquals(1, result.getSuccessCount());
        assertTrue(existing.getLocked());
        assertFalse(existing.getIsActive());
    }

    @Test
    void requestsTransactionRollbackWhenPersistenceFailsAfterAValidRow() throws Exception {
        stubTransaction();
        Role teacher = Role.builder().name("TEACHER").build();
        when(roleRepository.findAll()).thenReturn(List.of(teacher));
        when(userRepository.findAllByEmailLowerIn(anyCollection())).thenReturn(List.of());
        when(userRepository.findEmployeeCodeOwners(anyCollection())).thenReturn(List.of());
        when(passwordEncoder.encode("StrongPass123")).thenReturn("encoded");
        when(userRepository.save(any(User.class))).thenAnswer(new org.mockito.stubbing.Answer<User>() {
            private final AtomicInteger saves = new AtomicInteger();

            @Override
            public User answer(org.mockito.invocation.InvocationOnMock invocation) {
                if (saves.incrementAndGet() == 2) {
                    throw new IllegalStateException("database write failed");
                }
                return invocation.getArgument(0);
            }
        });
        MockMultipartFile file = upload("""
                Email,First Name,Date of Birth,Gender,Roles,Employee Code,Password
                one@example.com,Teacher,2000-01-31,MALE,TEACHER,E001,StrongPass123
                two@example.com,Teacher,2000-01-31,MALE,TEACHER,E002,StrongPass123
                """);
        ImportResult result = service.importFile(file);

        assertEquals(0, result.getSuccessCount());
        assertTrue(result.isRolledBack());
        verify(transactionManager).rollback(any());
    }

    private void stubTransaction() {
        when(transactionManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());
    }

    private static MockMultipartFile upload(String contents) {
        return new MockMultipartFile("file", "users.csv", "text/csv",
                contents.getBytes(StandardCharsets.UTF_8));
    }
}
