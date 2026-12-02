package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.system.rbac.location.Location;
import com.example.starter_project_2025.system.rbac.location.LocationStatus;
import com.example.starter_project_2025.system.rbac.location.LocationRepository;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.*;

@Service
@RequiredArgsConstructor
public class DepartmentImportService {
    private static final List<String> REQUIRED_HEADERS = List.of("Mã phòng ban", "Tên phòng ban", "Trạng thái");
    private final DepartmentRepository departmentRepository;
    private final LocationRepository locationRepository;
    private final DepartmentAuditService auditService;

    @Transactional(readOnly = true)
    public DepartmentImportPreviewResponse preview(MultipartFile file) {
        requireImportPermission();
        return validate(readRows(file));
    }

    @Transactional
    public ImportResult importFile(MultipartFile file) {
        requireImportPermission();
        List<ImportRow> rows = readRows(file);
        DepartmentImportPreviewResponse preview = validate(rows);
        if (!preview.errors().isEmpty()) {
            ImportResult invalid = new ImportResult();
            invalid.setFailureCount(preview.errors().size());
            preview.errors().forEach(error -> invalid.getErrors().add(
                    new com.example.starter_project_2025.base.dataio.importer.result.RowError(
                            error.rowNumber(), error.message())));
            return invalid;
        }

        ImportResult result = new ImportResult();
        for (ImportRow row : rows) {
            Department department = new Department();
            department.setCode(row.code());
            department.setName(row.name());
            department.setLocationId(resolveLocationId(row));
            department.setStatus(DepartmentStatus.valueOf(row.status()));
            department.setIsActive(row.status().equals("ACTIVE"));
            if (!row.parentCode().isBlank()) {
                department.setParent(departmentRepository.findByCode(row.parentCode())
                        .orElseThrow(() -> new IllegalStateException("Phòng ban cha không tồn tại: " + row.parentCode())));
            }
            Department saved = departmentRepository.save(department);
            auditService.record(saved.getId(), saved.getCode(), "IMPORT", null, auditService.snapshot(saved));
            result.setSuccessCount(result.getSuccessCount() + 1);
        }
        return result;
    }

    private DepartmentImportPreviewResponse validate(List<ImportRow> rows) {
        List<DepartmentImportPreviewResponse.RowIssue> errors = new ArrayList<>();
        Set<String> seenCodes = new HashSet<>();
        Set<String> availableCodes = new HashSet<>();
        Map<String, Long> locationIdsByCode = new HashMap<>();
        Map<Long, Location> locationsById = new HashMap<>();
        locationRepository.findAll().forEach(location -> {
            locationIdsByCode.put(normalize(location.getCode()), location.getId());
            locationsById.put(location.getId(), location);
        });
        departmentRepository.findAll().forEach(department -> {
            availableCodes.add(normalize(department.getCode()));
            seenCodes.add(normalize(department.getCode()));
        });
        int validRows = 0;
        for (ImportRow row : rows) {
            List<String> rowErrors = new ArrayList<>();
            String code = row.code().trim();
            String normalizedCode = normalize(code);
            if (code.isBlank()) rowErrors.add("Thiếu mã phòng ban.");
            else if (code.length() > 50) rowErrors.add("Mã phòng ban vượt quá 50 ký tự.");
            else if (!seenCodes.add(normalizedCode)) rowErrors.add("Mã phòng ban bị trùng trong file hoặc đã tồn tại: " + code);
            if (row.name().isBlank()) rowErrors.add("Thiếu tên phòng ban.");
            else if (row.name().length() > 100) rowErrors.add("Tên phòng ban vượt quá 100 ký tự.");
            if (!row.status().equals("ACTIVE") && !row.status().equals("INACTIVE")) {
                rowErrors.add("Trạng thái phải là ACTIVE hoặc INACTIVE.");
            }
            if (!row.parentCode().isBlank() && !availableCodes.contains(normalize(row.parentCode()))) {
                rowErrors.add("Không tìm thấy phòng ban cha hoặc phòng ban cha phải nằm ở dòng phía trước: " + row.parentCode());
            }
            Long resolvedLocationId = row.locationId();
            boolean hasLocationCode = !row.locationCode().isBlank();
            if (!row.locationCode().isBlank()) {
                Long locationIdFromCode = locationIdsByCode.get(normalize(row.locationCode()));
                if (locationIdFromCode == null) {
                    rowErrors.add("Mã Location không tồn tại: " + row.locationCode());
                    resolvedLocationId = null;
                } else if (row.locationId() != null && !Objects.equals(row.locationId(), locationIdFromCode)) {
                    rowErrors.add("Location Code và Location ID không khớp.");
                    resolvedLocationId = null;
                } else {
                    resolvedLocationId = locationIdFromCode;
                }
            }
            Location location = resolvedLocationId == null ? null : locationsById.get(resolvedLocationId);
            if (resolvedLocationId == null && !hasLocationCode && row.locationId() == null) {
                rowErrors.add("Mỗi phòng ban phải được gán vào một địa điểm con bằng Location Code hoặc Location ID.");
            } else if (resolvedLocationId != null && location == null) {
                rowErrors.add("Location ID không tồn tại: " + resolvedLocationId);
            } else if (location != null && location.getParentId() == null) {
                rowErrors.add("Chỉ có thể nhập phòng ban vào địa điểm con: " + location.getName() + ".");
            } else if (location != null && location.getStatus() != LocationStatus.ACTIVE) {
                rowErrors.add("Không thể nhập phòng ban vào địa điểm đã ngừng hoạt động: " + location.getName() + ".");
            }
            if (rowErrors.isEmpty()) {
                availableCodes.add(normalizedCode);
                validRows++;
            } else {
                errors.add(new DepartmentImportPreviewResponse.RowIssue(row.rowNumber(), String.join(" ", rowErrors)));
            }
        }
        return DepartmentImportPreviewResponse.builder()
                .totalRows(rows.size()).validRows(validRows).errors(errors).build();
    }

