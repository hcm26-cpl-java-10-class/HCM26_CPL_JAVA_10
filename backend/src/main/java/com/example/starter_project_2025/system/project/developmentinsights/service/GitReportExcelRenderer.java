package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.Metric;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.MetricGroup;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xddf.usermodel.XDDFColor;
import org.apache.poi.xddf.usermodel.XDDFSolidFillProperties;
import org.apache.poi.xddf.usermodel.chart.AxisCrosses;
import org.apache.poi.xddf.usermodel.chart.AxisOrientation;
import org.apache.poi.xddf.usermodel.chart.AxisPosition;
import org.apache.poi.xddf.usermodel.chart.BarDirection;
import org.apache.poi.xddf.usermodel.chart.BarGrouping;
import org.apache.poi.xddf.usermodel.chart.ChartTypes;
import org.apache.poi.xddf.usermodel.chart.LegendPosition;
import org.apache.poi.xddf.usermodel.chart.XDDFBarChartData;
import org.apache.poi.xddf.usermodel.chart.XDDFCategoryAxis;
import org.apache.poi.xddf.usermodel.chart.XDDFChartData;
import org.apache.poi.xddf.usermodel.chart.XDDFDataSource;
import org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory;
import org.apache.poi.xddf.usermodel.chart.XDDFDoughnutChartData;
import org.apache.poi.xddf.usermodel.chart.XDDFNumericalDataSource;
import org.apache.poi.xddf.usermodel.chart.XDDFValueAxis;
import org.apache.poi.xssf.usermodel.XSSFChart;
import org.apache.poi.xssf.usermodel.XSSFDrawing;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/**
 * Excel workbook with a native-chart dashboard. Charts reference the "Chart Data" sheet, so they stay
 * editable and follow any change a reader makes to the numbers.
 */
