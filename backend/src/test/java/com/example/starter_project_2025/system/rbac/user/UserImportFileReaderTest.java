package com.example.starter_project_2025.system.rbac.user;

import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UserImportFileReaderTest {

    @Test
    void streamsCsvAndWarnsWhenCategoryDataAppearsAfterBlankTail() {
        UserImportProperties properties = new UserImportProperties();
        UserImportFileReader reader = new UserImportFileReader(properties);
        String csv = "\uFEFFEmail,Gender\na@example.com,MALE\n"
                + "\n".repeat(10)
                + "b@example.com,FEMALE\n";
        List<UserImportFileReader.DataRow> rows = new ArrayList<>();

        UserImportFileReader.ReadSummary result = reader.read("users.csv",
                csv.getBytes(StandardCharsets.UTF_8).length,
                new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)), rows::add);

        assertEquals(List.of("Email", "Gender"), result.headers());
        assertEquals(1, result.dataRows());
        assertEquals(1, rows.size());
        assertTrue(result.stoppedAtBlankTail());
        assertTrue(result.possibleOmittedData());
    }

    @Test
    void normalizesExcelDateCellsAndStopsBeforeSparseMillionRowTail() throws Exception {
        byte[] file;
        try (XSSFWorkbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet("Users");
            sheet.createRow(0).createCell(0).setCellValue("Date of Birth");
            var dateRow = sheet.createRow(1);
            dateRow.createCell(0).setCellValue(java.sql.Date.valueOf(LocalDate.of(2000, 1, 31)));
            CellStyle dateStyle = workbook.createCellStyle();
            dateStyle.setDataFormat(workbook.createDataFormat().getFormat("dd/mm/yyyy"));
            dateRow.getCell(0).setCellStyle(dateStyle);
            for (int row = 2; row <= 11; row++) {
                sheet.createRow(row);
            }
            sheet.createRow(1_000_000).createCell(0).setCellValue("unread tail");
            workbook.write(output);
            file = output.toByteArray();
        }

        List<UserImportFileReader.DataRow> rows = new ArrayList<>();
        UserImportFileReader.ReadSummary result = new UserImportFileReader(
                new UserImportProperties()).read("users.xlsx", file.length,
                new ByteArrayInputStream(file), rows::add);

        assertEquals("2000-01-31", rows.get(0).values().get("Date of Birth"));
        assertEquals(1, result.dataRows());
        assertTrue(result.lastReadRow() < 1_000_000);
        assertTrue(result.possibleOmittedData());
    }

    @Test
    void rejectsFilesThatExceedTheDataRowLimit() {
        UserImportProperties properties = new UserImportProperties();
        properties.setMaxDataRows(1);
        UserImportFileReader reader = new UserImportFileReader(properties);
        byte[] csv = "Email\na@example.com\nb@example.com\n".getBytes(StandardCharsets.UTF_8);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> reader.read("users.csv", csv.length, new ByteArrayInputStream(csv), row -> {
                }));

        assertTrue(error.getMessage().contains("maximum of 1 data rows"));
    }

    @Test
    void rejectsOversizedXlsBeforeParsing() {
        UserImportProperties properties = new UserImportProperties();
        UserImportFileReader reader = new UserImportFileReader(properties);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> reader.read("users.xls", properties.getMaxXlsFileBytes() + 1,
                        new ByteArrayInputStream(new byte[0]), row -> {
                        }));

        assertTrue(error.getMessage().contains("must not exceed"));
    }

    @Test
    void readsXlsWithExistingWorkbookParserWithinSizeLimit() throws Exception {
        byte[] file;
        try (Workbook workbook = new HSSFWorkbook();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet("Users");
            sheet.createRow(0).createCell(0).setCellValue("Email");
            sheet.createRow(1).createCell(0).setCellValue("a@example.com");
            workbook.write(output);
            file = output.toByteArray();
        }

        List<UserImportFileReader.DataRow> rows = new ArrayList<>();
        UserImportFileReader.ReadSummary result = new UserImportFileReader(
                new UserImportProperties()).read("users.xls", file.length,
                new ByteArrayInputStream(file), rows::add);

        assertEquals(1, result.dataRows());
        assertEquals("a@example.com", rows.get(0).values().get("Email"));
    }
}
