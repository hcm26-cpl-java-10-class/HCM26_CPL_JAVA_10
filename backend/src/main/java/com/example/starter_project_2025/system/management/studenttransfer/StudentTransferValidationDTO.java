package com.example.starter_project_2025.system.management.studenttransfer;

import java.util.List;

public record StudentTransferValidationDTO(
        Long transferId,
        boolean passed,
        List<Check> checks
) {
    public record Check(String key, String label, boolean passed, String message) {}
}
