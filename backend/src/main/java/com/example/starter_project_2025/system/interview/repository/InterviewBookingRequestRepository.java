package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewBookingRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewBookingRequestRepository extends JpaRepository<InterviewBookingRequest, Long> {

    Optional<InterviewBookingRequest> findByIdAndTenantId(Long id, Long tenantId);

    Optional<InterviewBookingRequest> findFirstByAvailabilitySlot_IdAndStudent_IdOrderByCreatedAtDesc(
            Long availabilitySlotId,
            Long studentId);

    List<InterviewBookingRequest> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);

    List<InterviewBookingRequest> findAllByTenantIdAndStudent_IdOrderByCreatedAtDesc(
            Long tenantId,
            Long studentId);

    List<InterviewBookingRequest> findAllByTenantIdAndAvailabilitySlot_Interviewer_IdOrderByCreatedAtDesc(
            Long tenantId,
            Long interviewerId);
}
