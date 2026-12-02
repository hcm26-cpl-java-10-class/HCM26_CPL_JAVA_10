package com.example.starter_project_2025.system.syllabus.importexport;

import com.example.starter_project_2025.exception.BusinessValidationException;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusImportResponses;
import com.example.starter_project_2025.system.syllabus.entity.*;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.repository.*;

import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.*;

import static com.example.starter_project_2025.system.syllabus.importexport.SyllabusWorkbookReader.*;
import static com.example.starter_project_2025.system.syllabus.validation.SyllabusInputValidator.*;

/** A read-only planning step. Existing managed entities are not mutated until apply(). */
@Component
@RequiredArgsConstructor
public class SyllabusImportValidator {
    private final SyllabusRepository syllabuses;
    private final SyllabusCloRepository clos;
    private final SyllabusSectionRepository sections;
    private final SyllabusTopicRepository topics;
    static final int MAX_FILE_BYTES = 5_000_000;

    record Change<T>(T entity, Runnable mutation) { void apply() { mutation.run(); } }
    record Plan(List<Change<Syllabus>> syllabuses, List<Change<SyllabusClo>> clos,
                List<Change<SyllabusSection>> sections, List<Change<SyllabusTopic>> topics) {
        SyllabusImportResponses.ImportSummary summary() {
            return new SyllabusImportResponses.ImportSummary(syllabuses.size(), clos.size(), sections.size(), topics.size(), 0);
        }
    }
    private record ChildKey(String parent, String name) {}
    private record OrderKey(String parent, int order) {}
    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
    private static String code(String raw, boolean demoOnly) {
        String code = clean(raw).toUpperCase(Locale.ROOT);
        if (!code.matches("[A-Z0-9][A-Z0-9_-]{2,29}")) throw bad("Code must be 3-30 characters: A-Z, 0-9, _ or -");
        if (demoOnly && !code.matches("DEMO-[A-Z0-9_-]{3,25}")) throw bad("Only DEMO-* syllabus codes are allowed in demo import mode");
        return code;
    }
    private static String existingCode(Syllabus s) { return s.getCode().toUpperCase(Locale.ROOT); }
    private static String sectionKey(String code, String title) { return code + "\u001f" + key(title); }
    private static <K> void unique(Set<K> seen, K value) {
        if (!seen.add(value)) throw bad("Duplicate record in workbook");
    }
    private static Syllabus draft(Map<String, Syllabus> map, String code) {
        Syllabus s = map.get(code);
        if (s == null) throw bad("Unknown syllabus: " + code);
        if (s.getStatus() == SyllabusStatus.PUBLISHED) throw bad("Published Syllabus is read-only: " + code);
        return s;
    }
    private static void order(Map<OrderKey, String> orders, String parent, Integer previous, int next, String name) {
        if (previous != null) orders.remove(new OrderKey(parent, previous), name);
        String owner = orders.putIfAbsent(new OrderKey(parent, next), name);
        if (owner != null && !owner.equals(name)) throw bad("Order Index already exists under this parent");
    }
    @FunctionalInterface private interface RowCheck { void accept(Row row, Map<String,Integer> h); }
    private static void each(Sheet sheet, String[] required, RowCheck check) {
        var h = headers(sheet, required);
        DataFormatter formatter = new DataFormatter();
        for (int i = 1; i <= sheet.getLastRowNum(); i++) {
            Row row = sheet.getRow(i);
            if (row == null) continue;
            boolean blank = true;
            for (Cell cell : row) if (!formatter.formatCellValue(cell).isBlank()) { blank = false; break; }
            if (blank) continue;
            try {
                for (Cell cell : row) {
                    if (cell.getCellType() == CellType.FORMULA || cell.getCellType() == CellType.ERROR)
                        throw bad("Formula and error cells are not allowed");
                }
                check.accept(row, h);
            } catch (BusinessValidationException e) {
                throw bad(sheet.getSheetName() + " row " + (i + 1) + ": " + e.getErrors());
            } catch (ResponseStatusException e) {
                throw bad(sheet.getSheetName() + " row " + (i + 1) + ": " + e.getReason());
            }
        }
    }

