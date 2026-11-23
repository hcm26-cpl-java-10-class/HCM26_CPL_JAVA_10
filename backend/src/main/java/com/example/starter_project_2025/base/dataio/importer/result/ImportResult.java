package com.example.starter_project_2025.base.dataio.importer.result;

import lombok.AccessLevel;
import lombok.Data;
import lombok.experimental.FieldDefaults;

import java.util.ArrayList;
import java.util.List;

@Data
@FieldDefaults(level = AccessLevel.PRIVATE)
public class ImportResult {

    int totalCount;
    int successCount;
    int failureCount;
    int updatedCount;
    int skippedCount;
    int emailsSent;
    int emailsFailed;
    int emailsSkipped;
    boolean rolledBack;
    String message;
    List<RowError> errors = new ArrayList<>();
}