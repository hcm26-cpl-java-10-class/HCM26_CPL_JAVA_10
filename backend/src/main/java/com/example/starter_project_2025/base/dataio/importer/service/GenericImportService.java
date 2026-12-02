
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
import java.util.function.Consumer;

@Service
@RequiredArgsConstructor
public class GenericImportService implements ImportService {

    private static final int FIRST_DATA_ROW = 2;
    private static final int MAX_ERROR_MESSAGE_LENGTH = 500;

    private final ParserFactory parserFactory;
    private final GenericImportMapper mapper;
    private final PasswordEncoder passwordEncoder;
    private final PlatformTransactionManager transactionManager;

    // Import từng dòng, dòng lỗi không ảnh hưởng dòng khác.
    @Override
    public <T, ID> ImportResult importFile(
            MultipartFile file,
            Class<T> entityClass,
            JpaRepository<T, ID> repository) {
        return importFile(file, entityClass, repository, null);
    }

    @Override
    public <T, ID> ImportResult importFile(
            MultipartFile file,
            Class<T> entityClass,
            JpaRepository<T, ID> repository,
            Consumer<T> afterSave) {

        ImportResult result = new ImportResult();

        List<Map<String, String>> rows;

        try {
            rows = parse(file);
        } catch (Exception e) {
            throw new RuntimeException("Import failed", e);
        }

        int rowIndex = FIRST_DATA_ROW;

        for (Map<String, String> row : rows) {

            // Bỏ qua dòng Excel hoàn toàn trống.
            if (isEmptyRow(row)) {
                rowIndex++;
                continue;
            }

            try {
                T entity = toEntity(row, entityClass);
                if (afterSave == null) {
                    repository.save(entity);
                } else {
                    new TransactionTemplate(transactionManager)
                            .executeWithoutResult(status -> {
                                T saved = repository.save(entity);
                                afterSave.accept(saved);
                            });
                }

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

    // Import toàn bộ dữ liệu trong một transaction.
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

        // Lưu các entity hợp lệ trước khi ghi vào database.
        List<T> entities = new ArrayList<>();

        // Lưu số dòng Excel tương ứng với từng entity.
        List<Integer> entityRows = new ArrayList<>();

        int rowIndex = FIRST_DATA_ROW;
        int totalRows = 0;

        // Bước 1: Đọc và kiểm tra toàn bộ dữ liệu.
        for (Map<String, String> row : rows) {

            if (isEmptyRow(row)) {
                rowIndex++;
                continue;
            }

            totalRows++;

            try {
                entities.add(toEntity(row, entityClass));
                entityRows.add(rowIndex);

            } catch (Exception e) {

                result.getErrors().add(
                        new RowError(rowIndex, rootMessage(e))
                );
            }

            rowIndex++;
        }

        // Nếu có lỗi dữ liệu thì không lưu bất kỳ dòng nào.
        if (!result.getErrors().isEmpty()) {

            result.setSuccessCount(0);
            result.setFailureCount(totalRows);

            return result;
        }

        // Bước 2: Lưu tất cả entity trong một transaction.
        try {

            new TransactionTemplate(transactionManager)
                    .executeWithoutResult(status -> {

                        for (int i = 0; i < entities.size(); i++) {

                            try {

                                repository.saveAndFlush(entities.get(i));

                            } catch (Exception e) {

                                throw new RowPersistenceException(
                                        entityRows.get(i),
                                        e
                                );
                            }
                        }
                    });

        } catch (RowPersistenceException e) {

            result.setSuccessCount(0);
            result.setFailureCount(totalRows);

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

    // Đọc dữ liệu từ file Excel hoặc CSV.
    private List<Map<String, String>> parse(
            MultipartFile file) throws Exception {

        FileParser parser = parserFactory.getParser(
                file.getOriginalFilename()
        );

        return parser.parse(file.getInputStream());
    }

    // Chuyển dữ liệu Excel thành entity.
    private <T> T toEntity(
            Map<String, String> row,
            Class<T> entityClass) throws IllegalAccessException {

        T entity = mapper.map(row, entityClass);

        applyHash(entity);

        return entity;
    }

    // Kiểm tra dòng Excel có hoàn toàn trống hay không.
    private boolean isEmptyRow(Map<String, String> row) {

        if (row == null || row.isEmpty()) {
            return true;
        }

        return row.values().stream()
                .allMatch(value -> value == null || value.isBlank());
    }

    // Lấy thông báo lỗi gốc.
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

    // Exception dùng để xác định dòng Excel lưu thất bại.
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
     * Xử lý các trường có annotation ImportHash.
     * Nếu mật khẩu trống thì tạo mật khẩu ngẫu nhiên.
     * Nếu mật khẩu chưa mã hóa thì mã hóa trước khi lưu.
     */
    private void applyHash(Object entity)
            throws IllegalAccessException {

        List<Class<?>> hierarchy = new ArrayList<>();

        Class<?> current = entity.getClass();

        // Lấy cả các class cha, ví dụ Student kế thừa User.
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
                        : value.toString().trim();

                // Password trống: tạo mật khẩu ngẫu nhiên.
                if (raw.isBlank()) {

                    String temporaryPassword =
                            UUID.randomUUID().toString();

                    field.set(
                            entity,
                            passwordEncoder.encode(temporaryPassword)
                    );

                } else if (!isHashed(raw)) {

                    // Password có giá trị: mã hóa trước khi lưu.
                    field.set(
                            entity,
                            passwordEncoder.encode(raw)
                    );
                }
            }
        }
    }

    // Kiểm tra mật khẩu đã được mã hóa BCrypt.
    private boolean isHashed(String value) {

        return value.startsWith("$2a$")
                || value.startsWith("$2b$")
                || value.startsWith("$2y$");
    }
}
