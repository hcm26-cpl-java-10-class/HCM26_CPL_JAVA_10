package com.example.starter_project_2025.system.demo.session;

import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class SessionContextMigrationTest {
    @Test
    void preservesExistingRowsAndStoresExplicitSources() throws Exception {
        var dataSource = new JdbcDataSource();
        dataSource.setURL("jdbc:h2:mem:session_migration_" + UUID.randomUUID());
        try (var connection = dataSource.getConnection(); var sql = connection.createStatement()) {
            sql.execute("create table sessions (id bigint primary key, class_id bigint not null)");
            sql.execute("insert into sessions values (1, 42)");
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/manual/session-context-source.sql"));
            sql.execute("insert into sessions values (2, 42, 'INTERNAL'), (3, 42, 'EXTERNAL')");

            try (var rows = sql.executeQuery("select class_id, context_source from sessions order by id")) {
                assertTrue(rows.next());
                assertEquals(42, rows.getLong("class_id"));
                assertNull(rows.getString("context_source"));
                assertTrue(rows.next());
                assertEquals("INTERNAL", rows.getString("context_source"));
                assertTrue(rows.next());
                assertEquals("EXTERNAL", rows.getString("context_source"));
                assertFalse(rows.next());
            }
        }
    }
}
