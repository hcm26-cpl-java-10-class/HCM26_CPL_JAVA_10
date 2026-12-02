package com.example.starter_project_2025.system.training.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "class_activities", indexes = @Index(name = "idx_class_activity_history", columnList = "class_id,audit_at,id"))
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ClassActivityEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "class_id", nullable = false)
    private TrainingClass trainingClass;

    @Column(name = "author", length = 100)
    private String author;

    @Column(name = "initials", length = 10)
    private String initials;

    @Column(name = "content", length = 1000)
    private String content;

    @Column(name = "timestamp", length = 50)
    private String timestamp;

    @Column(name = "type", length = 20)
    private String type;

    @JsonProperty("classId")
    public Long getClassId() {
        return trainingClass != null ? trainingClass.getId() : null;
    }

    @JsonIgnore
    @Column(name = "audit_action", length = 40, updatable = false)
    private String auditAction;
    @JsonIgnore
    @Column(name = "audit_at", updatable = false)
    private Instant auditAt;
    @JsonIgnore
    @Column(name = "actor_id", updatable = false)
    private Long actorId;
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    @Lob
    @Column(name = "before_state", updatable = false)
    private String beforeState;
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    @Lob
    @Column(name = "after_state", updatable = false)
    private String afterState;

    @Transient
    public boolean isSystemAudit() { return auditAction != null; }
}

