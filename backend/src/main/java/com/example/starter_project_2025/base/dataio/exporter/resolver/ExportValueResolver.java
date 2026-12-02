
package com.example.starter_project_2025.base.dataio.exporter.resolver;

import com.example.starter_project_2025.base.dataio.exporter.metadata.ExportFieldMeta;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class ExportValueResolver {

    RelationResolverEngine relationEngine;

    public Object resolve(Object source, ExportFieldMeta meta) {

        Object value = readValue(source, meta);

        if (value == null) {
            return "";
        }

        if (meta.relation()) {
            return relationEngine.resolve(value, meta);
        }

        if (value instanceof Enum<?> e) {
            return e.name();
        }

        if (value instanceof LocalDate date) {
            if (!meta.dateFormat().isBlank()) {
                return date.format(
                        DateTimeFormatter.ofPattern(meta.dateFormat())
                );
            }

            return date.format(
                    DateTimeFormatter.ofPattern("yyyy-MM-dd")
            );
        }

        if (value instanceof LocalDateTime dateTime) {
            if (!meta.dateFormat().isBlank()) {
                return dateTime.format(
                        DateTimeFormatter.ofPattern(meta.dateFormat())
                );
            }

            return dateTime.toString();
        }

        if (!meta.path().isBlank()) {
            return relationEngine.resolve(value, meta);
        }

        return value.toString();
    }

    private Object readValue(
            Object source,
            ExportFieldMeta meta
    ) {
        try {
            return meta.field().get(source);
        } catch (Exception e) {
            throw new RuntimeException(
                    "Cannot read export field: "
                            + meta.field().getName(),
                    e
            );
        }
    }
}
