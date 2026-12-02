package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import org.jfree.chart.ChartUtils;
import org.jfree.chart.JFreeChart;
import org.jfree.chart.axis.CategoryAxis;
import org.jfree.chart.axis.CategoryLabelPositions;
import org.jfree.chart.axis.NumberAxis;
import org.jfree.chart.block.BlockBorder;
import org.jfree.chart.labels.StandardPieSectionLabelGenerator;
import org.jfree.chart.plot.CategoryPlot;
import org.jfree.chart.plot.PlotOrientation;
import org.jfree.chart.plot.RingPlot;
import org.jfree.chart.renderer.category.StackedBarRenderer;
import org.jfree.chart.renderer.category.StandardBarPainter;
import org.jfree.chart.title.LegendTitle;
import org.jfree.chart.ui.RectangleEdge;
import org.jfree.chart.ui.RectangleInsets;
import org.jfree.data.category.DefaultCategoryDataset;
import org.jfree.data.general.DefaultPieDataset;

/** Renders the overview charts of a development report as high-resolution PNG images. */
class GitReportChartRenderer {
    /** Categorical slots in fixed order (reference data-viz palette, light mode). */
    static final Color SERIES_1 = new Color(0x257de0);
    static final Color SERIES_2 = new Color(0xf47230);
    static final Color SERIES_3 = new Color(0x00b894);
    static final Color SERIES_4 = new Color(0xf2a600);
    static final Color NEUTRAL = new Color(0xc4c4c4);
    private static final Color TEXT_PRIMARY = new Color(0x191919);
    private static final Color TEXT_SECONDARY = new Color(0x666666);
    private static final Color GRID = new Color(0xe6e6e6);
    private static final int SCALE = 3;
    static final int MAX_DEVELOPERS = 8;

    private final Font baseFont = loadFont();

    byte[] commitTrend(List<GitActivityDtos.ActivityTrendPoint> trend, int width, int height) throws IOException {
        DefaultCategoryDataset dataset = new DefaultCategoryDataset();
        for (var point : trend) {
            dataset.addValue(point.commits(), "Commits", point.label());
            dataset.addValue(point.mergeCommits(), "Merge commits", point.label());
        }
        CategoryPlot plot = stackedBarPlot(dataset, PlotOrientation.VERTICAL, "No commits in this period");
        if (trend.size() > 14) plot.getDomainAxis().setCategoryLabelPositions(CategoryLabelPositions.UP_45);
        return png(chart(plot, true), width, height);
    }

    byte[] developerContributions(List<GitActivityDtos.DeveloperActivityRow> developers,
                                  int width, int height) throws IOException {
        DefaultCategoryDataset dataset = new DefaultCategoryDataset();
        developers.stream()
                .filter(row -> row.commits() + row.mergeCommits() > 0)
                .sorted(GitReportModel.BY_TOTAL_COMMITS)
                .limit(MAX_DEVELOPERS)
                .forEach(row -> {
                    String label = shorten(row.unmapped() ? "@" + (row.login() == null ? row.name() : row.login())
                            : row.name(), 22);
                    dataset.addValue(row.commits(), "Commits", label);
                    dataset.addValue(row.mergeCommits(), "Merge commits", label);
                });
        CategoryPlot plot = stackedBarPlot(dataset, PlotOrientation.HORIZONTAL, "No commits by developers");
        return png(chart(plot, true), width, height);
    }

    byte[] donut(List<String> labels, List<Long> values, List<Color> colors,
                 String centerLabel, int width, int height) throws IOException {
        DefaultPieDataset<String> dataset = new DefaultPieDataset<>();
        long total = 0;
        for (int index = 0; index < labels.size(); index++) {
            dataset.setValue(labels.get(index) + " (" + values.get(index) + ")", values.get(index));
            total += values.get(index);
        }
        RingPlot plot = new RingPlot(total == 0 ? new DefaultPieDataset<String>() : dataset);
        for (int index = 0; index < labels.size(); index++) {
            plot.setSectionPaint(labels.get(index) + " (" + values.get(index) + ")", colors.get(index));
        }
        plot.setSectionDepth(0.38);
        plot.setSeparatorsVisible(true);
        plot.setSeparatorPaint(Color.WHITE);
        plot.setSeparatorStroke(new BasicStroke(2f));
        plot.setSectionOutlinesVisible(false);
        plot.setShadowPaint(null);
        plot.setLabelGenerator(null);
        plot.setIgnoreZeroValues(true);
        plot.setBackgroundPaint(Color.WHITE);
        plot.setOutlineVisible(false);
        plot.setInteriorGap(0.04);
        plot.setCenterTextMode(org.jfree.chart.plot.CenterTextMode.FIXED);
        plot.setCenterText(total + " " + centerLabel);
        plot.setCenterTextFont(baseFont.deriveFont(Font.BOLD, 11f));
        plot.setCenterTextColor(TEXT_PRIMARY);
        plot.setLegendLabelGenerator(new StandardPieSectionLabelGenerator("{0}"));
        plot.setNoDataMessage("No data");
        plot.setNoDataMessageFont(baseFont.deriveFont(10f));
        plot.setNoDataMessagePaint(TEXT_SECONDARY);
        JFreeChart chart = chart(plot, true);
        chart.getLegend().setPosition(RectangleEdge.RIGHT);
        return png(chart, width, height);
    }

