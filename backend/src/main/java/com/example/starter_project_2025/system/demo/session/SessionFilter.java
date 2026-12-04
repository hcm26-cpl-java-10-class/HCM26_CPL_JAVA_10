package com.example.starter_project_2025.system.demo.session;

import com.example.starter_project_2025.base.crud.dto.BaseFilter;
import com.example.starter_project_2025.base.crud.spec.FilterField;
import com.example.starter_project_2025.base.crud.spec.FilterOperator;
import com.example.starter_project_2025.system.demo.session.Session;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SessionFilter extends BaseFilter {

    // The list screens offer multi-select filters: a repeated parameter (classId=1&classId=2) matches any of the
    // values, while a single value (classId=1) keeps behaving exactly like an equality filter.
    @FilterField(entityField = "classId", operator = FilterOperator.IN)
    List<Long> classId;

    Session.ContextSource contextSource;

    @FilterField(entityField = "trainerId", operator = FilterOperator.IN)
    List<Long> trainerId;

    @FilterField(entityField = "topicId", operator = FilterOperator.EQUAL)
    Long topicId;

    @FilterField(entityField = "status", operator = FilterOperator.IN)
    List<Session.SessionStatus> status;

    @FilterField(entityField = "title", operator = FilterOperator.LIKE)
    String title;

    @FilterField(entityField = "location", operator = FilterOperator.LIKE)
    String location;

    @FilterField(entityField = "startTime", operator = FilterOperator.GREATER_OR_EQUAL)
    LocalDateTime fromDate;

    @FilterField(entityField = "endTime", operator = FilterOperator.LESS_OR_EQUAL)
    LocalDateTime toDate;

    /**
     * Build a calendar query filter without mutating fields through setters.
     */
    public static SessionFilter forCalendarRange(
            LocalDateTime from,
            LocalDateTime to,
            String status,
            Long classId,
            Long trainerId,
            Long topicId,
            String location
    ) {
        List<Session.SessionStatus> statuses = null;
        if (status != null && !status.isBlank()) {
            try {
                statuses = List.of(Session.SessionStatus.valueOf(status.trim().toUpperCase()));
            } catch (IllegalArgumentException ignored) {
            }
        }
        return SessionFilter.builder()
                .fromDate(from)
                .toDate(to)
                .status(statuses)
                .classId(classId != null ? List.of(classId) : null)
                .trainerId(trainerId != null ? List.of(trainerId) : null)
                .topicId(topicId)
                .location(location)
                .build();
    }
}
