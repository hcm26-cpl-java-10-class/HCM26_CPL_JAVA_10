package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.CrudAction;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.base.dataio.importer.mapper.GenericImportMapper;
import com.example.starter_project_2025.base.dataio.importer.parser.FileParser;
import com.example.starter_project_2025.base.dataio.importer.parser.ParserFactory;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.base.dataio.importer.result.RowError;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.audit.AuditSupport;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.management.student.Student;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.location.Location;
import com.example.starter_project_2025.system.rbac.location.LocationService;
import com.example.starter_project_2025.system.rbac.location.LocationRepository;
import com.example.starter_project_2025.system.rbac.location.LocationStatus;
import com.example.starter_project_2025.system.rbac.location.LocationTreeDTO;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DepartmentServiceImpl
        extends BaseCrudServiceImpl<
        Department, Long, DepartmentDTO, DepartmentFilter>
        implements DepartmentService {

    DepartmentRepository departmentRepository;
    DepartmentMapper departmentMapper;
    UserRepository userRepository;
    TenantRepository tenantRepository;
    LocationService locationService;
    LocationRepository locationRepository;
    ParserFactory parserFactory;
    GenericImportMapper importMapper;
    AuditLogService auditLogService;
    ObjectMapper objectMapper;
    DepartmentOutboxService departmentOutboxService;

    @Override
    protected BaseCrudRepository<Department, Long> getRepository() {
        return departmentRepository;
    }

    @Override
    protected BaseCrudMapper<Department, DepartmentDTO> getMapper() {
        return departmentMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{"name", "code"};
    }

    @Override
    protected Specification<Department> buildSearchSpec(String keyword) {
        String normalizedKeyword = normalize(keyword);
        if (normalizedKeyword == null) {
            return null;
        }

        String escapedKeyword = normalizedKeyword
                .replaceAll("\\s+", " ")
                .toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        String pattern = "%" + escapedKeyword + "%";

        return (root, query, criteriaBuilder) -> criteriaBuilder.or(
                criteriaBuilder.like(criteriaBuilder.lower(root.get("name")), pattern, '\\'),
                criteriaBuilder.like(criteriaBuilder.lower(root.get("code")), pattern, '\\')
        );
    }

    @Override
    public Page<DepartmentDTO> getAll(
            Pageable pageable,
            String search,
            DepartmentFilter filter
    ) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        TenantScope scope = currentScope();

        Specification<Department> specification = Specification.where(null);
        Specification<Department> filterSpec = buildFilterSpec(filter);
        Specification<Department> searchSpec = buildSearchSpec(search);

        if (filterSpec != null) {
            specification = specification.and(filterSpec);
        }
        if (searchSpec != null) {
            specification = specification.and(searchSpec);
        }
        if (filter != null && Boolean.TRUE.equals(filter.getUnassignedLocation())) {
            specification = specification.and((root, query, cb) ->
                    cb.isNull(root.get("location")));
        } else if (filter != null && filter.getLocationId() != null) {
            Set<Long> locationIds = getLocationSubtreeIds(filter.getLocationId());
            specification = specification.and((root, query, cb) ->
                    root.get("location").get("id").in(locationIds));
        }
        if (!scope.global()) {
            specification = specification.and((root, query, cb) ->
                    cb.equal(root.get("tenant").get("id"), scope.tenantId()));
        }
        if (filter != null && filter.getNameInitial() != null
                && !filter.getNameInitial().isBlank()) {
            String initial = filter.getNameInitial().trim().substring(0, 1)
                    .toUpperCase(Locale.ROOT);
            specification = specification.and((root, query, cb) ->
                    cb.like(cb.upper(root.get("name")), initial + "%"));
        }

        return departmentRepository.findAll(specification, pageable)
                .map(departmentMapper::toResponse);
    }

    @Override
    public DepartmentDTO getById(Long departmentId) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        return departmentMapper.toResponse(requireAccessibleDepartment(departmentId));
    }

    @Override
    protected void afterCreate(Department department, DepartmentDTO request) {
        departmentOutboxService.record(department, "DEPARTMENT_CREATED", versionOrZero(department));
    }

    @Override
    protected void afterUpdate(Department department, DepartmentDTO request) {
        departmentOutboxService.record(department, "DEPARTMENT_UPDATED", versionOrZero(department) + 1);
    }

    @Override
    protected void afterDelete(Department department) {
        departmentOutboxService.record(department, "DEPARTMENT_DELETED", versionOrZero(department));
    }

    @Override
    protected void beforeCreate(
            Department department,
            DepartmentDTO request,
            ValidationContext ctx
    ) {
        requireSuperAdmin();
        department.setName(request.getName() == null ? null : request.getName().trim());
        department.setCode(request.getCode() == null ? null : request.getCode().trim());
        validateUniqueFields(request.getCode(), request.getName(), null);
        department.setTenant(resolveTenantForWrite(request.getTenantId(), ctx));
        department.setLocation(resolveLocation(request.getLocationId(), ctx));
    }

    @Override
    protected void beforeUpdate(
            Department department,
            DepartmentDTO request,
            ValidationContext ctx
    ) {
        requireSuperAdmin();
        requireCurrentScopeAccess(department);
        if (request.getVersion() == null || !request.getVersion().equals(department.getVersion())) {
            throw new ConflictException(
                    "Department was changed by another user. Reload it and review the latest values before saving."
            );
        }
        if (request.getName() != null) {
            request.setName(request.getName().trim());
        }
        if (request.getCode() != null) {
            request.setCode(request.getCode().trim());
        }
        validateUniqueFields(
                request.getCode(),
                request.getName(),
                department.getId()
        );

        TenantScope scope = currentScope();
        if (scope.global()) {
            if (request.getTenantId() != null) {
                department.setTenant(requireActiveTenant(request.getTenantId()));
            }
        } else if (request.getTenantId() != null
                && !scope.tenantId().equals(request.getTenantId())) {
            throw new AccessDeniedException("Department tenant cannot be changed outside its scope");
        }

        if (Boolean.TRUE.equals(request.getClearLocation())) {
            department.setLocation(null);
        } else if (request.getLocationId() != null) {
            department.setLocation(resolveLocation(request.getLocationId(), ctx));
        }
    }

    @Override
    protected void beforeDelete(Department department) {
        requireSuperAdmin();
        requireCurrentScopeAccess(department);
        if (departmentRepository.countAllUsersLinkedToDepartment(department.getId()) > 0
                || departmentRepository.countCourseEnrollmentsByDepartmentId(department.getId()) > 0) {
            throw new ConflictException(
                    "Department has linked users or course enrollments. Deactivate it or move the linked records before deleting."
            );
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Department requireAccessibleDepartment(Long departmentId) {
        TenantScope scope = currentScope();
        return requireAccessibleDepartment(departmentId, scope);
    }

    @Override
    @Transactional(readOnly = true)
    public Department requireAccessibleDepartment(Long departmentId, Long tenantId) {
        TenantScope scope = currentScope();
        if (tenantId != null && !scope.global()
                && !tenantId.equals(scope.tenantId())) {
            throw new AccessDeniedException("Department is outside the current tenant scope");
        }
        return requireAccessibleDepartment(departmentId, scope);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Department> findDepartmentsForTenant(
            Collection<Long> ids,
            Long tenantId
    ) {
        if (ids == null || ids.isEmpty() || tenantId == null) {
            return List.of();
        }
        TenantScope scope = currentScope();
        if (!scope.global() && !tenantId.equals(scope.tenantId())) {
            throw new AccessDeniedException("Department is outside the current tenant scope");
        }
        requireActiveTenant(tenantId);
        return departmentRepository.findAllByTenant_IdAndIdIn(
                tenantId,
                new LinkedHashSet<>(ids)
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<Department> findAllForCurrentScope() {
        requireSuperAdmin();
        TenantScope scope = currentScope();
        if (scope.global()) {
            return departmentRepository.findAll();
        }
        return departmentRepository.findAllByTenant_Id(scope.tenantId());
    }

    @Override
    @Transactional(readOnly = true)
    public List<DepartmentTenantOption> getTenantOptions() {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        TenantScope scope = currentScope();
        if (!scope.global()) {
            Tenant tenant = requireActiveTenant(scope.tenantId());
            return List.of(new DepartmentTenantOption(
                    tenant.getId(),
                    tenant.getCode(),
                    tenant.getName()
            ));
        }

        return tenantRepository.findAll().stream()
                .filter(this::isActiveTenant)
                .sorted(Comparator.comparing(Tenant::getName, String.CASE_INSENSITIVE_ORDER))
                .map(tenant -> new DepartmentTenantOption(
                        tenant.getId(),
                        tenant.getCode(),
                        tenant.getName()
                ))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LocationTreeDTO> getLocationTree() {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        currentScope();
        return locationService.getTree();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DepartmentUserDTO> getDepartmentUsers(
            Long departmentId,
            String roleName,
            String search,
            Pageable pageable
    ) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        requireAccessibleDepartment(departmentId);
        return departmentRepository.findDepartmentUsers(
                        departmentId,
                        normalize(roleName),
                        normalize(search),
                        pageable
                )
                .map(this::toDepartmentUser);
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> getDepartmentUserRoles(Long departmentId) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        requireAccessibleDepartment(departmentId);
        return departmentRepository.findDepartmentUserRoles(departmentId);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DepartmentMemberDTO> getActiveStudentMembers(
            Long departmentId,
            String search,
            Pageable pageable
    ) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        Department department = requireAccessibleDepartment(departmentId);
        return departmentRepository.findActiveStudentMembers(
                        departmentId,
                        normalize(search),
                        pageable
                )
                .map(user -> new DepartmentMemberDTO(
                        user.getId(),
                        user.getEmail(),
                        user.getFirstName(),
                        user.getLastName(),
                        department.getId(),
                        department.getName()
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DepartmentMemberDTO> getAssignableStudents(
            Long departmentId,
            String search,
            Pageable pageable
    ) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        Department department = requireAccessibleDepartment(departmentId);
        if (department.getTenant() == null) {
            throw new BadRequestException(
                    "Assign a tenant to this department before adding members."
            );
        }

        return departmentRepository.findAssignableStudents(
                        departmentId,
                        department.getTenant().getId(),
                        normalize(search),
                        pageable
                )
                .map(user -> new DepartmentMemberDTO(
                        user.getId(),
                        user.getEmail(),
                        user.getFirstName(),
                        user.getLastName(),
                        null,
                        null
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DepartmentUserDTO> getAssignableUsers(
            Long departmentId,
            String search,
            Pageable pageable
    ) {
        requireSuperAdmin();
        checkPermission(CrudAction.READ);
        Department department = requireAccessibleDepartment(departmentId);
        if (department.getTenant() == null) {
            throw new BadRequestException(
                    "Assign a tenant to this department before adding users."
            );
        }

        return departmentRepository.findAssignableUsers(
                        departmentId,
                        department.getTenant().getId(),
                        normalize(search),
                        pageable
                )
                .map(this::toDepartmentUser);
    }

    @Override
    public void assignUser(Long departmentId, Long userId) {
        requireSuperAdmin();
        checkPermission(CrudAction.UPDATE);
        Department department = requireAccessibleDepartment(departmentId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        validateMembershipUser(department, user);

        if (user.getDepartments().add(department)) {
            userRepository.save(user);
            auditMembershipChange(department, user, false);
        }
    }

    @Override
    public void removeUser(Long departmentId, Long userId) {
        requireSuperAdmin();
        checkPermission(CrudAction.UPDATE);
        Department department = requireAccessibleDepartment(departmentId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!sameTenant(department, user)
                || !user.getDepartments().remove(department)) {
            throw new BadRequestException("User is not a member of this department");
        }

        userRepository.save(user);
        auditMembershipChange(department, user, true);
    }

    @Override
    public ImportResult importDepartments(MultipartFile file) {
        requireSuperAdmin();
        checkPermission(CrudAction.CREATE);
        TenantScope scope = currentScope();
        List<Map<String, String>> rows;
        try {
            String filename = file.getOriginalFilename();
            if (filename == null || filename.isBlank()) {
                throw new IllegalArgumentException("The import file must have a filename.");
            }
            rows = parserFactory.getParser(filename).parse(file.getInputStream());
        } catch (Exception exception) {
            auditLogService.log(
                    "IMPORT",
                    "DEPARTMENT",
                    null,
                    null,
                    AuditSupport.json("fileName", file.getOriginalFilename()),
                    MDC.get("correlationId"),
                    "FAILURE"
            );
            throw new IllegalArgumentException("Could not read the department import file.", exception);
        }

        ImportResult result = new ImportResult();
        List<Department> departments = new ArrayList<>();
        Set<String> importedCodes = new HashSet<>();
        Set<String> importedNames = new HashSet<>();
        int fallbackRowNumber = 2;

        for (Map<String, String> row : rows) {
            int rowNumber = FileParser.rowNumberOf(row, fallbackRowNumber++);
            if (row.entrySet().stream()
                    .filter(entry -> !"__rowNumber".equals(entry.getKey()))
                    .map(Map.Entry::getValue)
                    .allMatch(value -> value == null || value.isBlank())) {
                continue;
            }
            result.setTotalCount(result.getTotalCount() + 1);
            try {
                Department department = importMapper.map(row, Department.class);
                department.setName(trimRequired(department.getName(), "Name"));
                department.setCode(trimRequired(department.getCode(), "Code"));
                department.setDescription(normalize(department.getDescription()));

                validateImportTenant(department, scope);
                validateImportLocation(department);

                String normalizedCode = department.getCode().toLowerCase(Locale.ROOT);
                String normalizedName = department.getName().toLowerCase(Locale.ROOT);
                if (!importedCodes.add(normalizedCode)
                        || departmentRepository.existsByCodeIgnoreCase(department.getCode())) {
                    throw new IllegalArgumentException("Department code already exists.");
                }
                if (!importedNames.add(normalizedName)
                        || departmentRepository.existsByNameIgnoreCase(department.getName())) {
                    throw new IllegalArgumentException("Department name already exists.");
                }
                departments.add(department);
            } catch (AccessDeniedException exception) {
                throw exception;
            } catch (Exception exception) {
                result.getErrors().add(new RowError(rowNumber, rootMessage(exception)));
            }
        }

        if (!result.getErrors().isEmpty()) {
            result.setFailureCount(result.getTotalCount());
            auditDepartmentImport(file.getOriginalFilename(), result, "FAILURE");
            return result;
        }

        List<Department> savedDepartments = departmentRepository.saveAll(departments);
        departmentRepository.flush();
        result.setSuccessCount(departments.size());
        savedDepartments.forEach(department -> departmentOutboxService.record(
                department,
                "DEPARTMENT_CREATED",
                versionOrZero(department)
        ));
        auditDepartmentImport(
                file.getOriginalFilename(),
                result,
                departments.isEmpty() ? "FAILURE" : "SUCCESS"
        );
        return result;
    }

    private void auditDepartmentImport(String fileName, ImportResult result, String outcome) {
        auditLogService.log(
                "IMPORT",
                "DEPARTMENT",
                null,
                null,
                AuditSupport.json(
                        "fileName", fileName,
                        "totalCount", result.getTotalCount(),
                        "successCount", result.getSuccessCount(),
                        "failureCount", result.getFailureCount()
                ),
                MDC.get("correlationId"),
                outcome
        );
    }

    private long versionOrZero(Department department) {
        return department.getVersion() == null ? 0 : department.getVersion();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void backfillLegacyTenantOwnership() {
        for (Department department : departmentRepository.findAllByTenantIsNull()) {
            List<User> members = userRepository.findAllByDepartments_Id(department.getId());
            if (members.isEmpty()
                    || members.stream().anyMatch(user -> user.getTenantId() == null)) {
                continue;
            }

            Set<Long> tenantIds = members.stream()
                    .map(User::getTenantId)
                    .collect(Collectors.toSet());
            if (tenantIds.size() != 1) {
                continue;
            }

            Tenant tenant = tenantRepository.findById(tenantIds.iterator().next()).orElse(null);
            if (tenant != null && isActiveTenant(tenant)) {
                department.setTenant(tenant);
            }
        }
    }

    private DepartmentUserDTO toDepartmentUser(User user) {
        List<String> roles = user.getRoles().stream()
                .map(role -> role.getName())
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .toList();
        String studentCode = studentCodeOf(user);
        return new DepartmentUserDTO(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                roles,
                Boolean.TRUE.equals(user.getIsActive()) ? "Active" : "Inactive",
                studentCode
        );
    }

    private void validateMembershipUser(Department department, User user) {
        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new BadRequestException("Only active users can be assigned to a department.");
        }
        if (!sameTenant(department, user)) {
            throw new BadRequestException("User must belong to the same tenant as the department.");
        }
    }

    private boolean sameTenant(Department department, User user) {
        return department.getTenant() != null
                && department.getTenant().getId().equals(user.getTenantId());
    }

    private void auditMembershipChange(
            Department department,
            User user,
            boolean wasMember
    ) {
        auditLogService.logEvent(
                "UPDATE",
                "DEPARTMENT",
                String.valueOf(department.getId()),
                membershipSnapshot(user, wasMember),
                membershipSnapshot(user, !wasMember)
        );
    }

    private String membershipSnapshot(User user, boolean isMember) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("membership", isMember ? "Member" : "Not a member");
        if (isMember) {
            values.put("userId", user.getId());
            values.put("fullName", user.getFullName());
            values.put("email", user.getEmail());
            values.put("roles", user.getRoles().stream()
                    .map(role -> role.getName())
                    .sorted(String.CASE_INSENSITIVE_ORDER)
                    .toList());
            String studentCode = studentCodeOf(user);
            if (studentCode != null) {
                values.put("studentCode", studentCode);
            }
        }

        try {
            return objectMapper.writeValueAsString(values);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize department membership audit data.", exception);
        }
    }

    private String studentCodeOf(User user) {
        if (user instanceof Student student
                && student.getStudentCode() != null
                && !student.getStudentCode().isBlank()) {
            return student.getStudentCode();
        }
        boolean studentRole = user.getRoles().stream()
                .anyMatch(role -> "STUDENT".equalsIgnoreCase(role.getName()));
        return studentRole ? normalize(user.getUserCode()) : null;
    }

    private void validateUniqueFields(
            String code,
            String name,
            Long departmentId
    ) {
        if (code != null && (departmentId == null
                ? departmentRepository.existsByCodeIgnoreCase(code.trim())
                : departmentRepository.existsByCodeIgnoreCaseAndIdNot(code.trim(), departmentId))) {
            throw new ConflictException("Department code already exists.");
        }
        if (name != null && (departmentId == null
                ? departmentRepository.existsByNameIgnoreCase(name.trim())
                : departmentRepository.existsByNameIgnoreCaseAndIdNot(name.trim(), departmentId))) {
            throw new ConflictException("Department name already exists.");
        }
    }

    private Tenant resolveTenantForWrite(Long requestedTenantId, ValidationContext ctx) {
        TenantScope scope = currentScope();
        if (scope.global()) {
            if (requestedTenantId == null) {
                ctx.add("tenantId", "Tenant is required for a department.");
                return null;
            }
            return requireActiveTenant(requestedTenantId);
        }

        if (requestedTenantId != null && !scope.tenantId().equals(requestedTenantId)) {
            throw new AccessDeniedException("Department tenant is outside the current scope");
        }
        return requireActiveTenant(scope.tenantId());
    }

    private Location resolveLocation(Long locationId, ValidationContext ctx) {
        if (locationId == null) {
            return null;
        }
        locationService.getById(locationId);
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new ResourceNotFoundException("Location not found"));
        if (location.getStatus() != LocationStatus.ACTIVE) {
            ctx.add("locationId", "An inactive location cannot be assigned.");
        }
        return location;
    }

    private Set<Long> getLocationSubtreeIds(Long locationId) {
        LocationTreeDTO selectedLocation = findLocationNode(
                locationService.getTree(),
                locationId
        );
        if (selectedLocation == null) {
            throw new ResourceNotFoundException("Location not found");
        }

        Set<Long> locationIds = new LinkedHashSet<>();
        collectLocationIds(selectedLocation, locationIds);
        return locationIds;
    }

    private LocationTreeDTO findLocationNode(
            List<LocationTreeDTO> locations,
            Long locationId
    ) {
        if (locations == null) {
            return null;
        }
        for (LocationTreeDTO location : locations) {
            if (locationId.equals(location.getId())) {
                return location;
            }
            LocationTreeDTO nested = findLocationNode(
                    location.getChildren(),
                    locationId
            );
            if (nested != null) {
                return nested;
            }
        }
        return null;
    }

    private void collectLocationIds(
            LocationTreeDTO location,
            Set<Long> locationIds
    ) {
        locationIds.add(location.getId());
        List<LocationTreeDTO> children = location.getChildren();
        if (children == null) {
            return;
        }
        for (LocationTreeDTO child : children) {
            collectLocationIds(child, locationIds);
        }
    }

    private void validateImportTenant(Department department, TenantScope scope) {
        if (scope.global()) {
            Tenant tenant = department.getTenant();
            if (tenant == null) {
                throw new IllegalArgumentException("Tenant Code is required for global imports.");
            }
            department.setTenant(requireActiveTenant(tenant.getId()));
            return;
        }

        if (department.getTenant() != null
                && !scope.tenantId().equals(department.getTenant().getId())) {
            throw new AccessDeniedException("The import file contains a department outside the current tenant.");
        }
        department.setTenant(requireActiveTenant(scope.tenantId()));
    }

    private void validateImportLocation(Department department) {
        Location location = department.getLocation();
        if (location != null) {
            locationService.getById(location.getId());
            if (location.getStatus() != LocationStatus.ACTIVE) {
                throw new IllegalArgumentException("An inactive location cannot be assigned.");
            }
        }
    }

    private Department requireAccessibleDepartment(
            Long departmentId,
            TenantScope scope
    ) {
        Department department = departmentRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        requireScopeAccess(department, scope);
        return department;
    }

    private void requireCurrentScopeAccess(Department department) {
        requireScopeAccess(department, currentScope());
    }

    private void requireScopeAccess(Department department, TenantScope scope) {
        if (scope.global()) {
            return;
        }
        if (department.getTenant() == null
                || !scope.tenantId().equals(department.getTenant().getId())) {
            throw new AccessDeniedException("Department is outside the current tenant scope");
        }
    }

    private TenantScope currentScope() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            throw new AccessDeniedException("An authenticated department scope is required.");
        }

        Long tenantId = principal.getUser().getTenantId();
        boolean global = tenantId == null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        if (tenantId == null) {
            if (global) {
                return new TenantScope(null, true);
            }
            throw new AccessDeniedException("The authenticated user has no active tenant scope.");
        }
        requireActiveTenant(tenantId);
        return new TenantScope(tenantId, false);
    }

    private void requireSuperAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication.getAuthorities().stream()
                .noneMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()))) {
            throw new AccessDeniedException("Only a Super Admin can manage departments.");
        }
    }

    private Tenant requireActiveTenant(Long tenantId) {
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant is unavailable."));
        if (!isActiveTenant(tenant)) {
            throw new AccessDeniedException("Tenant is inactive.");
        }
        return tenant;
    }

    private boolean isActiveTenant(Tenant tenant) {
        return Boolean.TRUE.equals(tenant.getActive())
                && Boolean.TRUE.equals(tenant.getIsActive());
    }

    private String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String trimRequired(String value, String fieldName) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(fieldName + " is required.");
        }
        return value.trim();
    }

    private String rootMessage(Throwable throwable) {
        Throwable root = throwable;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        return root.getMessage() == null || root.getMessage().isBlank()
                ? "Invalid department data."
                : root.getMessage();
    }

    private record TenantScope(Long tenantId, boolean global) {
    }
}
