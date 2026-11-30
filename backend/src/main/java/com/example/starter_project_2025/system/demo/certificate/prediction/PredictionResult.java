package com.example.starter_project_2025.system.demo.certificate.prediction;

import java.time.LocalDate;
import java.util.List;

public record PredictionResult(
        double completionProbability,
        double certificateProbability,
        PredictionRiskLevel riskLevel,
        LocalDate predictedCompletionDate,
        String confidenceLevel,
        boolean sufficientData,
        String modelVersion,
        List<PredictionFactor> factors
) {
}
