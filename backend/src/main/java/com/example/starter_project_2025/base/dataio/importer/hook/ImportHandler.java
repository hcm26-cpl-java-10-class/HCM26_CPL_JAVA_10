package com.example.starter_project_2025.base.dataio.importer.hook;

import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;

import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface ImportHandler<T> {

    Class<T> entityType();

    default void beforeImport(List<Map<String, String>> rows) {
    }

    default void afterImport() {
    }

    default boolean shouldSkip(Map<String, String> row) {
        return false;
    }

    default Optional<T> resolveExisting(Map<String, String> row) {
        return Optional.empty();
    }

    default void beforeSave(T entity, Map<String, String> row) {
    }

    default void afterSave(T entity, Map<String, String> row, int rowNumber, ImportResult result) {
    }
}
