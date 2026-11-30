package com.example.starter_project_2025.system.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.dto.InterviewScheduleRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewAvailabilitySlotDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewAvailabilitySlotRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemCompletionRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewActionItemRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewBookingRequestDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewReminderPreferenceDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewReminderPreferenceRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewScorecardDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewScorecardRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewSessionDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewTypeDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewTypeRequest;
import com.example.starter_project_2025.system.interview.dto.InterviewUserOptionDTO;
import com.example.starter_project_2025.system.interview.dto.StudentInterviewDTO;
import com.example.starter_project_2025.system.interview.service.MockInterviewService;
import com.example.starter_project_2025.system.interview.service.InterviewActionPlanService;
import com.example.starter_project_2025.system.interview.service.InterviewReminderPreferenceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/interviews")
@RequiredArgsConstructor
public class MockInterviewController {

    private final MockInterviewService service;
    private final InterviewActionPlanService actionPlanService;
    private final InterviewReminderPreferenceService reminderPreferenceService;

    @GetMapping("/types")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewTypeDTO> getTypes(@AuthenticationPrincipal UserPrincipal principal) {
        return service.getTypes(principal);
    }

    @PostMapping("/types")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public InterviewTypeDTO createType(
            @Valid @RequestBody InterviewTypeRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.createType(request, principal);
    }

    @PutMapping("/types/{typeId}")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public InterviewTypeDTO updateType(
            @PathVariable Long typeId,
            @Valid @RequestBody InterviewTypeRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.updateType(typeId, request, principal);
    }

    @DeleteMapping("/types/{typeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public void archiveType(
            @PathVariable Long typeId,
            @AuthenticationPrincipal UserPrincipal principal) {
        service.archiveType(typeId, principal);
    }

    @GetMapping("/options/students")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public List<InterviewUserOptionDTO> getStudentOptions(@AuthenticationPrincipal UserPrincipal principal) {
        return service.getStudentOptions(principal);
    }

    @GetMapping("/options/interviewers")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public List<InterviewUserOptionDTO> getInterviewerOptions(@AuthenticationPrincipal UserPrincipal principal) {
        return service.getInterviewerOptions(principal);
    }

    @GetMapping("/availability/open")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewAvailabilitySlotDTO> getOpenAvailability(
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getOpenAvailability(principal);
    }

    @GetMapping("/availability")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewAvailabilitySlotDTO> getAvailability(
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getAvailability(principal);
    }

    @PostMapping("/availability")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE') or hasAuthority('INTERVIEW_SCORE')")
    public InterviewAvailabilitySlotDTO createAvailability(
            @Valid @RequestBody InterviewAvailabilitySlotRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.createAvailability(request, principal);
    }

    @DeleteMapping("/availability/{slotId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE') or hasAuthority('INTERVIEW_SCORE')")
    public void cancelAvailability(
            @PathVariable Long slotId,
            @AuthenticationPrincipal UserPrincipal principal) {
        service.cancelAvailability(slotId, principal);
    }

    @GetMapping("/booking-requests/mine")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewBookingRequestDTO> getMyBookingRequests(
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getMyBookingRequests(principal);
    }

    @GetMapping("/booking-requests")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE') or hasAuthority('INTERVIEW_SCORE')")
    public List<InterviewBookingRequestDTO> getBookingRequests(
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getBookingRequests(principal);
    }

    @PostMapping("/availability/{slotId}/requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewBookingRequestDTO requestBooking(
            @PathVariable Long slotId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.requestBooking(slotId, principal);
    }

    @PostMapping("/booking-requests/{requestId}/approve")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE') or hasAuthority('INTERVIEW_SCORE')")
    public InterviewSessionDTO approveBooking(
            @PathVariable Long requestId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.approveBooking(requestId, principal);
    }

    @PostMapping("/booking-requests/{requestId}/reject")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE') or hasAuthority('INTERVIEW_SCORE')")
    public InterviewBookingRequestDTO rejectBooking(
            @PathVariable Long requestId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.rejectBooking(requestId, principal);
    }

    @PostMapping("/booking-requests/{requestId}/withdraw")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewBookingRequestDTO withdrawBooking(
            @PathVariable Long requestId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.withdrawBooking(requestId, principal);
    }

    @GetMapping("/sessions/{interviewId}/action-items")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewActionItemDTO> getActionItems(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return actionPlanService.getItems(interviewId, principal);
    }

    @PostMapping("/sessions/{interviewId}/action-items")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public InterviewActionItemDTO createActionItem(
            @PathVariable Long interviewId,
            @Valid @RequestBody InterviewActionItemRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return actionPlanService.createItem(interviewId, request, principal);
    }

    @PutMapping("/action-items/{itemId}/completion")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewActionItemDTO updateActionItemCompletion(
            @PathVariable Long itemId,
            @Valid @RequestBody InterviewActionItemCompletionRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return actionPlanService.updateCompletion(itemId, request, principal);
    }

    @GetMapping("/reminders/preference")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewReminderPreferenceDTO getReminderPreference(
            @AuthenticationPrincipal UserPrincipal principal) {
        return reminderPreferenceService.get(principal);
    }

    @PutMapping("/reminders/preference")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewReminderPreferenceDTO updateReminderPreference(
            @Valid @RequestBody InterviewReminderPreferenceRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return reminderPreferenceService.update(request, principal);
    }

    @GetMapping("/sessions")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<InterviewSessionDTO> getSessions(@AuthenticationPrincipal UserPrincipal principal) {
        return service.getSessions(principal);
    }

    @PostMapping("/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public InterviewSessionDTO schedule(
            @Valid @RequestBody InterviewScheduleRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.schedule(request, principal);
    }

    @PutMapping("/sessions/{interviewId}/schedule")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public InterviewSessionDTO updateSchedule(
            @PathVariable Long interviewId,
            @Valid @RequestBody InterviewScheduleRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.updateSchedule(interviewId, request, principal);
    }

    @PostMapping("/sessions/{interviewId}/cancel")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public InterviewSessionDTO cancel(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.cancel(interviewId, principal);
    }

    @GetMapping("/sessions/mine")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<StudentInterviewDTO> getMyInterviews(@AuthenticationPrincipal UserPrincipal principal) {
        return service.getMyInterviews(principal);
    }

    @GetMapping("/sessions/mine/{interviewId}")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public StudentInterviewDTO getMyInterview(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getMyInterview(interviewId, principal);
    }

    @GetMapping("/sessions/{interviewId}")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public InterviewSessionDTO getSession(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getSession(interviewId, principal);
    }

    @GetMapping("/sessions/{interviewId}/scorecard")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public InterviewScorecardDTO getScorecard(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.getScorecard(interviewId, principal);
    }

    @PutMapping("/sessions/{interviewId}/scorecard")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public InterviewScorecardDTO saveScorecard(
            @PathVariable Long interviewId,
            @Valid @RequestBody InterviewScorecardRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.saveScorecard(interviewId, request, principal);
    }

    @PostMapping("/sessions/{interviewId}/publish")
    @PreAuthorize("hasAuthority('INTERVIEW_PUBLISH') or hasAuthority('INTERVIEW_MANAGE')")
    public InterviewScorecardDTO publishFeedback(
            @PathVariable Long interviewId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.publishFeedback(interviewId, principal);
    }
}
