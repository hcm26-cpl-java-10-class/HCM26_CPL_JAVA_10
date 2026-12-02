package com.example.starter_project_2025.system.syllabus.importexport;

import com.example.starter_project_2025.base.dataio.common.FileFormat;
import com.example.starter_project_2025.base.dataio.exporter.annotation.*;
import com.example.starter_project_2025.base.dataio.exporter.service.ExportService;
import com.example.starter_project_2025.system.syllabus.entity.*;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.repository.*;
import com.example.starter_project_2025.system.syllabus.validation.SyllabusInputValidator;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.*;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SyllabusExportService {
    private final SyllabusRepository syllabuses;
    private final SyllabusCloRepository clos;
    private final SyllabusSectionRepository sections;
    private final SyllabusTopicRepository topics;
    private final SyllabusImportTemplateService template;
    private final ExportService exporter;

    @ExportEntity(fileName = "syllabuses", sheetName = "Syllabuses")
    public record SummaryRow(@ExportField(name = "Code") String code,
                             @ExportField(name = "Name") String name,
                             @ExportField(name = "Status") String status,
                             @ExportField(name = "Sections") int sections) {}

    public void export(FileFormat format, String search, SyllabusStatus status, HttpServletResponse response) throws IOException {
        String query = SyllabusInputValidator.clean(search);
        if (query.length() > 100) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Search text is too long");
        var selected = syllabuses.search(query).stream()
                .filter(s -> status == null || s.getStatus() == status).toList();
        Set<Long> ids = selected.stream().map(Syllabus::getId).collect(Collectors.toSet());
        var selectedSections = sections.findAll().stream().filter(s -> ids.contains(s.getSyllabus().getId())).toList();
        if (format != FileFormat.EXCEL) {
            var counts = selectedSections.stream().collect(Collectors.groupingBy(s -> s.getSyllabus().getId(), Collectors.counting()));
            var rows = selected.stream().map(s -> new SummaryRow(csvSafe(s.getCode(),format),csvSafe(s.getName(),format),s.getStatus().name(),counts.getOrDefault(s.getId(),0L).intValue())).toList();
            exporter.export(format, rows, SummaryRow.class, response);
            return;
        }
        // The workbook uses the same headers as Import. It is a structural export, not a backup of relations or status.
        try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(template.generate()))) {
            Sheet main = workbook.getSheet("Syllabuses");
            for (Syllabus s : selected) append(main,s.getCode(),s.getName(),s.getDescription(),s.getTeachingMethods(),s.getDegreeLevel(),s.getTimeAllocation(),s.getStudentResponsibilities(),s.getRequiredTools(),s.getScoringScale());
            Sheet clo = workbook.getSheet("CLOs");
            for (SyllabusClo c : clos.findAll()) if (ids.contains(c.getSyllabus().getId())) append(clo,c.getSyllabus().getCode(),c.getCode(),c.getDetails(),c.getOrderIndex());
            Sheet section = workbook.getSheet("Sections");
            selectedSections.stream().sorted(Comparator.comparing((SyllabusSection s) -> s.getSyllabus().getCode()).thenComparing(SyllabusSection::getOrderIndex))
                    .forEach(s -> append(section,s.getSyllabus().getCode(),s.getTitle(),s.getOrderIndex(),s.getMission()));
            Set<Long> sectionIds = selectedSections.stream().map(SyllabusSection::getId).collect(Collectors.toSet());
            Sheet topic = workbook.getSheet("Topics");
            for (SyllabusTopic t : topics.findAll()) if (sectionIds.contains(t.getSection().getId())) append(topic,t.getSection().getSyllabus().getCode(),t.getSection().getTitle(),t.getTitle(),t.getOrderIndex());
            response.setContentType(format.getContentType());
            response.setHeader("Content-Disposition", "attachment; filename=\"syllabuses.xlsx\"");
            response.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
            workbook.write(response.getOutputStream());
        }
    }
    private static String csvSafe(String value, FileFormat format) {
        if (format == FileFormat.CSV && value != null && !value.isEmpty() && "=+-@\t\r\n".indexOf(value.charAt(0)) >= 0) return "'" + value;
        return value;
    }
    private static void append(Sheet sheet, Object... values) {
        Row row = sheet.createRow(sheet.getLastRowNum()+1);
        for (int i=0;i<values.length;i++) {
            if (values[i] instanceof Number n) row.createCell(i).setCellValue(n.doubleValue());
            else if (values[i] != null) row.createCell(i).setCellValue(values[i].toString());
        }
    }
}
