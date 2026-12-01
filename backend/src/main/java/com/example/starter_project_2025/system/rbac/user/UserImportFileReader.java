package com.example.starter_project_2025.system.rbac.user;

import com.opencsv.CSVReader;
import lombok.RequiredArgsConstructor;
import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.eventusermodel.ReadOnlySharedStringsTable;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.apache.poi.xssf.model.SharedStrings;
import org.apache.poi.xssf.model.StylesTable;
import org.apache.poi.xssf.usermodel.XSSFComment;
import org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler;
import org.springframework.stereotype.Component;

import javax.xml.parsers.ParserConfigurationException;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.xml.sax.SAXException;
import org.xml.sax.XMLReader;

@Component
@RequiredArgsConstructor
public class UserImportFileReader {

    private static final Pattern CELL_REFERENCE = Pattern.compile("^([A-Z]+)");
    private final UserImportProperties properties;

    public record DataRow(int rowNumber, Map<String, String> values) {
    }

    public record ReadSummary(List<String> headers, int dataRows, int scannedRows,
                              int lastReadRow, boolean stoppedAtBlankTail,
                              boolean possibleOmittedData) {
    }

    public ReadSummary read(String filename, long fileSize, InputStream input,
                            Consumer<DataRow> rowConsumer) {
        return read(filename, fileSize, input, headers -> {
        }, rowConsumer);
    }

    public ReadSummary read(String filename, long fileSize, InputStream input,
                            Consumer<List<String>> headerConsumer, Consumer<DataRow> rowConsumer) {
        String lowerName = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        if (lowerName.endsWith(".csv")) {
            return readCsv(input, headerConsumer, rowConsumer);
        }
        if (lowerName.endsWith(".xlsx")) {
            return readXlsx(input, headerConsumer, rowConsumer);
        }
        if (lowerName.endsWith(".xls")) {
            if (fileSize > properties.getMaxXlsFileBytes()) {
                throw new IllegalArgumentException("Excel .xls files must not exceed "
                        + properties.getMaxXlsFileBytes() + " bytes");
            }
            return readXls(input, headerConsumer, rowConsumer);
        }
        throw new IllegalArgumentException("Only CSV, XLS and XLSX files are supported");
    }

    private ReadSummary readCsv(InputStream input, Consumer<List<String>> headerConsumer,
                                Consumer<DataRow> rowConsumer) {
        try (CSVReader reader = new CSVReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            String[] headerRow = reader.readNext();
            if (headerRow == null) {
                return emptySummary();
            }
            List<String> headers = validateHeaders(headerRow);
            headerConsumer.accept(headers);
            ScanState scan = new ScanState(properties, headers, rowConsumer);
            int rowNumber = 1;
            String[] values;
            while ((values = reader.readNext()) != null) {
                rowNumber++;
                if (!scan.accept(rowNumber, toMap(headers, values))) {
                    scan.markPossibleOmittedData();
                    break;
                }
            }
            return scan.summary();
        } catch (IOException | com.opencsv.exceptions.CsvValidationException e) {
            throw new IllegalArgumentException("The CSV file could not be read", e);
        }
    }

    private ReadSummary readXls(InputStream input, Consumer<List<String>> headerConsumer,
                                Consumer<DataRow> rowConsumer) {
        try (Workbook workbook = WorkbookFactory.create(input)) {
            Sheet sheet = workbook.getSheetAt(0);
            Row headerRow = sheet.getRow(0);
            if (headerRow == null) {
                return emptySummary();
            }
            DataFormatter formatter = new IsoDateDataFormatter();
            List<String> headers = readHeaders(headerRow, formatter);
            headerConsumer.accept(headers);
            ScanState scan = new ScanState(properties, headers, rowConsumer);
            int lastRow = sheet.getLastRowNum();
            for (int index = 1; index <= lastRow; index++) {
                Row row = sheet.getRow(index);
                if (row != null) {
                    for (int column = headers.size(); column < row.getLastCellNum(); column++) {
                        if (!formatter.formatCellValue(row.getCell(column)).isBlank()) {
                            throw new IllegalArgumentException(
                                    "A row contains more values than the header");
                        }
                    }
                }
                Map<String, String> values = new HashMap<>();
                for (int column = 0; column < headers.size(); column++) {
                    values.put(headers.get(column), row == null ? "" :
                            formatter.formatCellValue(row.getCell(column)));
                }
                if (!scan.accept(index + 1, values)) {
                    scan.markPossibleOmittedData();
                    break;
                }
            }
            return scan.summary();
        } catch (IOException e) {
            throw new IllegalArgumentException("The Excel .xls file could not be read", e);
        }
    }

