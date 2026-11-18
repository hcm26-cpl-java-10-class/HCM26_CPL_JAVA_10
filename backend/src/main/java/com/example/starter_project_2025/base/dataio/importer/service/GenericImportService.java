
package com.example.starter_project_2025.base.dataio.importer.service;

import com.example.starter_project_2025.base.dataio.importer.annotation.ImportHash;
import com.example.starter_project_2025.base.dataio.importer.mapper.GenericImportMapper;
import com.example.starter_project_2025.base.dataio.importer.parser.FileParser;
import com.example.starter_project_2025.base.dataio.importer.parser.ParserFactory;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.base.dataio.importer.result.RowError;

import lombok.RequiredArgsConstructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GenericImportService implements ImportService {

    private static final int FIRST_DATA_ROW = 2;
    private static final int MAX_ERROR_MESSAGE_LENGTH = 500;

    private final ParserFactory parserFactory;
    private final GenericImportMapper mapper;
    private final PasswordEncoder passwordEncoder;
    private final PlatformTransactionManager transactionManager;

    @Override
    public <T, ID> ImportResult importFile(
            MultipartFile file,
            Class<T> entityClass,
            JpaRepository<T, ID> repository) {

        ImportResult result = new ImportResult();

        List<Map<String, String>> rows;

        try {
            rows = parse(file);
        } catch (Exception e) {
            throw new RuntimeException("Import failed", e);
        }

        int rowIndex = FIRST_DATA_ROW;

        for (Map<String, String> row : rows) {

            try {
                T entity = toEntity(row, entityClass);

                repository.save(entity);

                result.setSuccessCount(
                        result.getSuccessCount() + 1
                );

            } catch (Exception e) {

                result.getErrors().add(
                        new RowError(rowIndex, rootMessage(e))
                );

                result.setFailureCount(
                        result.getFailureCount() + 1
                );
            }

            rowIndex++;
        }

        return result;
    }

    @Override
    public <T, ID> ImportResult importFileAtomic(
            MultipartFile file,
            Class<T> entityClass,
            JpaRepository<T, ID> repository) {

        ImportResult result = new ImportResult();

        List<Map<String, String>> rows;

        try {
            rows = parse(file);
        } catch (Exception e) {
            throw new RuntimeException("Import failed", e);
        }

        // Bước 1: Đọc và kiểm tra toàn bộ dữ liệu.
        List<T> entities = new ArrayList<>(rows.size());

        int rowIndex = FIRST_DATA_ROW;

        for (Map<String, String> row : rows) {

            try {
                entities.add(toEntity(row, entityClass));

            } catch (Exception e) {

                result.getErrors().add(
                        new RowError(rowIndex, rootMessage(e))
                );
            }

            rowIndex++;
        }

        if (!result.getErrors().isEmpty()) {

            result.setSuccessCount(0);
            result.setFailureCount(rows.size());

            return result;
        }

        // Bước 2: Lưu toàn bộ dữ liệu trong một transaction.
        try {

            new TransactionTemplate(transactionManager)
                    .executeWithoutResult(status -> {

                        for (int i = 0; i < entities.size(); i++) {

                            try {

                                repository.saveAndFlush(entities.get(i));

                            } catch (Exception e) {

                                throw new RowPersistenceException(
                                        FIRST_DATA_ROW + i,
                                        e
                                );
                            }
                        }
                    });

        } catch (RowPersistenceException e) {

            result.setSuccessCount(0);
            result.setFailureCount(rows.size());

            result.getErrors().add(
                    new RowError(
                            e.getRowNumber(),
                            rootMessage(e.getCause())
                    )
            );

            return result;
        }

        result.setSuccessCount(entities.size());
        result.setFailureCount(0);

        return result;
    }

    private List<Map<String, String>> parse(
            MultipartFile file) throws Exception {

        FileParser parser = parserFactory.getParser(
                file.getOriginalFilename()
        );

        return parser.parse(file.getInputStream());
    }

    private <T> T toEntity(
            Map<String, String> row,
            Class<T> entityClass) throws IllegalAccessException {

        T entity = mapper.map(row, entityClass);

        applyHash(entity);

        return entity;
    }

    private String rootMessage(Throwable throwable) {

        Throwable root = throwable;

        while (root.getCause() != null
                && root.getCause() != root) {

            root = root.getCause();
        }

        String message = root.getMessage();

        if (message == null || message.isBlank()) {
            message = throwable.getMessage();
        }

        if (message == null || message.isBlank()) {
            return throwable.getClass().getSimpleName();
        }

        return message.length() > MAX_ERROR_MESSAGE_LENGTH
                ? message.substring(0, MAX_ERROR_MESSAGE_LENGTH) + "..."
                : message;
    }

    private static class RowPersistenceException
            extends RuntimeException {

        private final int rowNumber;

        RowPersistenceException(int rowNumber, Throwable cause) {
            super(cause);
            this.rowNumber = rowNumber;
        }

        int getRowNumber() {
            return rowNumber;
        }
    }

    /**
     * Xử lý mật khẩu cho cả trường kế thừa từ User.
     * Nếu Password trống thì tạo mật khẩu ngẫu nhiên và mã hóa.
     */
    private void applyHash(Object entity)
            throws IllegalAccessException {

        List<Class<?>> hierarchy = new ArrayList<>();

        Class<?> current = entity.getClass();

        while (current != null && current != Object.class) {
            hierarchy.add(0, current);
            current = current.getSuperclass();
        }

        for (Class<?> type : hierarchy) {

            for (Field field : type.getDeclaredFields()) {

                ImportHash ann =
                        field.getAnnotation(ImportHash.class);

                if (ann == null) {
                    continue;
                }

                if (field.getType() != String.class) {
                    continue;
                }

                field.setAccessible(true);

                Object value = field.get(entity);

                String raw = value == null
                        ? ""
                        : value.toString();

                // Password trống: tạo mật khẩu ngẫu nhiên.
                if (raw.isBlank()) {

                    String temporaryPassword =
                            UUID.randomUUID().toString();

                    field.set(
                            entity,
                            passwordEncoder.encode(temporaryPassword)
                    );

                } else if (!isHashed(raw)) {

                    field.set(
                            entity,
                            passwordEncoder.encode(raw)
                    );
                }
            }
        }
    }

    private boolean isHashed(String value) {
        return value.startsWith("$2");
    }
}
