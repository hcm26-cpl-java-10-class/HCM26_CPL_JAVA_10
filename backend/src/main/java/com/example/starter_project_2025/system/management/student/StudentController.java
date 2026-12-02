package com.example.starter_project_2025.system.management.student;

import com.example.starter_project_2025.base.crud.controller.BaseCrudDataIoController;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.base.dataio.common.FileFormat;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import jakarta.servlet.http.HttpServletResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/students")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Students", description = "APIs for managing student records")
public class StudentController extends BaseCrudDataIoController<Student, Long, StudentDTO, StudentFilter> {
    StudentService studentService;
    StudentRepository studentRepository;
    ClassEnrollmentRepository classEnrollmentRepository;

    @Override
    protected BaseCrudService<Long, StudentDTO, StudentFilter> getService() { return studentService; }

    @Override
    protected BaseCrudRepository<Student, Long> getRepository() { return studentRepository; }

    @Override
    protected Class<Student> getEntityClass() { return Student.class; }

    @Override
    @GetMapping("/export")
    public void exportFile(
            @RequestParam(defaultValue = "EXCEL") FileFormat format,
            HttpServletResponse response
    ) throws IOException {
        List<Student> students = studentRepository.findAll();
        for (Student student : students) {
            student.setTrainingClass(classEnrollmentRepository
                    .findByTraineeIdAndIsActiveTrue(student.getId())
                    .stream()
                    .filter(enrollment -> enrollment.getStatus() == ClassEnrollment.Status.ACTIVE)
                    .map(ClassEnrollment::getTrainingClass)
                    .map(trainingClass -> trainingClass.getCode())
                    .filter(code -> code != null && !code.isBlank())
                    .distinct()
                    .sorted()
                    .collect(Collectors.joining(", ")));
        }
        exportService.export(format, students, Student.class, response);
    }

    @Override
    @PostMapping(value = "/import", consumes = "multipart/form-data")
    public ImportResult importFile(@RequestParam("file") MultipartFile file) {
        return importService.importFile(
                file,
                Student.class,
                studentRepository,
                student -> studentService.syncTrainingClassesFromImport(student)
        );
    }
}
