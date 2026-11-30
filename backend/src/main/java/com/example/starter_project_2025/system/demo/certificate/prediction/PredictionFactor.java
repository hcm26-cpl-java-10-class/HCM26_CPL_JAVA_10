package com.example.starter_project_2025.system.demo.certificate.prediction;

public record PredictionFactor(
        String code,
        String label,
        String impact,
        double weight,
        String detail
) {
}
