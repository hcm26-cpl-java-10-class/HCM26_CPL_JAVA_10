package com.example.starter_project_2025.base.dataio.template.controller;

import com.example.starter_project_2025.base.dataio.template.registry.ImportEntityRegistry;
import com.example.starter_project_2025.base.dataio.template.service.ImportTemplateProvider;
import com.example.starter_project_2025.base.dataio.template.service.ImportTemplateService;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import com.opencsv.CSVWriter;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/import")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Import Template", description = "APIs for managing import templates")
public class ImportTemplateController {

    ImportTemplateService templateService;
    ImportEntityRegistry registry;

    /**
     * Templates declared by the feature modules. A module owns the columns,
     * documentation and dropdown values of its own entity; the generic service
     * is only the fallback for entities that never declared a template.
     */
    List<ImportTemplateProvider> templateProviders;

    @GetMapping("/template")
    public ResponseEntity<byte[]> downloadTemplate(
            @RequestParam String entity,
            @RequestParam(defaultValue = "xlsx") String format) {

        Class<?> clazz = registry.getEntity(entity);

        if (clazz == null) {
            throw new RuntimeException("Unknown entity: " + entity);
        }

        byte[] xlsx = templateProviders.stream()
                .filter(provider -> provider.entity().equalsIgnoreCase(entity))
                .findFirst()
                .map(provider -> provider.generate(clazz))
                .orElseGet(() -> templateService.generateTemplate(clazz));

        String normalizedFormat = format.trim().toLowerCase(Locale.ROOT);
        boolean csv = "csv".equals(normalizedFormat);
        if (!csv && !"xlsx".equals(normalizedFormat)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Template format must be xlsx or csv");
        }
        byte[] file = csv ? convertToCsv(xlsx) : xlsx;
        String extension = csv ? "csv" : "xlsx";
        MediaType contentType = csv
                ? MediaType.parseMediaType("text/csv;charset=UTF-8")
                : MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + entity + "-template." + extension + "\"")
                .header("Access-Control-Expose-Headers", "Content-Disposition")
                .contentType(contentType)
                .body(file);
    }

    private byte[] convertToCsv(byte[] workbookBytes) {
        try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(workbookBytes));
             ByteArrayOutputStream output = new ByteArrayOutputStream();
             CSVWriter writer = new CSVWriter(new OutputStreamWriter(output, StandardCharsets.UTF_8))) {
            var sheet = workbook.getSheetAt(0);
            DataFormatter formatter = new DataFormatter(Locale.ROOT);
            for (int rowIndex = 0; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                int cellCount = row == null ? 0 : Math.max(0, row.getLastCellNum());
                String[] cells = new String[cellCount];
                for (int columnIndex = 0; columnIndex < cellCount; columnIndex++) {
                    cells[columnIndex] = formatter.formatCellValue(row.getCell(columnIndex));
                }
                writer.writeNext(cells, false);
            }
            writer.flush();
            return output.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Failed to generate CSV import template", e);
        }
    }
}