    Plan plan(MultipartFile file, boolean enabled, boolean demoOnly) {
        if (!enabled) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Syllabus import is disabled");
        if (file == null || file.isEmpty() || file.getSize() > MAX_FILE_BYTES || file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xlsx"))
            throw bad("Choose a non-empty .xlsx file up to 5 MB");
        try (Workbook workbook = WorkbookFactory.create(file.getInputStream())) {
            if (!(workbook instanceof XSSFWorkbook)) throw bad("Only XLSX workbooks are supported");
            return planWorkbook(workbook, demoOnly);
        } catch (ResponseStatusException e) { throw e; }
        catch (IOException | IllegalArgumentException | org.apache.poi.EncryptedDocumentException e) {
            throw bad("Cannot read Excel workbook");
        }
    }

    private Plan planWorkbook(Workbook workbook, boolean demoOnly) {
        Sheet syllabusSheet = requiredSheet(workbook, "Syllabuses");
        Sheet cloSheet = requiredSheet(workbook, "CLOs");
        Sheet sectionSheet = requiredSheet(workbook, "Sections");
        Sheet topicSheet = requiredSheet(workbook, "Topics");
        var syllabusChanges = new ArrayList<Change<Syllabus>>();
        var cloChanges = new ArrayList<Change<SyllabusClo>>();
        var sectionChanges = new ArrayList<Change<SyllabusSection>>();
        var topicChanges = new ArrayList<Change<SyllabusTopic>>();
        Map<String,Syllabus> syllabusMap = new HashMap<>();
        Map<String,String> names = new HashMap<>();
        for (Syllabus s : syllabuses.findAll()) {
            syllabusMap.put(existingCode(s), s);
            names.putIfAbsent(key(s.getName()), existingCode(s));
        }
        Map<ChildKey,SyllabusClo> cloMap = new HashMap<>();
        for (SyllabusClo c : clos.findAll()) cloMap.put(new ChildKey(existingCode(c.getSyllabus()), c.getCode().toUpperCase(Locale.ROOT)), c);
        Map<String,SyllabusSection> sectionMap = new HashMap<>();
        Map<OrderKey,String> sectionOrders = new HashMap<>();
        for (SyllabusSection s : sections.findAll()) {
            String parent = existingCode(s.getSyllabus());
            sectionMap.put(sectionKey(parent,s.getTitle()), s);
            sectionOrders.put(new OrderKey(parent,s.getOrderIndex()), key(s.getTitle()));
        }
        Map<ChildKey,SyllabusTopic> topicMap = new HashMap<>();
        Map<OrderKey,String> topicOrders = new HashMap<>();
        for (SyllabusTopic t : topics.findAll()) {
            String parent = sectionKey(existingCode(t.getSection().getSyllabus()),t.getSection().getTitle());
            topicMap.put(new ChildKey(parent,key(t.getTitle())),t);
            topicOrders.put(new OrderKey(parent,t.getOrderIndex()),key(t.getTitle()));
        }
        Set<String> seenSyllabuses = new HashSet<>(), seenSections = new HashSet<>();
        Set<ChildKey> seenClos = new HashSet<>(), seenTopics = new HashSet<>();
        each(syllabusSheet,new String[]{"Code","Name","Description"},(row,h) -> {
            String c = code(required(row,h,"Code"),demoOnly);
            unique(seenSyllabuses,c);
            String name = requiredTitle(required(row,h,"Name"),150,"name");
            String description = informationText(value(row,h,"Description"),1500,"description");
            String teaching = informationText(value(row,h,"Teaching Methods"),500,"teachingMethods");
            String degree = informationText(value(row,h,"Degree Level"),100,"degreeLevel");
            String time = informationText(value(row,h,"Time Allocation"),500,"timeAllocation");
            String responsibilities = informationText(value(row,h,"Student Responsibilities"),2000,"studentResponsibilities");
            String tools = informationText(value(row,h,"Required Tools"),1500,"requiredTools");
            Integer score = number(row,h,"Scoring Scale",true);
            if (score != null && (score < 1 || score > 100)) throw bad("Scoring Scale must be between 1 and 100");
            Syllabus s = syllabusMap.containsKey(c) ? draft(syllabusMap,c) : new Syllabus();
            if (s.getId() != null) names.remove(key(s.getName()),c);
            String owner = names.putIfAbsent(key(name),c);
            if (owner != null && !owner.equals(c)) throw bad("Syllabus code or name already exists");
            syllabusMap.put(c,s);
            syllabusChanges.add(new Change<>(s,() -> {
                s.setCode(c); s.setName(name); s.setDescription(description); s.setTeachingMethods(teaching);
                s.setDegreeLevel(degree); s.setTimeAllocation(time); s.setStudentResponsibilities(responsibilities);
                s.setRequiredTools(tools); s.setScoringScale(score);
            }));
        });
        each(cloSheet,new String[]{"Syllabus Code","CLO Code","Details","Order Index"},(row,h) -> {
            String c = code(required(row,h,"Syllabus Code"),demoOnly); Syllabus s = draft(syllabusMap,c);
            String cloCode = required(row,h,"CLO Code").toUpperCase(Locale.ROOT);
            String details = required(row,h,"Details"); int position = requiredOrder(number(row,h,"Order Index",false));
            if (!cloCode.matches("CLO[1-9][0-9]*") || cloCode.length() > 20 || details.length() < 10 || details.length() > 2000) throw bad("Invalid CLO data");
            ChildKey k = new ChildKey(c,cloCode); unique(seenClos,k);
            SyllabusClo entity = cloMap.getOrDefault(k,new SyllabusClo());
            cloChanges.add(new Change<>(entity,() -> {entity.setSyllabus(s);entity.setCode(cloCode);entity.setDetails(details);entity.setOrderIndex(position);}));
        });
        each(sectionSheet,new String[]{"Syllabus Code","Section Title","Order Index","Mission"},(row,h) -> {
            String c = code(required(row,h,"Syllabus Code"),demoOnly); Syllabus s = draft(syllabusMap,c);
            String title = requiredTitle(required(row,h,"Section Title"),150,"title");
            String mission = validMission(value(row,h,"Mission")); int position = requiredOrder(number(row,h,"Order Index",false));
            String k = sectionKey(c,title); unique(seenSections,k);
            SyllabusSection entity = sectionMap.getOrDefault(k,new SyllabusSection());
            order(sectionOrders,c,entity.getOrderIndex(),position,key(title)); sectionMap.put(k,entity);
            sectionChanges.add(new Change<>(entity,() -> {entity.setSyllabus(s);entity.setTitle(title);entity.setOrderIndex(position);entity.setMission(mission);}));
        });
        each(topicSheet,new String[]{"Syllabus Code","Section Title","Topic Title","Order Index"},(row,h) -> {
            String c = code(required(row,h,"Syllabus Code"),demoOnly); draft(syllabusMap,c);
            String parent = sectionKey(c,required(row,h,"Section Title")); SyllabusSection section = sectionMap.get(parent);
            if (section == null) throw bad("Unknown section: " + required(row,h,"Section Title"));
            String title = requiredTitle(required(row,h,"Topic Title"),200,"title"); int position = requiredOrder(number(row,h,"Order Index",false));
            ChildKey k = new ChildKey(parent,key(title)); unique(seenTopics,k);
            SyllabusTopic entity = topicMap.getOrDefault(k,new SyllabusTopic());
            order(topicOrders,parent,entity.getOrderIndex(),position,key(title));
            topicChanges.add(new Change<>(entity,() -> {entity.setSection(section);entity.setTitle(title);entity.setOrderIndex(position);}));
        });
        if (syllabusChanges.isEmpty() && cloChanges.isEmpty() && sectionChanges.isEmpty() && topicChanges.isEmpty()) throw bad("Excel file does not contain any data to import");
        return new Plan(syllabusChanges,cloChanges,sectionChanges,topicChanges);
    }
}
