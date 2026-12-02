package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.dto.BaseDTO;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.FieldDefaults;

@Data
@EqualsAndHashCode(callSuper = false)
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class TechnicalGroupDTO extends BaseDTO {

    @NotBlank(groups = OnCreate.class, message = "Technical group code is required")
    @Size(max = 50, message = "Code must not exceed 50 characters")
    @Pattern(
            regexp = "^\\s*$|^[A-Za-z0-9_-]+\\s*$",
            message = "Code may only contain letters, digits, '_' and '-'"
    )
    String code;

    @NotBlank(groups = OnCreate.class, message = "Technical group name is required")
    @Size(max = 100, message = "Name must not exceed 100 characters")
    @Pattern(
            regexp = "^\\s*$|^(?!\\s*[0-9]+(\\.[0-9]+)?\\s*$).+",
            message = "Technical Group name must be text (cannot be only numbers)"
    )
    String name;

    @Size(max = 500, message = "Description must not exceed 500 characters")
    String description;

    @Min(value = 0, message = "Display order must not be negative")
    Integer displayOrder;

    /** Read-only count of Topics referencing this technical group. */
    Long topicCount;

    /** Read-only count of Training Programs referencing this technical group. */
    Long programCount;
}
