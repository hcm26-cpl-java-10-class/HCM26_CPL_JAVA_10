package com.example.starter_project_2025.system.demo.certificate.forecast;

import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Table(
        name = "certificate_prediction_history",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_cert_pred_enrollment_date_model",
                        columnNames = {"enrollment_id", "snapshot_date", "model_version"}
                )
        },
        indexes = {
                @Index(name = "idx_cert_pred_enrollment_time", columnList = "enrollment_id, predicted_at"),
                @Index(name = "idx_cert_pred_course_date", columnList = "course_id, snapshot_date"),
                @Index(name = "idx_cert_pred_risk_date", columnList = "risk_level, snapshot_date")
        }
)
public class CertificatePredictionHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "enrollment_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    CourseEnrollment enrollment;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "course_id", nullable = false)
    Long courseId;

    @Column(name = "completion_probability", nullable = false)
    Double completionProbability;

    @Column(name = "certificate_probability", nullable = false)
    Double certificateProbability;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_level", nullable = false, length = 16)
    PredictionRiskLevel riskLevel;

    @Column(name = "predicted_completion_date")
    LocalDate predictedCompletionDate;

    @Column(name = "prediction_horizon_days", nullable = false)
    Integer predictionHorizonDays;

    @Column(name = "model_version", nullable = false, length = 64)
    String modelVersion;

    @Lob
    @Column(name = "prediction_factors", columnDefinition = "TEXT")
    String predictionFactors;

    @Column(name = "snapshot_date", nullable = false)
    LocalDate snapshotDate;

    @Column(name = "predicted_at", nullable = false)
    LocalDateTime predictedAt;
}
