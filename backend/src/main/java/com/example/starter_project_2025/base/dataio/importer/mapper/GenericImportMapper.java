
package com.example.starter_project_2025.base.dataio.importer.mapper;

import com.example.starter_project_2025.base.dataio.importer.annotation.PostImport;
import com.example.starter_project_2025.base.dataio.importer.annotation.ImportField;
import com.example.starter_project_2025.base.dataio.importer.resolver.RelationGraphBuilder;
import com.example.starter_project_2025.base.dataio.importer.resolver.RelationLookupEngine;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;

import org.springframework.stereotype.Component;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class GenericImportMapper {

    RelationLookupEngine relationEngine;
    RelationGraphBuilder graphBuilder;
    ValueConverter converter;

    public <T> T map(Map<String, String> rowData, Class<T> clazz) {

        try {
            T entity = clazz.getDeclaredConstructor().newInstance();

            // Lấy danh sách class từ cha đến con.
            List<Class<?>> hierarchy = new ArrayList<>();

            Class<?> current = clazz;

            while (current != null && current != Object.class) {
                hierarchy.add(0, current);
                current = current.getSuperclass();
            }

            // Đọc các trường của cả class cha và class con.
            for (Class<?> type : hierarchy) {

                for (Field field : type.getDeclaredFields()) {

                    ImportField meta =
                            field.getAnnotation(ImportField.class);

                    if (meta == null) {
                        continue;
                    }

                    field.setAccessible(true);

                    String raw = rowData.get(meta.name());

                    // Kiểm tra trường bắt buộc.
                    if (meta.required()
                            && (raw == null || raw.isBlank())) {

                        throw new RuntimeException(
                                "Missing: " + meta.name()
                        );
                    }

                    // Bỏ qua trường trống nếu không bắt buộc.
                    if (raw == null || raw.isBlank()) {
                        continue;
                    }

                    // Xử lý quan hệ.
                    if (!meta.relationPath().isBlank()) {

                        graphBuilder.buildRelation(
                                entity,
                                field,
                                meta,
                                raw
                        );

                        continue;
                    }

                    // Tìm dữ liệu quan hệ.
                    if (meta.lookupEntity() != Void.class) {

                        field.set(
                                entity,
                                relationEngine.resolve(raw, field, meta)
                        );

                        continue;
                    }

                    // Chuyển đổi dữ liệu theo kiểu trường.
                    field.set(
                            entity,
                            converter.convert(field.getType(), raw)
                    );
                }
            }

            runPostImportHooks(entity);

            return entity;

        } catch (Exception e) {
            throw new RuntimeException(e.getMessage(), e);
        }
    }

    private void runPostImportHooks(Object entity) {

        for (var method : entity.getClass().getDeclaredMethods()) {

            if (method.isAnnotationPresent(PostImport.class)) {

                try {
                    method.setAccessible(true);
                    method.invoke(entity);

                } catch (Exception e) {

                    throw new RuntimeException(
                            "PostImport failed: " + method.getName(),
                            e
                    );
                }
            }
        }
    }
}
