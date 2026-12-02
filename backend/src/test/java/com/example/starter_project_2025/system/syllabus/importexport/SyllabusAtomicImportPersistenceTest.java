package com.example.starter_project_2025.system.syllabus.importexport;

import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusImportResponses;
import com.example.starter_project_2025.system.syllabus.entity.Syllabus;
import com.example.starter_project_2025.system.syllabus.repository.*;

import org.apache.poi.ss.usermodel.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.io.*;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
@ActiveProfiles("test")
@Import({SyllabusImportService.class, SyllabusImportValidator.class})
@TestPropertySource(properties = "app.syllabus.demo-import-enabled=true")
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class SyllabusAtomicImportPersistenceTest {
    @Autowired SyllabusImportService service;
    @Autowired SyllabusRepository syllabuses;
    @Autowired SyllabusCloRepository clos;
    @Autowired SyllabusSectionRepository sections;
    @Autowired SyllabusTopicRepository topics;
    @Autowired JdbcTemplate jdbc;

    private record Counts(long syllabuses,long clos,long sections,long topics) {}
    private Counts counts() { return new Counts(syllabuses.count(),clos.count(),sections.count(),topics.count()); }
    private static String prefix() { return "DEMO-T" + UUID.randomUUID().toString().substring(0,8).toUpperCase(java.util.Locale.ROOT); }
    private static void row(Sheet sheet, int index, Object... cells) {
        Row row = sheet.createRow(index);
        for (int i=0;i<cells.length;i++) {
            Cell cell = row.createCell(i);
            if (cells[i] instanceof Number n) cell.setCellValue(n.doubleValue());
            else cell.setCellValue(cells[i].toString());
        }
    }
    private MockMultipartFile workbook(String prefix, int size, boolean invalidLast, boolean children, String topicTitle) throws Exception {
        byte[] template = new SyllabusImportTemplateService().generate();
        try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(template)); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            for (int i=1;i<=size;i++) {
                row(workbook.getSheet("Syllabuses"),i,prefix+"-"+i,invalidLast && i==size ? "" : "Test Syllabus "+prefix+" "+i,"Test description","Lecture","Undergraduate","12 hours","Complete exercises","Java IDE",10);
            }
            if (children) {
                row(workbook.getSheet("CLOs"),1,prefix+"-1","CLO1","Explain basic data structures",1);
                row(workbook.getSheet("Sections"),1,prefix+"-1","Data Structures",1,"Practice Java");
                row(workbook.getSheet("Topics"),1,prefix+"-1","Data Structures",topicTitle,1);
            }
            workbook.write(out);
            return new MockMultipartFile("file","test.xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",out.toByteArray());
        }
    }
    @ParameterizedTest @ValueSource(ints={100,1000,10000})
    void validWorkbookCommitsEveryRow(int size) throws Exception {
        var file = workbook(prefix(),size,false,false,"");
        var before = counts();
        assertEquals(size,service.validateExcel(file).syllabuses());
        assertEquals(before,counts(),"Validation must not write to DB");
        assertEquals(size,service.importExcel(file).syllabuses());
        assertEquals(new Counts(before.syllabuses()+size,before.clos(),before.sections(),before.topics()),counts());
    }
    @Test void invalidLastOfTenThousandDoesNotWriteAnyRows() throws Exception {
        var before=counts();
        var file=workbook(prefix(),10000,true,false,"");
        var ex=assertThrows(ResponseStatusException.class,()->service.importExcel(file));
        assertTrue(ex.getReason().contains("Syllabuses row 10001"));
        assertEquals(before,counts());
    }
    @Test void databaseFailureInLastSheetRollsBackFlushedParentsAndExistingUpdate() throws Exception {
        String prefix=prefix();
        Syllabus existing=new Syllabus(); existing.setCode(prefix+"-1"); existing.setName("Original name "+prefix); existing.setDescription("Original description");
        Long id=syllabuses.saveAndFlush(existing).getId();
        var before=counts();
        // Inject a real H2 persistence failure after Syllabuses/CLOs/Sections have been flushed.
        // This DDL is isolated to the in-memory test DB; never run it against local demo data.
        jdbc.execute("ALTER TABLE syllabus_topics ADD CONSTRAINT m3_test_import_failure CHECK (title <> 'Rollback Trigger')");
        try {
            var file=workbook(prefix,3,false,true,"Rollback Trigger");
            assertEquals(1,service.validateExcel(file).topics());
            assertEquals(before,counts());
            assertThrows(RuntimeException.class,()->service.importExcel(file));
            assertEquals(before,counts());
            var saved=syllabuses.findById(id).orElseThrow();
            assertEquals("Original name "+prefix,saved.getName());
            assertEquals("Original description",saved.getDescription());
        } finally { jdbc.execute("ALTER TABLE syllabus_topics DROP CONSTRAINT m3_test_import_failure"); }
    }
    @Test void validFourSheetWorkbookPersistsHierarchy() throws Exception {
        var before=counts();
        var summary=service.importExcel(workbook(prefix(),1,false,true,"Arrays and Lists"));
        assertEquals(new SyllabusImportResponses.ImportSummary(1,1,1,1,0),summary);
        assertEquals(new Counts(before.syllabuses()+1,before.clos()+1,before.sections()+1,before.topics()+1),counts());
    }
}
