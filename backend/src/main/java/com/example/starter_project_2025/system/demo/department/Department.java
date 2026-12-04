package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportField;
import com.example.starter_project_2025.base.dataio.importer.annotation.ImportField;
import com.example.starter_project_2025.base.dataio.template.annotation.ImportEntity;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.rbac.location.Location;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.*;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

@Entity
@Table(name = "departments")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@ImportEntity("department")
@ExportEntity(fileName = "departments", sheetName = "Departments")
@ResourcePermission("DEPARTMENT")
@ResourceMenu(
        title = "Department",
        group = "RBAC Management",
        icon = "building",
        url = "/departments",
        order = 4,
        permission = "DEPARTMENT_READ"
)
public class Department extends BaseEntity {

    @Column(nullable = false, unique = true, length = 150)
    @ImportField(name = "Name", required = true)
    @ExportField(name = "Name")
    String name;

    @Column(nullable = false, unique = true, length = 50)
    @ImportField(name = "Code", required = true)
    @ExportField(name = "Code")
    String code;

    @Column(length = 500)
    @ImportField(name = "Description")
    @ExportField(name = "Description")
    String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id")
    @ImportField(name = "Location Code", lookupEntity = Location.class, lookupField = "code")
    @ExportField(name = "Location Code", relation = true, path = "code")
    Location location;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id")
    @ImportField(name = "Tenant Code", lookupEntity = Tenant.class, lookupField = "code")
    @ExportField(name = "Tenant Code", relation = true, path = "code")
    Tenant tenant;

    /** Optimistic lock for concurrent Department administration updates. */
    @jakarta.persistence.Version
    @Column(nullable = false)
    Long version;
}
