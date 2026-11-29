package com.example.starter_project_2025.config;

import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.test.context.ContextConfigurationAttributes;
import org.springframework.test.context.ContextCustomizer;
import org.springframework.test.context.ContextCustomizerFactory;

import java.util.List;
import java.util.regex.Pattern;

public class InMemoryTestDatabase implements ContextCustomizerFactory {
    private static final Pattern MEMORY_URL = Pattern.compile("jdbc:h2:mem:[a-zA-Z0-9_-]+(?:;[^\\r\\n]*)?");
    private static final Pattern INIT_OPTION = Pattern.compile("(?i);\\s*INIT\\s*=");

    private static final ContextCustomizer GUARD = (context, config) ->
            context.addBeanFactoryPostProcessor(factory -> checkDataSource(context));

    @Override
    public ContextCustomizer createContextCustomizer(Class<?> testClass,
            List<ContextConfigurationAttributes> configAttributes) {
        return GUARD;
    }

    private static void checkDataSource(ConfigurableApplicationContext context) {
        Binder properties = Binder.get(context.getEnvironment());
        for (String key : List.of("spring.datasource.url", "spring.datasource.hikari.jdbc-url",
                "spring.flyway.url", "spring.liquibase.url")) {
            properties.bind(key, String.class).ifBound(url -> {
                if (!MEMORY_URL.matcher(url).matches() || INIT_OPTION.matcher(url).find()) {
                    reject(key);
                }
            });
        }
        for (String key : List.of("spring.datasource.jndi-name", "spring.datasource.hikari.data-source-jndi",
                "spring.datasource.hikari.data-source-class-name")) {
            properties.bind(key, String.class).ifBound(value -> reject(key));
        }
    }

    private static void reject(String key) {
        throw new IllegalStateException("Unsafe test datasource setting: " + key
                + ". Spring tests require a named H2 in-memory database.");
    }
}
