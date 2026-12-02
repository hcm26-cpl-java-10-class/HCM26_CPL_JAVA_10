package com.example.starter_project_2025.system.project.template.repository;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class TemplateCategoryRepository {
    private final JdbcTemplate jdbc;

    public record Category(String name, String source, long templateCount) {
        public boolean editable() {
            return "TENANT".equals(source) && templateCount == 0;
        }
    }

    public List<Category> findAll(Long tenantId) {
        Map<String, Category> categories = new LinkedHashMap<>();
        jdbc.query("""
                SELECT option_value, tenant_scope_id FROM project_template_catalog
                WHERE option_kind = 'DOMAIN' AND tenant_scope_id IN (0, ?)
                ORDER BY tenant_scope_id
                """, (org.springframework.jdbc.core.RowCallbackHandler) row -> {
            String name = row.getString("option_value");
            categories.put(name, new Category(name,
                    row.getLong("tenant_scope_id") == 0 ? "SHARED" : "TENANT", 0));
        }, tenantId);
        // Include legacy and archived template values without changing existing templates.
        jdbc.query("""
                SELECT category, COUNT(*) AS usage_count FROM project_templates
                WHERE (tenant_id = ? OR tenant_id IS NULL) AND category IS NOT NULL AND TRIM(category) <> ''
                GROUP BY category
                """, (org.springframework.jdbc.core.RowCallbackHandler) row -> {
            String name = row.getString("category");
            Category existing = categories.get(name);
            categories.put(name, new Category(name, existing == null ? "IN_USE" : existing.source(),
                    row.getLong("usage_count")));
        }, tenantId);
        return List.copyOf(categories.values());
    }

    public void lockTenant(Long tenantId) {
        // Serialize catalogue mutations, including case-insensitive duplicate checks.
        jdbc.queryForObject("SELECT tenant_id FROM tenants WHERE tenant_id = ? FOR UPDATE", Long.class, tenantId);
    }

    public void insert(Long tenantId, String name) {
        jdbc.update("""
                INSERT INTO project_template_catalog (option_kind, tenant_scope_id, option_value, label, sort_order)
                VALUES ('DOMAIN', ?, ?, ?, 0)
                """, tenantId, name, name);
    }

    public int rename(Long tenantId, String original, String name) {
        return jdbc.update("""
                UPDATE project_template_catalog SET option_value = ?, label = ?
                WHERE option_kind = 'DOMAIN' AND tenant_scope_id = ? AND option_value = ?
                """, name, name, tenantId, original);
    }

    public int delete(Long tenantId, String name) {
        return jdbc.update("""
                DELETE FROM project_template_catalog
                WHERE option_kind = 'DOMAIN' AND tenant_scope_id = ? AND option_value = ?
                """, tenantId, name);
    }
}
