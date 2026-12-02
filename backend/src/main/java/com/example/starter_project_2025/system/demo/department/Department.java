package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportField;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "departments")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@ResourcePermission("DEPARTMENT")
@ExportEntity(fileName = "departments", sheetName = "Departments")
@ResourceMenu(
        title = "Department",
        group = "RBAC Management",
        icon = "building",
        url = "/departments",
        order = 4,
        permission = "DEPARTMENT_READ"
)
public class Department extends BaseEntity {

    @ExportField(name = "Name")
    @Column(nullable = false, unique = true, length = 150)
    String name;

    @ExportField(name = "Code")
    @Column(nullable = false, unique = true, length = 50)
    String code;

    @ExportField(name = "Description")
    @Column(length = 500)
    String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_department_id")
    @ExportField(name = "Parent Department Code", relation = true, path = "code")
    Department parent;

    @OneToMany(mappedBy = "parent")
    @Builder.Default
    List<Department> children = new ArrayList<>();

    @ExportField(name = "Location ID")
    @Column(name = "location_id")
    Long locationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "department_status")
    @ExportField(name = "Status")
    DepartmentStatus status;

    public void setParent(Department newParent) {
        if (parent == newParent) {
            return;
        }
        if (parent != null && parent.children != null) {
            parent.children.remove(this);
        }
        parent = newParent;
        if (newParent != null) {
            if (newParent.children == null) {
                newParent.children = new ArrayList<>();
            }
            newParent.children.add(this);
        }
    }
}
