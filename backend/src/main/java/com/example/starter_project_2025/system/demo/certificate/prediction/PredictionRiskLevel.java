package com.example.starter_project_2025.system.demo.certificate.prediction;

public enum PredictionRiskLevel {
    LOW,
    MEDIUM,
    HIGH;

    public int severityRank() {
        return switch (this) {
            case HIGH -> 3;
            case MEDIUM -> 2;
            case LOW -> 1;
        };
    }
}
