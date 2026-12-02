package com.example.starter_project_2025.system.management.studenttransfer;

import jakarta.validation.constraints.Size;

public record StudentTransferDecisionRequest(
        @Size(max = 1000) String reason
) {}
