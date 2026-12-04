package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.dto.BaseDTO;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.base.crud.dto.OnUpdate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.*;
import lombok.experimental.FieldDefaults;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DepartmentDTO extends BaseDTO {

    @NotBlank(
            groups = OnCreate.class,
            message = "Department name is required"
    )
    @Size(max = 150)
    String name;

    @NotBlank(
            groups = OnCreate.class,
            message = "Department code is required"
    )
    @Size(max = 50)
    String code;

    @Size(max = 500)
    String description;

    @Positive
    Long locationId;

    String locationName;

    String locationPath;

    @Positive
    Long tenantId;

    String tenantName;

    @NotNull(groups = OnUpdate.class, message = "Department version is required")
    @PositiveOrZero(groups = OnUpdate.class, message = "Department version is invalid")
    Long version;

    /** Explicitly unassigns a location on update; a missing locationId otherwise means unchanged. */
    Boolean clearLocation;
}
