package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.Metric;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.MetricGroup;
import com.itextpdf.io.font.PdfEncodings;
import com.itextpdf.io.image.ImageDataFactory;
import com.itextpdf.kernel.colors.Color;
import com.itextpdf.kernel.colors.DeviceRgb;
import com.itextpdf.kernel.font.PdfFont;
import com.itextpdf.kernel.font.PdfFontFactory;
import com.itextpdf.kernel.geom.PageSize;
import com.itextpdf.kernel.pdf.PdfDocument;
import com.itextpdf.kernel.pdf.PdfWriter;
import com.itextpdf.layout.Document;
import com.itextpdf.layout.borders.Border;
import com.itextpdf.layout.borders.SolidBorder;
import com.itextpdf.layout.element.AreaBreak;
import com.itextpdf.layout.element.Cell;
import com.itextpdf.layout.element.Image;
import com.itextpdf.layout.element.Paragraph;
import com.itextpdf.layout.element.Table;
import com.itextpdf.layout.properties.AreaBreakType;
import com.itextpdf.layout.properties.TextAlignment;
import com.itextpdf.layout.properties.UnitValue;
import com.itextpdf.layout.properties.VerticalAlignment;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/** A4 landscape PDF: page 1 is the chart dashboard, the following pages hold the detail tables. */
class GitReportPdfRenderer {
    private static final DateTimeFormatter TIMESTAMP = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm z", Locale.ENGLISH)
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final Color ACCENT = new DeviceRgb(67, 56, 202);
    private static final Color TEXT_PRIMARY = new DeviceRgb(0x19, 0x19, 0x19);
    private static final Color TEXT_SECONDARY = new DeviceRgb(0x66, 0x66, 0x66);
    private static final Color MUTED_ROW = new DeviceRgb(0x9c, 0x9c, 0x9c);
    private static final Color HEADER_FILL = new DeviceRgb(224, 231, 255);
    private static final Color TILE_FILL = new DeviceRgb(0xf5, 0xf6, 0xfa);
    private static final Color RULE = new DeviceRgb(0xe2, 0xe4, 0xec);
    private static final Color PASS_RATE = new DeviceRgb(5, 150, 105);
    private static final Color VIOLATIONS = new DeviceRgb(225, 29, 72);
    /** Chart sizes in points: content width is 778pt, split into three columns. */
    private static final int CHART_HEIGHT = 158;
    private static final int NARROW_CHART = 244;
    private static final int WIDE_CHART = 508;

    private final GitReportChartRenderer charts;

    GitReportPdfRenderer(GitReportChartRenderer charts) {
        this.charts = charts;
    }

