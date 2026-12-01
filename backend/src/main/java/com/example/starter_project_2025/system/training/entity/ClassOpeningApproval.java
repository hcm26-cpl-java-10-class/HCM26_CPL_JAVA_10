package com.example.starter_project_2025.system.training.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;

@Entity
@Table(name = "class_opening_approvals")
@Getter @Setter @NoArgsConstructor
public class ClassOpeningApproval {
    public enum Status { REQUESTED, APPROVED, REJECTED }

    @Id
    private Long classId;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private Status status;
    @Column(nullable = false)
    private int attempt;
    @Column(nullable = false)
    private Long requestedBy;
    @Column(nullable = false)
    private Instant requestedAt;
    private Long decidedBy;
    private Instant decidedAt;
    @Column(length = 500)
    private String reason;
    @Column(nullable = false, length = 64)
    private String contextHash;
}