    private List<ImportRow> readRows(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Vui lòng chọn file Excel có dữ liệu.");
        String filename = Objects.toString(file.getOriginalFilename(), "").toLowerCase(Locale.ROOT);
        if (!filename.endsWith(".xlsx") && !filename.endsWith(".xls"))
            throw new IllegalArgumentException("Chỉ hỗ trợ file .xlsx hoặc .xls.");
        try (Workbook workbook = WorkbookFactory.create(file.getInputStream())) {
            if (workbook.getNumberOfSheets() == 0) throw new IllegalArgumentException("File Excel không có sheet dữ liệu.");
            Sheet sheet = workbook.getSheetAt(0);
            Row header = sheet.getRow(0);
            if (header == null) throw new IllegalArgumentException("Không tìm thấy dòng tiêu đề.");
            DataFormatter formatter = new DataFormatter(Locale.ROOT);
            Map<String, Integer> columns = new HashMap<>();
            for (Cell cell : header) columns.put(formatter.formatCellValue(cell).trim(), cell.getColumnIndex());
            List<String> missing = REQUIRED_HEADERS.stream().filter(name -> !columns.containsKey(name)).toList();
            if (!missing.isEmpty()) throw new IllegalArgumentException("Thiếu cột bắt buộc: " + String.join(", ", missing));
            if (!columns.containsKey("Location Code") && !columns.containsKey("Location ID"))
                throw new IllegalArgumentException("Cần có cột Location Code hoặc Location ID.");

            List<ImportRow> rows = new ArrayList<>();
            for (int rowIndex = 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                Row source = sheet.getRow(rowIndex);
                if (source == null) continue;
                String code = value(source, columns.get("Mã phòng ban"), formatter);
                String name = value(source, columns.get("Tên phòng ban"), formatter);
                String parent = value(source, columns.get("Phòng ban cha (Mã)"), formatter);
                String rawLocationId = value(source, columns.get("Location ID"), formatter);
                String locationCode = value(source, columns.get("Location Code"), formatter);
                String status = value(source, columns.get("Trạng thái"), formatter).toUpperCase(Locale.ROOT);
                if (code.isBlank() && name.isBlank() && parent.isBlank() && rawLocationId.isBlank()
                        && locationCode.isBlank() && status.isBlank()) continue;
                Long locationId = null;
                if (!rawLocationId.isBlank()) {
                    try {
                        locationId = Long.valueOf(rawLocationId);
                    } catch (NumberFormatException exception) {
                        // Retain a row issue instead of failing the entire file.
                        locationId = -1L;
                    }
                }
                rows.add(new ImportRow(rowIndex + 1, code, name, parent, locationId, locationCode, status));
            }
            if (rows.isEmpty()) throw new IllegalArgumentException("File Excel không có dòng dữ liệu.");
            return rows;
        } catch (IOException exception) {
            throw new IllegalArgumentException("Không thể đọc file Excel.", exception);
        }
    }

    private String value(Row row, Integer column, DataFormatter formatter) {
        if (column == null) return "";
        Cell cell = row.getCell(column);
        return cell == null ? "" : formatter.formatCellValue(cell).trim();
    }

    private String normalize(String value) {
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private Long resolveLocationId(ImportRow row) {
        if (!row.locationCode().isBlank()) {
            return locationRepository.findByCodeIgnoreCase(row.locationCode().trim())
                    .map(Location::getId)
                    .orElseThrow(() -> new IllegalStateException("Mã Location không tồn tại: " + row.locationCode()));
        }
        return row.locationId();
    }

    private void requireImportPermission() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("DEPARTMENT_CREATE"))) {
            throw new AccessDeniedException("Thiếu quyền DEPARTMENT_CREATE");
        }
    }

    private record ImportRow(
            int rowNumber,
            String code,
            String name,
            String parentCode,
            Long locationId,
            String locationCode,
            String status
    ) {}

}
