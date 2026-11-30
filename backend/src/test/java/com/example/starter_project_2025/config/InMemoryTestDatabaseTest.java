package com.example.starter_project_2025.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ContextCustomizerFactory;

import javax.sql.DataSource;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.core.io.support.SpringFactoriesLoader.loadFactories;

class InMemoryTestDatabaseTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(DataSourceAutoConfiguration.class))
            .withInitializer(context -> loadFactories(ContextCustomizerFactory.class, getClass().getClassLoader())
                    .stream()
                    .filter(InMemoryTestDatabase.class::isInstance)
                    .findFirst()
                    .orElseThrow()
                    .createContextCustomizer(getClass(), List.of())
                    .customizeContext(context, null));

    @Test
    void permitsAnIsolatedDataSource() {
        runner.withPropertyValues("spring.datasource.url=jdbc:h2:mem:guard_test;DB_CLOSE_DELAY=-1")
                .run(context -> assertThat(new JdbcTemplate(context.getBean(DataSource.class))
                        .queryForObject("select 1", Integer.class)).isEqualTo(1));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "spring.datasource.url=jdbc:h2:file:./unused-test-database",
            "spring.datasource.url=jdbc:h2:tcp://invalid.test/unused",
            "spring.datasource.url=jdbc:postgresql://invalid.test/unused",
            "spring.datasource.hikari.jdbc-url=jdbc:h2:file:./unused-test-database",
            "spring.datasource.url=jdbc:h2:mem:guard_test;INIT=SELECT 1",
            "spring.datasource.jndi-name=jdbc/unused"
    })
    void rejectsUnsafeSettingsBeforeCreatingTheDataSource(String property) {
        runner.withPropertyValues("spring.datasource.url=jdbc:h2:mem:guard_test", property)
                .run(context -> assertThat(context.getStartupFailure())
                        .isInstanceOf(IllegalStateException.class)
                        .hasMessageContaining("Unsafe test datasource setting:")
                        .hasMessageContaining(property.substring(0, property.indexOf('=')))
                        .hasMessageNotContaining("jdbc:"));
    }
}
