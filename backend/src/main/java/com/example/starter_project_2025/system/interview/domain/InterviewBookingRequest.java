package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

@Entity
@Table(
        name = "mock_interview_booking_requests",
        indexes = {
                @Index(name = "ix_interview_booking_tenant_status", columnList = "tenant_id, status"),
                @Index(name = "ix_interview_booking_student_requested", columnList = "student_id, created_at")
        })
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class InterviewBookingRequest extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "availability_slot_id", nullable = false)
    InterviewAvailabilitySlot availabilitySlot;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    User student;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "interview_id", unique = true)
    MockInterview interview;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    InterviewBookingStatus status;

    @Version
    Long version;
}
