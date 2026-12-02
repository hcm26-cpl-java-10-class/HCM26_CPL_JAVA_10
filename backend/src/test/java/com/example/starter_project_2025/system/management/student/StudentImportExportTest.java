package com.example.starter_project_2025.system.management.student;

import com.example.starter_project_2025.base.dataio.exporter.metadata.ExportMetadataCache;
import com.example.starter_project_2025.base.dataio.exporter.metadata.ExportFieldMeta;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.management.studenttransfer.StudentTransferHistoryRepository;
import com.example.starter_project_2025.system.management.studenttransfer.StudentTransferRepository;
import com.example.starter_project_2025.system.notification.NotificationPreferenceRepository;
import com.example.starter_project_2025.system.notification.NotificationRepository;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeTokenRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StudentImportExportTest {

    @Mock StudentMapper studentMapper;
    @Mock StudentRepository studentRepository;
    @Mock RoleRepository roleRepository;
    @Mock UserRepository userRepository;
    @Mock TrainingClassRepository trainingClassRepository;
    @Mock ClassEnrollmentRepository classEnrollmentRepository;
    @Mock StudentTransferHistoryRepository studentTransferHistoryRepository;
    @Mock StudentTransferRepository studentTransferRepository;
    @Mock NotificationRepository notificationRepository;
    @Mock NotificationPreferenceRepository notificationPreferenceRepository;
    @Mock OneTimeTokenRepository oneTimeTokenRepository;
    @Mock RefreshTokenRepository refreshTokenRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JdbcTemplate jdbcTemplate;
    @InjectMocks StudentServiceImpl studentService;

    @Test
    void exportMetadataPutsTrainingClassAfterAddress() {
        List<String> headers = new ExportMetadataCache()
                .getMetadata(Student.class)
                .stream()
                .map(ExportFieldMeta::header)
                .toList();

        assertEquals(headers.indexOf("Address") + 1, headers.indexOf("Training Class"));
    }

    @Test
    void importSynchronizesTrainingClassCodesToActiveEnrollments() {
        TrainingClass first = activeClass(1L, "LOCAL_JAVA_01");
        TrainingClass second = activeClass(2L, "LOCAL_JAVA_02");
        when(trainingClassRepository.findByCodeIgnoreCase("LOCAL_JAVA_01"))
                .thenReturn(Optional.of(first));
        when(trainingClassRepository.findByCodeIgnoreCase("LOCAL_JAVA_02"))
                .thenReturn(Optional.of(second));
        when(trainingClassRepository.findByIdAndIsActiveTrue(1L))
                .thenReturn(Optional.of(first));
        when(trainingClassRepository.findByIdAndIsActiveTrue(2L))
                .thenReturn(Optional.of(second));
        when(classEnrollmentRepository.findByTraineeIdAndIsActiveTrue(17L))
                .thenReturn(List.of());
        when(classEnrollmentRepository.findByTrainingClass_IdAndTraineeId(1L, 17L))
                .thenReturn(Optional.empty());
        when(classEnrollmentRepository.findByTrainingClass_IdAndTraineeId(2L, 17L))
                .thenReturn(Optional.empty());
        when(classEnrollmentRepository.occupiedSeats(1L)).thenReturn(0L);
        when(classEnrollmentRepository.occupiedSeats(2L)).thenReturn(0L);

        Student student = new Student();
        student.setId(17L);
        student.setStudentCode("ST017");
        student.setEmail("student@example.com");
        student.setTrainingClass(" LOCAL_JAVA_01, LOCAL_JAVA_02 ");

        studentService.syncTrainingClassesFromImport(student);

        ArgumentCaptor<ClassEnrollment> enrollmentCaptor =
                ArgumentCaptor.forClass(ClassEnrollment.class);
        verify(classEnrollmentRepository, times(2)).save(enrollmentCaptor.capture());
        assertEquals(
                List.of("LOCAL_JAVA_01", "LOCAL_JAVA_02"),
                enrollmentCaptor.getAllValues().stream()
                        .map(enrollment -> enrollment.getTrainingClass().getCode())
                        .sorted()
                        .toList()
        );
        verify(classEnrollmentRepository).flush();
    }

    @Test
    void importRejectsTrainingClassWhenCapacityIsFull() {
        TrainingClass trainingClass = activeClass(1L, "LOCAL_JAVA_01");
        when(trainingClassRepository.findByCodeIgnoreCase("LOCAL_JAVA_01"))
                .thenReturn(Optional.of(trainingClass));
        when(trainingClassRepository.findByIdAndIsActiveTrue(1L))
                .thenReturn(Optional.of(trainingClass));
        when(classEnrollmentRepository.findByTraineeIdAndIsActiveTrue(17L))
                .thenReturn(List.of());
        when(classEnrollmentRepository.findByTrainingClass_IdAndTraineeId(1L, 17L))
                .thenReturn(Optional.empty());
        when(classEnrollmentRepository.occupiedSeats(1L)).thenReturn(30L);

        Student student = new Student();
        student.setId(17L);
        student.setTrainingClass("LOCAL_JAVA_01");

        assertThrows(
                IllegalArgumentException.class,
                () -> studentService.syncTrainingClassesFromImport(student)
        );
        verify(classEnrollmentRepository, never()).save(any());
    }

    @Test
    void deletingStudentRemovesOwnedTransferAndNotificationRowsFirst() {
        Student student = new Student();
        student.setId(17L);

        studentService.beforeDelete(student);

        InOrder deletionOrder = inOrder(
                jdbcTemplate,
                classEnrollmentRepository,
                studentTransferHistoryRepository,
                studentTransferRepository,
                notificationRepository,
                notificationPreferenceRepository,
                oneTimeTokenRepository,
                refreshTokenRepository
        );
        deletionOrder.verify(jdbcTemplate)
                .update("DELETE FROM user_locations WHERE user_id = ?", 17L);
        deletionOrder.verify(classEnrollmentRepository).deleteByTraineeId(17L);
        deletionOrder.verify(studentTransferHistoryRepository)
                .deleteByTransfer_Student_Id(17L);
        deletionOrder.verify(studentTransferRepository).deleteByStudent_Id(17L);
        deletionOrder.verify(notificationRepository).deleteByUser_Id(17L);
        deletionOrder.verify(notificationPreferenceRepository).deleteByUser_Id(17L);
        deletionOrder.verify(oneTimeTokenRepository).deleteAllByUserId(17L);
        deletionOrder.verify(refreshTokenRepository).deleteAllByUserId(17L);
    }

    private TrainingClass activeClass(Long id, String code) {
        TrainingClass trainingClass = new TrainingClass();
        trainingClass.setId(id);
        trainingClass.setCode(code);
        trainingClass.setStatus("active");
        trainingClass.setPlannedSize(30);
        trainingClass.setIsActive(true);
        return trainingClass;
    }
}