    byte[] render(GitReportModel model) throws IOException {
        try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            PdfDocument pdf = new PdfDocument(new PdfWriter(output));
            try (Document document = new Document(pdf, PageSize.A4.rotate())) {
                document.setMargins(24, 32, 20, 32);
                document.setFont(font());
                document.setFontColor(TEXT_PRIMARY);
                dashboard(document, model);
                document.add(new AreaBreak(AreaBreakType.NEXT_PAGE));
                details(document, model);
            }
            return output.toByteArray();
        }
    }

    private void dashboard(Document document, GitReportModel model) throws IOException {
        document.add(new Paragraph(model.title()).setFontSize(18).setBold().setFontColor(ACCENT)
                .setMarginBottom(0));
        String scope = model.scope().stream().map(metric -> metric.name() + ": " + text(metric.value()))
                .collect(Collectors.joining("   ·   "));
        document.add(new Paragraph("Generated " + TIMESTAMP.format(model.generatedAt())
                + (scope.isEmpty() ? "" : "   ·   " + scope))
                .setFontSize(8).setFontColor(TEXT_SECONDARY).setMarginTop(0).setMarginBottom(8));

        Table tiles = new Table(UnitValue.createPercentArray(model.kpis().size())).useAllAvailableWidth();
        for (Metric kpi : model.kpis()) {
            tiles.addCell(new Cell().setBorder(Border.NO_BORDER).setPadding(3)
                    .add(new Table(1).useAllAvailableWidth().addCell(new Cell()
                            .setBorder(Border.NO_BORDER).setBackgroundColor(TILE_FILL)
                            .setPaddingTop(5).setPaddingBottom(5).setPaddingLeft(10)
                            .add(new Paragraph(kpi.name()).setFontSize(8).setFontColor(TEXT_SECONDARY)
                                    .setMargin(0))
                            .add(new Paragraph(text(kpi.value())).setFontSize(17).setBold().setMargin(0)))));
        }
        document.add(tiles.setMarginBottom(6));

        var git = model.git();
        var tasks = model.tasks();
        Table grid = new Table(UnitValue.createPercentArray(new float[]{1, 1, 1})).useAllAvailableWidth();
        grid.addCell(chartCell("Commit trend", charts.commitTrend(model.trend(), WIDE_CHART, CHART_HEIGHT), 2));
        grid.addCell(chartCell("Pull request outcome", charts.donut(
                List.of("Merged", "Still open", "Closed without merge"),
                List.of(git.mergedPullRequests(), git.openPullRequests(), git.closedWithoutMergePullRequests()),
                List.of(GitReportChartRenderer.SERIES_1, GitReportChartRenderer.SERIES_2, GitReportChartRenderer.NEUTRAL),
                "PRs", NARROW_CHART, CHART_HEIGHT), 1));
        long committers = model.developers().stream().filter(row -> row.commits() + row.mergeCommits() > 0).count();
        grid.addCell(chartCell(committers > GitReportChartRenderer.MAX_DEVELOPERS
                        ? "Commits by developer (top " + GitReportChartRenderer.MAX_DEVELOPERS + " of " + committers + ")"
                        : "Commits by developer",
                charts.developerContributions(model.developers(), NARROW_CHART, CHART_HEIGHT), 1));
        grid.addCell(chartCell("Task status", charts.donut(
                List.of("To do", "In progress", "In review", "Done"),
                List.of(tasks.todo(), tasks.inProgress(), tasks.review(), tasks.done()),
                List.of(GitReportChartRenderer.NEUTRAL, GitReportChartRenderer.SERIES_1,
                        GitReportChartRenderer.SERIES_4, GitReportChartRenderer.SERIES_3),
                "tasks", NARROW_CHART, CHART_HEIGHT), 1));
        grid.addCell(chartCell("Task traceability", charts.traceability(model, NARROW_CHART, CHART_HEIGHT), 1));
        document.add(grid);
    }

    private static Cell chartCell(String title, byte[] png, int colspan) {
        return new Cell(1, colspan).setBorder(Border.NO_BORDER).setPadding(4)
                .add(new Paragraph(title).setFontSize(10).setBold().setMarginBottom(2))
                .add(new Image(ImageDataFactory.create(png)).setAutoScaleWidth(true));
    }

    private void details(Document document, GitReportModel model) {
        document.add(sectionTitle("Developer activity"));
        Table developers = new Table(UnitValue.createPercentArray(new float[]{4, 1.1f, 1.3f, 1.6f, 1.4f, 1.5f, 1.2f, 1.2f, 1.1f, 2.2f}))
                .useAllAvailableWidth();
        header(developers, List.of("Developer", "Commits", "Merge commits", "Total commits", "Violating commits", "Commit pass rate", "PRs opened",
                "PRs merged", "Active days", "Last activity"));
        if (model.developers().isEmpty()) {
            developers.addCell(new Cell(1, 10).add(new Paragraph("No member or contributor activity for these filters.")
                    .setFontSize(8).setFontColor(TEXT_SECONDARY)).setBorder(Border.NO_BORDER));
        }
        for (var row : model.developers()) {
            Color ink = row.noActivity() ? MUTED_ROW : TEXT_PRIMARY;
            String login = row.login() == null ? "" : "  @" + row.login();
            developers.addCell(bodyCell(GitReportModel.developerLabel(row) + login, ink, TextAlignment.LEFT));
            developers.addCell(bodyCell(row.commits(), ink, TextAlignment.RIGHT));
            developers.addCell(bodyCell(row.mergeCommits(), ink, TextAlignment.RIGHT));
            Cell total = bodyCell(GitReportModel.totalCommits(row), ink, TextAlignment.RIGHT);
            developers.addCell(row.noActivity() ? total : total.setBold());
            developers.addCell(bodyCell(row.violatingCommits(), VIOLATIONS, TextAlignment.RIGHT).setBold());
            developers.addCell(bodyCell(row.commitPassRate() == null ? "—" : String.format(Locale.ROOT, "%.2f%%", row.commitPassRate()),
                    row.commitPassRate() == null ? MUTED_ROW : PASS_RATE, TextAlignment.RIGHT).setBold());
            developers.addCell(bodyCell(row.pullRequests(), ink, TextAlignment.RIGHT));
            developers.addCell(bodyCell(row.mergedPullRequests(), ink, TextAlignment.RIGHT));
            developers.addCell(bodyCell(row.activeDays(), ink, TextAlignment.RIGHT));
            developers.addCell(bodyCell(row.lastActiveAt() == null ? "—" : TIMESTAMP.format(row.lastActiveAt()),
                    ink, TextAlignment.LEFT));
        }
        document.add(developers);
        document.add(new Paragraph(GitReportModel.COUNTING_NOTE + " Greyed rows had no activity in the range.")
                .setFontSize(7.5f).setFontColor(TEXT_SECONDARY).setMarginTop(4));

        document.add(sectionTitle("Detailed metrics"));
        Table groups = new Table(UnitValue.createPercentArray(model.groups().size() + 1)).useAllAvailableWidth();
        groups.addCell(groupCell("Report scope", model.scope()));
        for (MetricGroup group : model.groups()) groups.addCell(groupCell(group.title(), group.metrics()));
        document.add(groups);
    }

    private static Cell groupCell(String title, List<Metric> metrics) {
        Table table = new Table(UnitValue.createPercentArray(new float[]{3, 2})).useAllAvailableWidth();
        table.addHeaderCell(new Cell(1, 2).add(new Paragraph(title).setBold().setFontSize(9))
                .setBackgroundColor(HEADER_FILL).setBorder(Border.NO_BORDER).setPadding(4));
        for (Metric metric : metrics) {
            table.addCell(new Cell().add(new Paragraph(metric.name()).setFontSize(8)).setBorder(Border.NO_BORDER)
                    .setBorderBottom(new SolidBorder(RULE, 0.5f)).setPadding(3));
            table.addCell(new Cell().add(new Paragraph(text(metric.value())).setFontSize(8).setBold())
                    .setTextAlignment(TextAlignment.RIGHT).setBorder(Border.NO_BORDER)
                    .setBorderBottom(new SolidBorder(RULE, 0.5f)).setPadding(3));
        }
        return new Cell().add(table).setBorder(Border.NO_BORDER).setPaddingRight(8)
                .setVerticalAlignment(VerticalAlignment.TOP);
    }

    private static Paragraph sectionTitle(String title) {
        return new Paragraph(title).setFontSize(12).setBold().setMarginTop(10).setMarginBottom(4);
    }

    private static void header(Table table, List<String> labels) {
        for (int index = 0; index < labels.size(); index++) {
            table.addHeaderCell(new Cell().add(new Paragraph(labels.get(index)).setBold().setFontSize(8.5f))
                    .setBackgroundColor(HEADER_FILL).setBorder(Border.NO_BORDER).setPadding(4)
                    .setTextAlignment(index == 0 || index == labels.size() - 1 ? TextAlignment.LEFT : TextAlignment.RIGHT));
        }
    }

    private static Cell bodyCell(Object value, Color ink, TextAlignment alignment) {
        return new Cell().add(new Paragraph(text(value)).setFontSize(8).setFontColor(ink))
                .setTextAlignment(alignment).setBorder(Border.NO_BORDER)
                .setBorderBottom(new SolidBorder(RULE, 0.5f)).setPadding(3);
    }

    private static String text(Object value) {
        return value == null ? "" : value.toString();
    }

    private PdfFont font() throws IOException {
        for (String resourcePath : List.of("/fonts/NotoSans.ttf", "/fonts/DejaVuSans.ttf")) {
            try (var stream = getClass().getResourceAsStream(resourcePath)) {
                if (stream != null) return PdfFontFactory.createFont(stream.readAllBytes(), PdfEncodings.IDENTITY_H);
            }
        }
        for (String fontPath : List.of(
                "C:/Windows/Fonts/arial.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
                "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf")) {
            Path path = Path.of(fontPath);
            if (Files.isRegularFile(path)) {
                return PdfFontFactory.createFont(Files.readAllBytes(path), PdfEncodings.IDENTITY_H);
            }
        }
        return PdfFontFactory.createFont(com.itextpdf.io.font.constants.StandardFonts.HELVETICA);
    }
}
