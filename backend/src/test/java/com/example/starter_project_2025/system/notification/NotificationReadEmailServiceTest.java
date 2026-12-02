package com.example.starter_project_2025.system.notification;

import com.example.starter_project_2025.system.notification.email.EmailDispatchService;
import com.example.starter_project_2025.system.notification.email.EmailSendRequest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class NotificationReadEmailServiceTest {

    @Test
    void queuesIdempotentEmailForTransferApprovalNotification() {
        NotificationRepository notifications = mock(NotificationRepository.class);
        EmailDispatchService dispatch = mock(EmailDispatchService.class);
        Notification notification = Notification.builder()
                .id(20L)
                .tenantId(5L)
                .eventKey("student-transfer-approved:42")
                .title("Student transfer approved")
                .message("Your transfer request was approved")
                .category(NotificationCategory.SYSTEM)
                .build();
        when(notifications.findByIdAndUser_Id(20L, 3L)).thenReturn(Optional.of(notification));
        when(dispatch.send(eq(5L), isNull(), isNull(), eq("notification-read:20"), any(EmailSendRequest.class)))
                .thenReturn(new EmailSendRequest.BatchResult(
                        "notification-read:20", "notification-read:20", false, 1, 1, 0, 0, List.of()));

        new NotificationReadEmailService(notifications, dispatch).sendTransferEmailWhenRead(3L, 20L);

        var request = org.mockito.ArgumentCaptor.forClass(EmailSendRequest.class);
        verify(dispatch).send(eq(5L), isNull(), isNull(), eq("notification-read:20"), request.capture());
        assertEquals(List.of(3L), request.getValue().recipientUserIds());
        assertEquals("STUDENT_TRANSFER:42", request.getValue().contextRef());
        assertEquals("Student transfer approved", request.getValue().subject());
    }

    @Test
    void doesNotQueueEmailForOtherNotificationTypes() {
        NotificationRepository notifications = mock(NotificationRepository.class);
        EmailDispatchService dispatch = mock(EmailDispatchService.class);
        when(notifications.findByIdAndUser_Id(20L, 3L)).thenReturn(Optional.of(Notification.builder()
                .id(20L)
                .eventKey("course-completed:7")
                .title("Course completed")
                .message("Completed")
                .build()));

        new NotificationReadEmailService(notifications, dispatch).sendTransferEmailWhenRead(3L, 20L);

        verifyNoInteractions(dispatch);
    }
}