class GitReportExcelRenderer {
    static final String DASHBOARD = "Dashboard";
    static final String OVERVIEW = "Development Report";
    static final String DEVELOPERS = "Developer Activity";
    static final String CHART_DATA = "Chart Data";
    private static final DateTimeFormatter TIMESTAMP = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm z", Locale.ENGLISH)
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    byte[] render(GitReportModel model) throws IOException {
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Styles styles = new Styles(workbook);
            XSSFSheet dashboard = workbook.createSheet(DASHBOARD);
            overview(workbook.createSheet(OVERVIEW), model, styles);
            developers(workbook.createSheet(DEVELOPERS), model, styles);
            ChartRanges ranges = chartData(workbook.createSheet(CHART_DATA), model, styles);
            dashboard(dashboard, model, styles, ranges);
            workbook.setActiveSheet(0);
            workbook.write(output);
            return output.toByteArray();
        }
    }

    private void dashboard(XSSFSheet sheet, GitReportModel model, Styles styles, ChartRanges ranges) {
        text(sheet, 0, 0, model.title(), styles.title);
        String scope = model.scope().stream().map(metric -> metric.name() + ": " + metric.value())
                .collect(Collectors.joining("   ·   "));
        text(sheet, 1, 0, "Generated " + TIMESTAMP.format(model.generatedAt())
                + (scope.isEmpty() ? "" : "   ·   " + scope), styles.muted);
        Row labels = sheet.createRow(3);
        Row values = sheet.createRow(4);
        values.setHeightInPoints(28);
        for (int index = 0; index < model.kpis().size(); index++) {
            Metric kpi = model.kpis().get(index);
            int column = index * 3;
            labels.createCell(column).setCellValue(kpi.name());
            labels.getCell(column).setCellStyle(styles.tileLabel);
            setValue(values.createCell(column), kpi.value());
            values.getCell(column).setCellStyle(styles.tileValue);
        }
        text(sheet, 5, 0, GitReportModel.COUNTING_NOTE, styles.muted);

        XSSFDrawing drawing = sheet.createDrawingPatriarch();
        barChart(drawing, anchor(drawing, 0, 7, 10, 26), "Commit trend", BarDirection.COL, BarGrouping.STACKED,
                ranges.trend(), false);
        doughnut(drawing, anchor(drawing, 10, 7, 16, 26), "Pull request outcome", ranges.pullRequests(),
                List.of(GitReportChartRenderer.SERIES_1, GitReportChartRenderer.SERIES_2, GitReportChartRenderer.NEUTRAL));
        barChart(drawing, anchor(drawing, 0, 27, 6, 47), "Commits by developer", BarDirection.BAR,
                BarGrouping.STACKED, ranges.developers(), true);
        doughnut(drawing, anchor(drawing, 6, 27, 11, 47), "Task status", ranges.tasks(),
                List.of(GitReportChartRenderer.NEUTRAL, GitReportChartRenderer.SERIES_1,
                        GitReportChartRenderer.SERIES_4, GitReportChartRenderer.SERIES_3));
        barChart(drawing, anchor(drawing, 11, 27, 16, 47), "Task traceability", BarDirection.BAR,
                BarGrouping.PERCENT_STACKED, ranges.traceability(), true);
    }

    private void overview(Sheet sheet, GitReportModel model, Styles styles) {
        text(sheet, 0, 0, model.title(), styles.title);
        text(sheet, 1, 0, "Generated " + TIMESTAMP.format(model.generatedAt()), styles.muted);
        int rowNum = 3;
        List<MetricGroup> groups = new ArrayList<>();
        groups.add(new MetricGroup("Report scope", model.scope()));
        groups.addAll(model.groups());
        for (MetricGroup group : groups) {
            Row heading = sheet.createRow(rowNum++);
            heading.createCell(0).setCellValue(group.title());
            heading.createCell(1);
            heading.getCell(0).setCellStyle(styles.header);
            heading.getCell(1).setCellStyle(styles.header);
            for (Metric metric : group.metrics()) {
                Row row = sheet.createRow(rowNum++);
                row.createCell(0).setCellValue(metric.name());
                setValue(row.createCell(1), metric.value());
            }
            rowNum++;
        }
        text(sheet, rowNum, 0, GitReportModel.COUNTING_NOTE, styles.muted);
        sheet.setColumnWidth(0, 32 * 256);
        sheet.setColumnWidth(1, 28 * 256);
    }

    private void developers(Sheet sheet, GitReportModel model, Styles styles) {
        header(sheet.createRow(0), styles, List.of("Developer", "Login", "Commits", "Merge commits",
                "Total commits", "Violating commits", "Commit pass rate", "PRs opened", "PRs merged", "Active days", "Last activity"));
        int rowNum = 1;
        for (var developer : model.developers()) {
            Row row = sheet.createRow(rowNum++);
            row.createCell(0).setCellValue(GitReportModel.developerLabel(developer));
            row.createCell(1).setCellValue(developer.login() == null ? "" : developer.login());
            row.createCell(2).setCellValue(developer.commits());
            row.createCell(3).setCellValue(developer.mergeCommits());
            // A formula keeps the total right if a reader corrects either count in the sheet.
            row.createCell(4).setCellFormula("C" + rowNum + "+D" + rowNum);
            row.createCell(5).setCellValue(developer.violatingCommits());
            var passRate = row.createCell(6);
            if (developer.commitPassRate() == null) passRate.setCellValue("—");
            else passRate.setCellValue(developer.commitPassRate() / 100.0);
            row.createCell(7).setCellValue(developer.pullRequests());
            row.createCell(8).setCellValue(developer.mergedPullRequests());
            row.createCell(9).setCellValue(developer.activeDays());
            row.createCell(10).setCellValue(developer.lastActiveAt() == null ? ""
                    : TIMESTAMP.format(developer.lastActiveAt()));
            if (developer.noActivity()) row.forEach(cell -> cell.setCellStyle(styles.mutedRow));
            else row.getCell(4).setCellStyle(styles.bold);
            row.getCell(5).setCellStyle(styles.violations);
            passRate.setCellStyle(developer.commitPassRate() == null ? styles.muted : styles.passRate);
        }
        sheet.createFreezePane(0, 1);
        for (int column = 0; column < 11; column++) sheet.autoSizeColumn(column);
    }

    /** Writes each chart's source table side by side and returns the cell ranges the charts plot. */
    private ChartRanges chartData(XSSFSheet sheet, GitReportModel model, Styles styles) {
        List<List<Object>> trend = new ArrayList<>();
        for (var point : model.trend()) trend.add(List.of(point.label(), point.commits(), point.mergeCommits()));
        List<List<Object>> developers = new ArrayList<>();
        model.developers().stream()
                .filter(row -> row.commits() + row.mergeCommits() > 0)
                .sorted(GitReportModel.BY_TOTAL_COMMITS)
                .forEach(row -> developers.add(List.of(GitReportModel.developerLabel(row),
                        row.commits(), row.mergeCommits())));
        var git = model.git();
        var tasks = model.tasks();
        long commits = git.totalCommits() + git.mergeCommits();
        return new ChartRanges(
                block(sheet, styles, 0, List.of("Period", "Commits", "Merge commits"), trend),
                block(sheet, styles, 4, List.of("Developer", "Commits", "Merge commits"), developers),
                block(sheet, styles, 8, List.of("Pull request outcome", "PRs"), List.of(
                        List.of("Merged", git.mergedPullRequests()),
                        List.of("Still open", git.openPullRequests()),
                        List.of("Closed without merge", git.closedWithoutMergePullRequests()))),
                block(sheet, styles, 11, List.of("Task status", "Tasks"), List.of(
                        List.of("To do", tasks.todo()), List.of("In progress", tasks.inProgress()),
                        List.of("In review", tasks.review()), List.of("Done", tasks.done()))),
                block(sheet, styles, 14, List.of("Traceability", "Linked to Git", "Not linked"), List.of(
                        List.of("Tasks", model.tasksWithGitActivity(), model.trace().tasksWithoutGitActivity()),
                        List.of("Commits", model.linkedCommits(),
                                Math.min(commits, model.trace().unmappedCommits())))));
    }

    private static Block block(XSSFSheet sheet, Styles styles, int firstColumn, List<String> headers,
                               List<List<Object>> rows) {
        List<List<Object>> data = rows.isEmpty() ? List.of(noDataRow(headers.size())) : rows;
        Row header = row(sheet, 0);
        for (int index = 0; index < headers.size(); index++) {
            header.createCell(firstColumn + index).setCellValue(headers.get(index));
            header.getCell(firstColumn + index).setCellStyle(styles.header);
        }
        for (int rowIndex = 0; rowIndex < data.size(); rowIndex++) {
            Row row = row(sheet, rowIndex + 1);
            for (int index = 0; index < headers.size(); index++) {
                setValue(row.createCell(firstColumn + index), data.get(rowIndex).get(index));
            }
        }
        for (int index = 0; index < headers.size(); index++) sheet.autoSizeColumn(firstColumn + index);
        return new Block(sheet, firstColumn, headers.size() - 1, data.size());
    }

    private static List<Object> noDataRow(int width) {
        List<Object> row = new ArrayList<>();
        row.add("No data");
        for (int index = 1; index < width; index++) row.add(0L);
        return row;
    }

    private static void barChart(XSSFDrawing drawing, org.apache.poi.xssf.usermodel.XSSFClientAnchor anchor,
                                 String title, BarDirection direction, BarGrouping grouping, Block block,
                                 boolean topDown) {
        XSSFChart chart = drawing.createChart(anchor);
        chart.setTitleText(title);
        chart.setTitleOverlay(false);
        chart.getOrAddLegend().setPosition(LegendPosition.BOTTOM);
        XDDFCategoryAxis categories = chart.createCategoryAxis(
                direction == BarDirection.BAR ? AxisPosition.LEFT : AxisPosition.BOTTOM);
        XDDFValueAxis values = chart.createValueAxis(
                direction == BarDirection.BAR ? AxisPosition.BOTTOM : AxisPosition.LEFT);
        values.setCrosses(AxisCrosses.AUTO_ZERO);
        // Horizontal bars list the first row at the top, matching the order of the source table.
        if (topDown) categories.setOrientation(AxisOrientation.MAX_MIN);
        XDDFBarChartData data = (XDDFBarChartData) chart.createData(ChartTypes.BAR, categories, values);
        data.setBarDirection(direction);
        data.setBarGrouping(grouping);
        data.setVaryColors(false);
        List<Color> colors = grouping == BarGrouping.PERCENT_STACKED
                ? List.of(GitReportChartRenderer.SERIES_1, GitReportChartRenderer.NEUTRAL)
                : List.of(GitReportChartRenderer.SERIES_1, GitReportChartRenderer.SERIES_2);
        for (int series = 0; series < block.series(); series++) {
            XDDFChartData.Series added = data.addSeries(block.categories(), block.values(series));
            added.setTitle(null, new CellReference(block.sheet().getSheetName(), 0, block.firstColumn() + 1 + series,
                    true, true));
            added.setFillProperties(fill(colors.get(series % colors.size())));
        }
        chart.plot(data);
        // Stacked bars need overlap 100 or Excel draws the segments side by side.
        var bar = chart.getCTChart().getPlotArea().getBarChartArray(0);
        setVal(bar.isSetGapWidth() ? bar.getGapWidth() : bar.addNewGapWidth(), "60");
        setVal(bar.isSetOverlap() ? bar.getOverlap() : bar.addNewOverlap(), "100");
    }

    private static void doughnut(XSSFDrawing drawing, org.apache.poi.xssf.usermodel.XSSFClientAnchor anchor,
                                 String title, Block block, List<Color> colors) {
        XSSFChart chart = drawing.createChart(anchor);
        chart.setTitleText(title);
        chart.setTitleOverlay(false);
        chart.getOrAddLegend().setPosition(LegendPosition.RIGHT);
        XDDFDoughnutChartData data = (XDDFDoughnutChartData) chart.createData(ChartTypes.DOUGHNUT, null, null);
        data.setVaryColors(true);
        XDDFChartData.Series series = data.addSeries(block.categories(), block.values(0));
        series.setTitle(null, new CellReference(block.sheet().getSheetName(), 0, block.firstColumn() + 1, true, true));
        chart.plot(data);
        for (int point = 0; point < Math.min(block.rows(), colors.size()); point++) {
            series.getDataPoint(point).setFillProperties(fill(colors.get(point)));
        }
        var doughnut = chart.getCTChart().getPlotArea().getDoughnutChartArray(0);
        setVal(doughnut.isSetHoleSize() ? doughnut.getHoleSize() : doughnut.addNewHoleSize(), "55");
    }

    /**
     * Writes a chart {@code val} attribute as raw text. The typed setters for overlap, gap width and hole
     * size need union-type schemas that poi-ooxml-lite does not ship.
     */
    private static void setVal(org.apache.xmlbeans.XmlObject element, String value) {
        try (org.apache.xmlbeans.XmlCursor cursor = element.newCursor()) {
            cursor.setAttributeText(new javax.xml.namespace.QName("val"), value);
        }
    }

    private static XDDFSolidFillProperties fill(Color color) {
        return new XDDFSolidFillProperties(XDDFColor.from(
                new byte[]{(byte) color.getRed(), (byte) color.getGreen(), (byte) color.getBlue()}));
    }

    private static org.apache.poi.xssf.usermodel.XSSFClientAnchor anchor(XSSFDrawing drawing, int column1, int row1,
                                                                         int column2, int row2) {
        return drawing.createAnchor(0, 0, 0, 0, column1, row1, column2, row2);
    }

    private static Row row(Sheet sheet, int index) {
        Row row = sheet.getRow(index);
        return row == null ? sheet.createRow(index) : row;
    }

    private static void text(Sheet sheet, int rowIndex, int column, String value, CellStyle style) {
        var cell = row(sheet, rowIndex).createCell(column);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private static void header(Row row, Styles styles, List<String> labels) {
        for (int column = 0; column < labels.size(); column++) {
            var cell = row.createCell(column);
            cell.setCellValue(labels.get(column));
            cell.setCellStyle(styles.header);
        }
    }

    private static void setValue(org.apache.poi.ss.usermodel.Cell cell, Object value) {
        if (value instanceof Number number) cell.setCellValue(number.doubleValue());
        else if (value instanceof Boolean bool) cell.setCellValue(bool);
        else cell.setCellValue(value == null ? "" : value.toString());
    }

    private record Block(XSSFSheet sheet, int firstColumn, int series, int rows) {
        XDDFDataSource<String> categories() {
            return XDDFDataSourcesFactory.fromStringCellRange(sheet,
                    new CellRangeAddress(1, rows, firstColumn, firstColumn));
        }

        XDDFNumericalDataSource<Double> values(int seriesIndex) {
            int column = firstColumn + 1 + seriesIndex;
            return XDDFDataSourcesFactory.fromNumericCellRange(sheet, new CellRangeAddress(1, rows, column, column));
        }
    }

    private record ChartRanges(Block trend, Block developers, Block pullRequests, Block tasks, Block traceability) { }

    private static final class Styles {
        private final CellStyle title;
        private final CellStyle muted;
        private final CellStyle header;
        private final CellStyle tileLabel;
        private final CellStyle tileValue;
        private final CellStyle mutedRow;
        private final CellStyle bold;
        private final CellStyle violations;
        private final CellStyle passRate;

        private Styles(XSSFWorkbook workbook) {
            Font titleFont = workbook.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 16);
            titleFont.setColor(IndexedColors.INDIGO.getIndex());
            title = workbook.createCellStyle();
            title.setFont(titleFont);

            Font mutedFont = workbook.createFont();
            mutedFont.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
            mutedFont.setFontHeightInPoints((short) 9);
            muted = workbook.createCellStyle();
            muted.setFont(mutedFont);

            Font boldFont = workbook.createFont();
            boldFont.setBold(true);
            header = workbook.createCellStyle();
            header.setFillForegroundColor(IndexedColors.LIGHT_CORNFLOWER_BLUE.getIndex());
            header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            header.setFont(boldFont);
            bold = workbook.createCellStyle();
            bold.setFont(boldFont);

            Font red = workbook.createFont();
            red.setBold(true);
            red.setColor(IndexedColors.RED.getIndex());
            violations = workbook.createCellStyle();
            violations.setFont(red);
            Font green = workbook.createFont();
            green.setBold(true);
            green.setColor(IndexedColors.GREEN.getIndex());
            passRate = workbook.createCellStyle();
            passRate.setFont(green);
            passRate.setDataFormat(workbook.createDataFormat().getFormat("0.00%"));

            tileLabel = workbook.createCellStyle();
            tileLabel.setFont(mutedFont);
            tileLabel.setBorderTop(BorderStyle.THICK);
            tileLabel.setTopBorderColor(IndexedColors.CORNFLOWER_BLUE.getIndex());

            Font big = workbook.createFont();
            big.setBold(true);
            big.setFontHeightInPoints((short) 20);
            tileValue = workbook.createCellStyle();
            tileValue.setFont(big);
            tileValue.setAlignment(org.apache.poi.ss.usermodel.HorizontalAlignment.LEFT);

            Font grey = workbook.createFont();
            grey.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
            mutedRow = workbook.createCellStyle();
            mutedRow.setFont(grey);
        }
    }
}
