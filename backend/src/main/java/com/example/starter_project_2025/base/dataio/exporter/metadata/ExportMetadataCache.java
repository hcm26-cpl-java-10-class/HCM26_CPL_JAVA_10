package com.example.starter_project_2025.base.dataio.exporter.metadata;

import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportField;
import lombok.AccessLevel;
import lombok.experimental.FieldDefaults;
import org.springframework.stereotype.Component;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class ExportMetadataCache {

    Map<Class<?>, List<ExportFieldMeta>> cache = new ConcurrentHashMap<>();

    public List<ExportFieldMeta> getMetadata(Class<?> clazz) {
        return cache.computeIfAbsent(clazz, this::scan);
    }

    private List<ExportFieldMeta> scan(Class<?> clazz) {

        List<ExportFieldMeta> metas = new ArrayList<>();

        // Scan parent classes first so inherited fields (for example User fields
        // on Student) are included before fields declared by the child class.
        List<Class<?>> hierarchy = new ArrayList<>();
        Class<?> current = clazz;

        while (current != null && current != Object.class) {
            hierarchy.add(0, current);
            current = current.getSuperclass();
        }

        for (Class<?> type : hierarchy) {
            for (Field field : type.getDeclaredFields()) {

                ExportField ann = field.getAnnotation(ExportField.class);

                if (ann == null || ann.ignore())
                    continue;

                field.setAccessible(true);

                metas.add(ExportFieldMeta.builder()
                        .header(ann.name())
                        .field(field)
                        .dateFormat(ann.dateFormat())
                        .path(ann.path())
                        .relation(ann.relation())
                        .separator(ann.separator())
                        .build());
            }
        }

        return metas;
    }
}