    private ReadSummary readXlsx(InputStream input, Consumer<List<String>> headerConsumer,
                                 Consumer<DataRow> rowConsumer) {
        try (OPCPackage pkg = OPCPackage.open(input)) {
            XSSFReader xssfReader = new XSSFReader(pkg);
            StylesTable styles = xssfReader.getStylesTable();
            SharedStrings strings = new ReadOnlySharedStringsTable(pkg);
            XMLReader xmlReader = org.apache.poi.util.XMLHelper.newXMLReader();
            XlsxSheetHandler handler = new XlsxSheetHandler(headerConsumer, rowConsumer);
            xmlReader.setContentHandler(new XSSFSheetXMLHandler(styles, null, strings,
                    handler, new IsoDateDataFormatter(), false));
            XSSFReader.SheetIterator sheets = (XSSFReader.SheetIterator) xssfReader.getSheetsData();
            if (!sheets.hasNext()) {
                return emptySummary();
            }
            try (InputStream sheet = sheets.next()) {
                try {
                    xmlReader.parse(new org.xml.sax.InputSource(sheet));
                } catch (StopReadingException e) {
                    handler.scan.markPossibleOmittedData();
                } catch (SAXException e) {
                    if (!hasStopReadingCause(e)) {
                        throw e;
                    }
                    handler.scan.markPossibleOmittedData();
                }
            }
            return handler.scan.summary();
        } catch (IOException | SAXException | ParserConfigurationException |
                 org.apache.poi.openxml4j.exceptions.OpenXML4JException e) {
            throw new IllegalArgumentException("The Excel .xlsx file could not be read", e);
        }
    }

    private static ReadSummary emptySummary() {
        return new ReadSummary(List.of(), 0, 0, 0, false, false);
    }

    private static List<String> readHeaders(Row row, DataFormatter formatter) {
        int lastCell = Math.max(0, row.getLastCellNum());
        String[] headers = new String[lastCell];
        for (int i = 0; i < lastCell; i++) {
            headers[i] = formatter.formatCellValue(row.getCell(i));
        }
        return validateHeaders(headers);
    }

