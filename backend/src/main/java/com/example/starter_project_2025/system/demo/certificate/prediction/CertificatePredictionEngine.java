package com.example.starter_project_2025.system.demo.certificate.prediction;

import java.time.LocalDate;

/**
 * Strategy interface for predicting course completion and certificate issuance likelihood.
 * Designed so the baseline heuristic implementation can be replaced with a trained ML model
 * when sufficient historical dataset volume is available.
 */
public interface CertificatePredictionEngine {

    String modelVersion();

    PredictionResult predict(LearnerSignalSnapshot snapshot, LocalDate asOfDate);
}
