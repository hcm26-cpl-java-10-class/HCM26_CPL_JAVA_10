package com.example.starter_project_2025.system.project.template.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/** Keeps the requested order among siblings, then places each parent's rows before its descendants. */
public final class TemplateHierarchyOrder {
    private TemplateHierarchyOrder() { }

    public static <T> List<T> parentsFirst(List<T> sorted, Function<T, Long> id, Function<T, Long> parentId) {
        Map<Long, List<T>> rows = new LinkedHashMap<>();
        Map<Long, Set<Long>> children = new LinkedHashMap<>();
        for (T row : sorted) {
            rows.computeIfAbsent(id.apply(row), ignored -> new ArrayList<>()).add(row);
            children.computeIfAbsent(parentId.apply(row), ignored -> new LinkedHashSet<>()).add(id.apply(row));
        }
        List<T> ordered = new ArrayList<>(sorted.size());
        Set<Long> visited = new HashSet<>();
        for (var entry : rows.entrySet()) {
            Long parent = parentId.apply(entry.getValue().getFirst());
            // A search/filter may exclude a parent. Keep those matching modules and their original parent ID.
            if (parent == null || !rows.containsKey(parent)) append(entry.getKey(), rows, children, visited, ordered);
        }
        // Retain every readable row even when legacy data contains a cyclic relationship.
        rows.keySet().forEach(key -> append(key, rows, children, visited, ordered));
        return ordered;
    }

    private static <T> void append(Long id, Map<Long, List<T>> rows, Map<Long, Set<Long>> children,
            Set<Long> visited, List<T> ordered) {
        if (!visited.add(id)) return;
        ordered.addAll(rows.get(id));
        for (Long child : children.getOrDefault(id, Set.of())) append(child, rows, children, visited, ordered);
    }
}
