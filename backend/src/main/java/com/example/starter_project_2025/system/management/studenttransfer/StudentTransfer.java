package com.example.starter_project_2025.system.management.studenttransfer;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "student_transfers")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@ResourcePermission("STUDENT_TRANSFER")
@ResourceMenu(
        title = "Student Transfers",
        group = "RBAC Management",
        icon = "arrow-left-right",
        url = "/student-transfers",
        order = 3,
        permission = "STUDENT_TRANSFER_READ"
)
public class StudentTransfer extends BaseEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    User student;

    @Column(name = "old_department_id")
    Long oldDepartmentId;
    @Column(name = "old_department_name", length = 150)
    String oldDepartmentName;
    @Column(name = "new_department_id")
    Long newDepartmentId;
    @Column(name = "new_department_name", length = 150)
    String newDepartmentName;

    @Column(name = "old_class_id")
    Long oldClassId;
    @Column(name = "old_class_name", length = 150)
    String oldClassName;
    @Column(name = "new_class_id")
    Long newClassId;
    @Column(name = "new_class_name", length = 150)
    String newClassName;

    @Column(length = 1000)
    String reason;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_category", length = 40)
    StudentTransferReasonCategory reasonCategory;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "requested_by")
    User requestedBy;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by")
    User approvedBy;

    @Column(name = "effective_date")
    LocalDate effectiveDate;
    @Column(name = "decided_at")
    LocalDateTime decidedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    Status status = Status.PENDING;

    @Column(name = "decision_reason", length = 1000)
    String decisionReason;

    public enum Status {
        PENDING,
        APPROVED,
        REJECTED,
        CANCELLED
    }
}