    private static List<String> validateHeaders(String[] values) {
        List<String> headers = new ArrayList<>(values.length);
        Set<String> unique = new HashSet<>();
        for (String value : values) {
            String header = value == null ? "" : value.replace("\uFEFF", "").strip();
            if (header.isEmpty() || !unique.add(header.toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException("Column names must be non-empty and unique");
            }
            headers.add(header);
        }
        return List.copyOf(headers);
    }

    private static Map<String, String> toMap(List<String> headers, String[] values) {
        Map<String, String> row = new HashMap<>();
        for (int i = 0; i < headers.size(); i++) {
            row.put(headers.get(i), i < values.length && values[i] != null ? values[i] : "");
        }
        for (int i = headers.size(); i < values.length; i++) {
            if (values[i] != null && !values[i].isBlank()) {
                throw new IllegalArgumentException("A row contains more values than the header");
            }
        }
        return row;
    }

    private static int columnIndex(String cellReference) {
        Matcher matcher = CELL_REFERENCE.matcher(cellReference);
        if (!matcher.find()) {
            throw new IllegalArgumentException("Excel cell reference is invalid");
        }
        int index = 0;
        for (char character : matcher.group(1).toCharArray()) {
            index = index * 26 + character - 'A' + 1;
        }
        return index - 1;
    }

    private static boolean hasStopReadingCause(Throwable error) {
        for (Throwable cause = error; cause != null && cause != cause.getCause(); cause = cause.getCause()) {
            if (cause instanceof StopReadingException) {
                return true;
            }
        }
        return false;
    }

    private static final class ScanState {
        private final UserImportProperties properties;
        private List<String> headers;
        private final Consumer<DataRow> rowConsumer;
        private int dataRows;
        private int scannedRows;
        private int blankRows;
        private int tailRows;
        private int lastReadRow;
        private boolean stoppedAtBlankTail;
        private boolean possibleOmittedData;

        private ScanState(UserImportProperties properties, List<String> headers,
                          Consumer<DataRow> rowConsumer) {
            this.properties = properties;
            this.headers = headers;
            this.rowConsumer = rowConsumer;
        }

        private boolean accept(int rowNumber, Map<String, String> values) {
            if (scannedRows >= properties.getMaxScannedRows()) {
                throw new IllegalArgumentException("The file exceeds the maximum of "
                        + properties.getMaxScannedRows() + " scanned rows");
            }
            scannedRows++;
            lastReadRow = rowNumber;
            if (values.values().stream().allMatch(value -> value == null || value.isBlank())) {
                if (!stoppedAtBlankTail) {
                    blankRows++;
                    if (blankRows >= properties.getBlankRowsToStop()) {
                        stoppedAtBlankTail = true;
                    }
                    return true;
                }
                tailRows++;
                return tailRows < properties.getTailRowsToScan();
            }
            if (stoppedAtBlankTail) {
                possibleOmittedData = true;
                tailRows++;
                return tailRows < properties.getTailRowsToScan();
            }
            blankRows = 0;
            dataRows++;
            if (dataRows > properties.getMaxDataRows()) {
                throw new IllegalArgumentException("The file exceeds the maximum of "
                        + properties.getMaxDataRows() + " data rows");
            }
            rowConsumer.accept(new DataRow(rowNumber, values));
            return true;
        }

        private void markPossibleOmittedData() {
            possibleOmittedData = true;
        }

        private ReadSummary summary() {
            return new ReadSummary(headers, dataRows, scannedRows, lastReadRow,
                    stoppedAtBlankTail, possibleOmittedData);
        }
    }

    private final class XlsxSheetHandler implements XSSFSheetXMLHandler.SheetContentsHandler {
        private final ScanState scan;
        private final Consumer<List<String>> headerConsumer;
        private int previousRow = -1;
        private int currentRow;
        private int maxColumn;
        private Map<Integer, String> cells;

        private XlsxSheetHandler(Consumer<List<String>> headerConsumer,
                                 Consumer<DataRow> rowConsumer) {
            this.scan = new ScanState(properties, List.of(), rowConsumer);
            this.headerConsumer = headerConsumer;
        }

        @Override
        public void startRow(int rowNum) {
            for (int missing = previousRow + 1; missing < rowNum; missing++) {
                if (missing > 0 && !scan.accept(missing + 1, Map.of())) {
                    throw new StopReadingException();
                }
            }
            currentRow = rowNum;
            maxColumn = -1;
            cells = new HashMap<>();
        }

        @Override
        public void endRow(int rowNum) {
            previousRow = rowNum;
            if (rowNum == 0) {
                String[] headerCells = new String[maxColumn + 1];
                for (int i = 0; i < headerCells.length; i++) {
                    headerCells[i] = cells.getOrDefault(i, "");
                }
                List<String> headers = validateHeaders(headerCells);
                replaceHeaders(headers);
                headerConsumer.accept(headers);
                return;
            }
            Map<String, String> values = new HashMap<>();
            for (int i = 0; i < scan.headers.size(); i++) {
                values.put(scan.headers.get(i), cells.getOrDefault(i, ""));
            }
            for (Map.Entry<Integer, String> cell : cells.entrySet()) {
                if (cell.getKey() >= scan.headers.size() && !cell.getValue().isBlank()) {
                    throw new IllegalArgumentException("A row contains more values than the header");
                }
            }
            if (!scan.accept(rowNum + 1, values)) {
                throw new StopReadingException();
            }
        }

        private void replaceHeaders(List<String> headers) {
            scan.headers = headers;
        }

        @Override
        public void cell(String cellReference, String formattedValue, XSSFComment comment) {
            int column = columnIndex(cellReference);
            cells.put(column, formattedValue == null ? "" : formattedValue);
            maxColumn = Math.max(maxColumn, column);
        }
    }

    private static final class IsoDateDataFormatter extends DataFormatter {
        private IsoDateDataFormatter() {
            super(Locale.ROOT);
        }

        @Override
        public String formatRawCellContents(double value, int formatIndex, String formatString,
                                            boolean use1904Windowing) {
            if (DateUtil.isADateFormat(formatIndex, formatString)) {
                return DateUtil.getLocalDateTime(value, use1904Windowing).toLocalDate().toString();
            }
            return super.formatRawCellContents(value, formatIndex, formatString, use1904Windowing);
        }
    }

    private static final class StopReadingException extends RuntimeException {
    }
}
