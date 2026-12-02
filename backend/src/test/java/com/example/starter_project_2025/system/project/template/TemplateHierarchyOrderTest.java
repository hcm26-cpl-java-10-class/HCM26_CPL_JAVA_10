package com.example.starter_project_2025.system.project.template;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.starter_project_2025.system.project.template.service.TemplateHierarchyOrder;
import java.util.List;
import org.junit.jupiter.api.Test;

class TemplateHierarchyOrderTest {
    private record Row(Long id, Long parent, String version) { }

    @Test
    void mastersPrecedeTheirChildrenWhileMastersAndSiblingsKeepTheirRequestedOrder() {
        var rows = List.of(new Row(13L, 1L, "v1"), new Row(21L, 2L, "v1"),
                new Row(12L, 1L, "v1"), new Row(2L, null, "v1"), new Row(1L, null, "v1"));
        assertThat(TemplateHierarchyOrder.parentsFirst(rows, Row::id, Row::parent)).extracting(Row::id)
                .containsExactly(2L, 21L, 1L, 13L, 12L);
    }

    @Test
    void keepsAllVersionsAndNestedModulesWithoutDuplicatingRows() {
        var rows = List.of(new Row(3L, 2L, "v1"), new Row(2L, 1L, "v2"),
                new Row(1L, null, "v2"), new Row(2L, 1L, "v1"), new Row(1L, null, "v1"));
        assertThat(TemplateHierarchyOrder.parentsFirst(rows, Row::id, Row::parent))
                .containsExactly(rows.get(2), rows.get(4), rows.get(1), rows.get(3), rows.get(0));
    }

    @Test
    void retainsFilteredModulesWhoseParentsAreAbsentAndDoesNotDropLegacyCycles() {
        var rows = List.of(new Row(3L, 9L, "v1"), new Row(5L, 6L, "v1"), new Row(6L, 5L, "v1"));
        assertThat(TemplateHierarchyOrder.parentsFirst(rows, Row::id, Row::parent)).containsExactlyElementsOf(rows);
    }
}
