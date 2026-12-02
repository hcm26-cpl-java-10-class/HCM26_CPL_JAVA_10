package com.example.starter_project_2025.system.management.studenttransfer;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.LocalDateTime;

@Entity
@Table(name = "student_transfer_history")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class StudentTransferHistory extends BaseEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transfer_id", nullable = false)
    StudentTransfer transfer;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    Action action;

    @Column(name = "previous_status", length = 20)
    String previousStatus;

    @Column(name = "new_status", length = 20)
    String newStatus;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "action_by")
    User actionBy;

    @Column(name = "action_date", nullable = false)
    LocalDateTime actionDate;

    @Column(length = 1000)
    String comment;

    public enum Action {
        CREATED,
        VALIDATION_PASSED,
        VALIDATION_FAILED,
        APPROVE,
        REJECT,
        CANCEL
    }
}
