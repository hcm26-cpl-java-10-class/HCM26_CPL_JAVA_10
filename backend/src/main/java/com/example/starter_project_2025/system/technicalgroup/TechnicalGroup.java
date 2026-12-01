package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportField;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.util.Locale;

@Entity
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@Table(
        name = "technical_groups",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_technical_group_code", columnNames = "code"),
                @UniqueConstraint(name = "uk_technical_group_name", columnNames = "name")
        }
)
@FieldDefaults(level = AccessLevel.PRIVATE)
@ExportEntity(fileName = "technical-groups", sheetName = "Technical Groups")
@ResourcePermission("TECHNICAL_GROUP")
@ResourceMenu(
        title = "Technical Groups",
        group = "Training Management",
        icon = "tag",
        url = "/technical-groups",
        order = 5,
        permission = "TECHNICAL_GROUP_READ"
)
public class TechnicalGroup extends BaseEntity {

    @PrePersist
    @PreUpdate
    void normalizeFields() {
        if (code != null) {
            code = code.trim().toUpperCase(Locale.ROOT);
        }
        if (name != null) {
            name = name.trim();
        }
        if (description != null) {
            String trimmed = description.trim();
            description = trimmed.isEmpty() ? null : trimmed;
        }
        if (displayOrder == null) {
            displayOrder = 0;
        }
        if (isActive == null) {
            isActive = true;
        }
    }

    @Column(nullable = false, length = 50)
    @ExportField(name = "Code")
    String code;

    @Column(nullable = false, length = 100)
    @ExportField(name = "Name")
    String name;

    @Column(length = 500)
    @ExportField(name = "Description")
    String description;

    @Builder.Default
    @Column(name = "display_order", nullable = false)
    @ExportField(name = "Display Order")
    Integer displayOrder = 0;
}
