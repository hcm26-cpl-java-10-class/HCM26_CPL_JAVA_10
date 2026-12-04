
package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.controller.BaseCrudDataIoController;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.base.crud.dto.OnUpdate;
import com.example.starter_project_2025.base.dataio.common.FileFormat;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.BusinessValidationException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.exception.error.ErrorResponse;
import com.example.starter_project_2025.exception.error.ValidationErrorResponse;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentDTO;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.rbac.location.LocationTreeDTO;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/departments")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Department", description = "APIs for managing departments")
public class DepartmentController
        extends BaseCrudDataIoController<
        Department, Long, DepartmentDTO, DepartmentFilter> {

    DepartmentService departmentService;
    DepartmentRepository departmentRepository;
    UserRepository userRepository;
    CourseEnrollmentRepository enrollmentRepository;

    @Override
    protected BaseCrudService<Long, DepartmentDTO, DepartmentFilter>
    getService() {
        return departmentService;
    }

    @Override
    protected BaseCrudRepository<Department, Long> getRepository() {
        return departmentRepository;
    }

    @Override
    protected Class<Department> getEntityClass() {
        return Department.class;
    }

    @GetMapping("/{id}/stats")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<DepartmentStatsDTO> getStats(@PathVariable Long id) {
        departmentService.requireAccessibleDepartment(id);
        return ResponseEntity.ok(new DepartmentStatsDTO(
                departmentRepository.countActiveStudentsByDepartmentId(id),
                enrollmentRepository.countDistinctCoursesByDepartmentId(id),
                departmentRepository.countUsersByDepartmentId(id)
        ));
    }

    @GetMapping("/{id}/members")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<Page<DepartmentMemberDTO>> getMembers(
            @PathVariable Long id,
            @PageableDefault(size = 20, sort = "firstName") Pageable pageable,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(departmentService.getActiveStudentMembers(
                id, normalizeSearch(search), pageable));
    }

    @GetMapping("/{id}/users")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<Page<DepartmentUserDTO>> getDepartmentUsers(
            @PathVariable Long id,
            @PageableDefault(size = 20, sort = "firstName") Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String role) {
        return ResponseEntity.ok(departmentService.getDepartmentUsers(
                id, role, normalizeSearch(search), pageable));
    }

    @GetMapping("/{id}/users/roles")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<List<String>> getDepartmentUserRoles(@PathVariable Long id) {
        return ResponseEntity.ok(departmentService.getDepartmentUserRoles(id));
    }

    @GetMapping("/location-tree")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<List<LocationTreeDTO>> getLocationTree() {
        return ResponseEntity.ok(departmentService.getLocationTree());
    }

    @GetMapping("/tenant-options")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<List<DepartmentTenantOption>> getTenantOptions() {
        return ResponseEntity.ok(departmentService.getTenantOptions());
    }

    @GetMapping("/{id}/members/{userId}/courses")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<List<CourseEnrollmentDTO>> getMemberCourses(
            @PathVariable Long id,
            @PathVariable Long userId) {
        Department department = departmentService.requireAccessibleDepartment(id);
        User student = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        if (!Boolean.TRUE.equals(student.getIsActive())
                || student.getRoles().stream().noneMatch(role -> "STUDENT".equalsIgnoreCase(role.getName()))
                || student.getDepartments().stream()
                .noneMatch(memberDepartment -> department.getId().equals(memberDepartment.getId()))
                || department.getTenant() == null
                || !department.getTenant().getId().equals(student.getTenantId())) {
            throw new BadRequestException("Student is not an active member of this department");
        }

        List<CourseEnrollmentDTO> courses = enrollmentRepository
                .findAllByUser_IdOrderByCreatedAtDesc(student.getId())
                .stream()
                .map(this::toEnrollmentDTO)
                .toList();
        return ResponseEntity.ok(courses);
    }

    @GetMapping("/{id}/available-students")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<Page<DepartmentMemberDTO>> getAvailableStudents(
            @PathVariable Long id,
            @PageableDefault(size = 20, sort = "firstName") Pageable pageable,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(departmentService.getAssignableStudents(
                id, normalizeSearch(search), pageable));
    }

    @GetMapping("/{id}/available-users")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<Page<DepartmentUserDTO>> getAvailableUsers(
            @PathVariable Long id,
            @PageableDefault(size = 20, sort = "firstName") Pageable pageable,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(departmentService.getAssignableUsers(
                id, normalizeSearch(search), pageable));
    }

    @PutMapping("/{id}/members/{userId}")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_UPDATE')")
    public ResponseEntity<Void> assignMember(
            @PathVariable Long id,
            @PathVariable Long userId) {
        departmentService.assignUser(id, userId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/members/{userId}")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_UPDATE')")
    public ResponseEntity<Void> removeMember(
            @PathVariable Long id,
            @PathVariable Long userId) {
        departmentService.removeUser(id, userId);
        return ResponseEntity.noContent().build();
    }

    private String normalizeSearch(String search) {
        return search == null || search.isBlank() ? null : search.trim();
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, BusinessValidationException.class})
    public ResponseEntity<ValidationErrorResponse> handleDepartmentValidation(Exception exception) {
        Map<String, List<String>> errors = new LinkedHashMap<>();
        if (exception instanceof MethodArgumentNotValidException validationException) {
            for (FieldError fieldError : validationException.getBindingResult().getFieldErrors()) {
                errors.computeIfAbsent(fieldError.getField(), ignored -> new ArrayList<>())
                        .add(fieldError.getDefaultMessage());
            }
        } else if (exception instanceof BusinessValidationException businessException) {
            errors.putAll(businessException.getErrors());
        }
        return ResponseEntity.unprocessableEntity()
                .body(new ValidationErrorResponse("Department validation failed", errors));
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<ErrorResponse> handleDepartmentBusinessRule(BadRequestException exception) {
        return ResponseEntity.unprocessableEntity().body(new ErrorResponse(
                422,
                exception.getMessage(),
                LocalDateTime.now()
        ));
    }

    private CourseEnrollmentDTO toEnrollmentDTO(CourseEnrollment enrollment) {
        return CourseEnrollmentDTO.builder()
                .id(enrollment.getId())
                .courseId(enrollment.getCourse().getId())
                .courseName(enrollment.getCourse().getName())
                .thumbnailUrl(enrollment.getCourse().getThumbnailUrl())
                .instructor(enrollment.getCourse().getInstructor())
                .enrolledAt(enrollment.getCreatedAt())
                .build();
    }

    @Override
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<Page<DepartmentDTO>> getAll(
            @PageableDefault Pageable pageable,
            @RequestParam(required = false) String search,
            @ModelAttribute DepartmentFilter filter) {
        return super.getAll(pageable, search, filter);
    }

    @Override
    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public ResponseEntity<DepartmentDTO> getById(
            @PathVariable Long id) {
        return super.getById(id);
    }

    @Override
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_CREATE')")
    public ResponseEntity<DepartmentDTO> create(
            @Validated(OnCreate.class)
            @RequestBody DepartmentDTO request) {
        return super.create(request);
    }

    @Override
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_UPDATE')")
    public ResponseEntity<DepartmentDTO> update(
            @PathVariable Long id,
            @Validated(OnUpdate.class)
            @RequestBody DepartmentDTO request) {
        return super.update(id, request);
    }

    @Override
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_DELETE')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        return super.delete(id);
    }

    @Override
    @GetMapping("/export")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_READ')")
    public void exportFile(
            @RequestParam(defaultValue = "EXCEL") FileFormat format,
            HttpServletResponse response) throws IOException {
        exportService.export(
                format,
                departmentService.findAllForCurrentScope(),
                getEntityClass(),
                response
        );
    }

    @Override
    @PostMapping(value = "/import", consumes = "multipart/form-data")
    @PreAuthorize("hasRole('ADMIN') and hasAuthority('DEPARTMENT_CREATE')")
    public ImportResult importFile(
            @RequestParam("file") MultipartFile file) {
        return departmentService.importDepartments(file);
    }
}
