package com.example.starter_project_2025.base.dataio.template.controller;

import com.example.starter_project_2025.base.dataio.template.registry.ImportEntityRegistry;
import com.example.starter_project_2025.base.dataio.template.service.ImportTemplateService;
import com.example.starter_project_2025.system.rbac.user.User;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ImportTemplateControllerTest {

    @Test
    void returnsCsvBytesAndFilenameWhenCsvIsRequested() throws Exception {
        ImportTemplateService templateService = mock(ImportTemplateService.class);
        ImportEntityRegistry registry = mock(ImportEntityRegistry.class);
        doReturn(User.class).when(registry).getEntity("user");
        when(templateService.generateTemplate(User.class)).thenReturn(workbookTemplate());
        ImportTemplateController controller =
                new ImportTemplateController(templateService, registry, List.of());

        var response = controller.downloadTemplate("user", "csv");

        assertTrue(response.getHeaders().getContentType().isCompatibleWith(MediaType.valueOf("text/csv")));
        assertTrue(response.getHeaders().getFirst("Content-Disposition").contains("user-template.csv"));
        assertTrue(new String(response.getBody(), StandardCharsets.UTF_8).startsWith("Email,Password"));
    }

    private static byte[] workbookTemplate() throws Exception {
        try (XSSFWorkbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var header = workbook.createSheet("Import").createRow(0);
            header.createCell(0).setCellValue("Email");
            header.createCell(1).setCellValue("Password");
            workbook.write(output);
            return output.toByteArray();
        }
    }
}
