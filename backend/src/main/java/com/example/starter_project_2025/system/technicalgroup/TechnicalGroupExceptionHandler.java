package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.exception.error.ValidationErrorResponse;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.List;
import java.util.Locale;
import java.util.Map;

@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = TechnicalGroupController.class)
public class TechnicalGroupExceptionHandler {

    static final String DUPLICATE_CODE_MESSAGE = "A technical group with this code already exists.";
    static final String DUPLICATE_NAME_MESSAGE = "A technical group with this name already exists.";

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ValidationErrorResponse> handleIntegrityViolation(DataIntegrityViolationException error) {
        String constraint = extractConstraintName(error);
        if (constraint.contains("uk_technical_group_code")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new ValidationErrorResponse(DUPLICATE_CODE_MESSAGE,
                            Map.of("code", List.of(DUPLICATE_CODE_MESSAGE))));
        }
        if (constraint.contains("uk_technical_group_name")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(new ValidationErrorResponse(DUPLICATE_NAME_MESSAGE,
                            Map.of("name", List.of(DUPLICATE_NAME_MESSAGE))));
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ValidationErrorResponse(
                        "Technical group could not be saved. Check required fields and constraints.",
                        Map.of()
                ));
    }

    private static String extractConstraintName(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConstraintViolationException violation && violation.getConstraintName() != null) {
                return violation.getConstraintName().toLowerCase(Locale.ROOT);
            }
        }
        return "";
    }
}