    /** 100% bars comparing linked vs. unlinked tasks and commits. */
    byte[] traceability(GitReportModel model, int width, int height) throws IOException {
        DefaultCategoryDataset dataset = new DefaultCategoryDataset();
        long commits = model.git().totalCommits() + model.git().mergeCommits();
        if (model.tasks().total() > 0) {
            dataset.addValue(model.tasksWithGitActivity(), "Linked to Git", "Tasks (" + model.tasks().total() + ")");
            dataset.addValue(model.trace().tasksWithoutGitActivity(), "Not linked", "Tasks (" + model.tasks().total() + ")");
        }
        if (commits > 0) {
            dataset.addValue(model.linkedCommits(), "Linked to Git", "Commits (" + commits + ")");
            dataset.addValue(Math.min(commits, model.trace().unmappedCommits()), "Not linked", "Commits (" + commits + ")");
        }
        CategoryPlot plot = stackedBarPlot(dataset, PlotOrientation.HORIZONTAL, "No tasks or commits");
        StackedBarRenderer renderer = (StackedBarRenderer) plot.getRenderer();
        renderer.setRenderAsPercentages(true);
        renderer.setSeriesPaint(0, SERIES_1);
        renderer.setSeriesPaint(1, NEUTRAL);
        renderer.setMaximumBarWidth(0.28);
        NumberAxis range = (NumberAxis) plot.getRangeAxis();
        range.setRange(0, 1);
        range.setNumberFormatOverride(java.text.NumberFormat.getPercentInstance(java.util.Locale.ENGLISH));
        range.setStandardTickUnits(NumberAxis.createStandardTickUnits());
        return png(chart(plot, true), width, height);
    }

    private CategoryPlot stackedBarPlot(DefaultCategoryDataset dataset, PlotOrientation orientation,
                                        String emptyMessage) {
        CategoryAxis domain = new CategoryAxis();
        domain.setTickLabelFont(baseFont.deriveFont(8f));
        domain.setTickLabelPaint(TEXT_SECONDARY);
        domain.setAxisLineVisible(false);
        domain.setTickMarksVisible(false);
        domain.setCategoryMargin(0.25);
        domain.setLowerMargin(0.02);
        domain.setUpperMargin(0.02);
        domain.setMaximumCategoryLabelWidthRatio(orientation == PlotOrientation.HORIZONTAL ? 0.45f : 1f);
        NumberAxis range = new NumberAxis();
        range.setTickLabelFont(baseFont.deriveFont(8f));
        range.setTickLabelPaint(TEXT_SECONDARY);
        range.setAxisLineVisible(false);
        range.setTickMarksVisible(false);
        range.setStandardTickUnits(NumberAxis.createIntegerTickUnits());
        StackedBarRenderer renderer = new StackedBarRenderer();
        renderer.setBarPainter(new StandardBarPainter());
        renderer.setShadowVisible(false);
        renderer.setDrawBarOutline(true);
        renderer.setDefaultOutlinePaint(Color.WHITE);
        renderer.setDefaultOutlineStroke(new BasicStroke(1f));
        renderer.setSeriesPaint(0, SERIES_1);
        renderer.setSeriesPaint(1, SERIES_2);
        renderer.setMaximumBarWidth(0.12);
        CategoryPlot plot = new CategoryPlot(dataset, domain, range, renderer);
        plot.setOrientation(orientation);
        plot.setBackgroundPaint(Color.WHITE);
        plot.setOutlineVisible(false);
        plot.setRangeGridlinePaint(GRID);
        plot.setRangeGridlineStroke(new BasicStroke(0.6f));
        plot.setDomainGridlinesVisible(false);
        plot.setAxisOffset(RectangleInsets.ZERO_INSETS);
        plot.setNoDataMessage(emptyMessage);
        plot.setNoDataMessageFont(baseFont.deriveFont(10f));
        plot.setNoDataMessagePaint(TEXT_SECONDARY);
        return plot;
    }

    private JFreeChart chart(org.jfree.chart.plot.Plot plot, boolean legend) {
        JFreeChart chart = new JFreeChart(null, baseFont, plot, legend);
        chart.setBackgroundPaint(Color.WHITE);
        chart.setPadding(new RectangleInsets(2, 2, 2, 2));
        chart.setAntiAlias(true);
        chart.setTextAntiAlias(true);
        LegendTitle title = chart.getLegend();
        if (title != null) {
            title.setItemFont(baseFont.deriveFont(8f));
            title.setItemPaint(TEXT_PRIMARY);
            title.setFrame(BlockBorder.NONE);
            title.setBackgroundPaint(Color.WHITE);
            title.setPosition(RectangleEdge.BOTTOM);
        }
        return chart;
    }

    private static byte[] png(JFreeChart chart, int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width * SCALE, height * SCALE, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            graphics.scale(SCALE, SCALE);
            chart.draw(graphics, new Rectangle2D.Double(0, 0, width, height));
        } finally {
            graphics.dispose();
        }
        return ChartUtils.encodeAsPNG(image);
    }

    private static String shorten(String value, int max) {
        if (value == null) return "";
        return value.length() <= max ? value : value.substring(0, max - 1) + "…";
    }

    /** Bundled Noto Sans keeps Vietnamese names readable regardless of the server's installed fonts. */
    private Font loadFont() {
        try (InputStream stream = getClass().getResourceAsStream("/fonts/NotoSans.ttf")) {
            if (stream != null) return Font.createFont(Font.TRUETYPE_FONT, stream).deriveFont(9f);
        } catch (IOException | java.awt.FontFormatException ignored) {
            // fall back to the JVM logical font below
        }
        return new Font(Font.SANS_SERIF, Font.PLAIN, 9);
    }
}
