
package com.example.starter_project_2025.system.exam.code;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

@Component
public class Judge0HealthIndicator implements HealthIndicator {

    private final RestTemplate restTemplate;
    private final String baseUrl;
    private final String token;

    public Judge0HealthIndicator(
            @Value("${code.judge.url:http://localhost:2358}") String baseUrl,
            @Value("${code.judge.token:}") String token) {

        SimpleClientHttpRequestFactory factory =
                new SimpleClientHttpRequestFactory();

        factory.setConnectTimeout(2000);
        factory.setReadTimeout(2000);

        this.restTemplate = new RestTemplate(factory);

        this.baseUrl = baseUrl.endsWith("/")
                ? baseUrl.substring(0, baseUrl.length() - 1)
                : baseUrl;

        this.token = token;
    }

    @Override
    public Health health() {

        HttpHeaders headers = new HttpHeaders();

        if (token != null && !token.isBlank()) {
            headers.set("X-Auth-Token", token);
        }

        try {
            restTemplate.exchange(
                    baseUrl + "/system_info",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    String.class
            );

            return Health.up()
                    .withDetail("url", baseUrl)
                    .withDetail("message", "Judge0 API is reachable")
                    .build();

        } catch (Exception e) {

            return Health.down()
                    .withDetail("url", baseUrl)
                    .withDetail("error", e.getClass().getSimpleName())
                    .withDetail("message", e.getMessage())
                    .build();
        }
    }
}
