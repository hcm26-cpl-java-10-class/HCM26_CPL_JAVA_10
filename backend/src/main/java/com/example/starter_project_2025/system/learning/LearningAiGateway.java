package com.example.starter_project_2025.system.learning;

import com.example.starter_project_2025.system.exam.ai.AiGradingProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.function.Function;

@Service
@RequiredArgsConstructor
@Slf4j
public class LearningAiGateway {
    private static final long COOLDOWN_NANOS = Duration.ofSeconds(30).toNanos();
    private static final String DEFAULT_GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
    private static final String DEFAULT_MODEL = "gemini-3.5-flash-lite";

    private final AiGradingProperties properties;
    private final ObjectMapper mapper;
    private final Semaphore providerSlots = new Semaphore(4);
    // A null deadline represents an in-flight request.
    private final Map<Long, Long> nextRequestAt = new HashMap<>();

    public boolean isAvailable() {
        return properties.isEnabled() && StringUtils.hasText(properties.getApiKey());
    }

    @PostConstruct
    void logConfiguration() {
        log.info("Learning AI configuration: configured={}, model={}. Backend settings: AI_ENABLED, GEMINI_API_KEY, AI_API_KEY.",
                isAvailable(), properties.getModel());
    }

    public <T> T generate(Long userId, String prompt, Object evidence, Function<JsonNode, T> parse) {
        if (!isAvailable()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Learning AI is unavailable");
        }
        if (!providerSlots.tryAcquire()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Learning AI is busy");
        }
        try {
            reserveRequest(userId);
            try {
                return parse.apply(requestWithRetry(prompt, mapper.writeValueAsString(evidence)));
            } catch (ResponseStatusException failure) {
                throw failure;
            } catch (RestClientResponseException failure) {
                int status = failure.getStatusCode().value();
                log.warn("Learning AI provider returned HTTP {}", status);
                String message = switch (status) {
                    case 400 -> "The AI provider rejected the request. Check the backend API key and model settings.";
                    case 401, 403 -> "The AI provider refused access. Check the backend API key and its permissions.";
                    case 404 -> "The configured AI model or endpoint was not found. Check AI_MODEL and AI_ENDPOINT on the backend.";
                    case 429 -> "The AI provider is rate-limiting requests. Check quota or try again later.";
                    case 500, 502, 503, 504 -> "The AI provider returned a temporary error (HTTP " + status
                            + "). Please try again or build a rule-based suggestion.";
                    default -> "The AI provider did not accept the request (HTTP " + status + ").";
                };
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, message);
            } catch (ResourceAccessException failure) {
                log.warn("Learning AI provider could not be reached or timed out");
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "The backend could not reach the AI provider or the request timed out. Try again later.");
            } catch (IOException | RuntimeException failure) {
                log.warn("Learning AI request failed ({})", failure.getClass().getSimpleName());
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The AI provider did not return a valid response");
            } finally {
                finishRequest(userId);
            }
        } finally {
            providerSlots.release();
        }
    }

    private JsonNode requestWithRetry(String prompt, String input) throws IOException {
        try {
            return executeJsonRequest(prompt, input);
        } catch (RestClientResponseException failure) {
            int status = failure.getStatusCode().value();
            if (status != 500 && status != 502 && status != 503 && status != 504) {
                throw failure;
            }
            log.info("Learning AI provider returned HTTP {}; retrying once", status);
            try {
                Thread.sleep(750);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI request was interrupted");
            }
            return executeJsonRequest(prompt, input);
        }
    }

    private JsonNode executeJsonRequest(String prompt, String input) throws IOException {
        RestTemplate restTemplate = buildRestTemplate();
        String endpoint = StringUtils.hasText(properties.getEndpoint())
                ? properties.getEndpoint().trim()
                : DEFAULT_GEMINI_ENDPOINT;
        boolean isGemini = isGeminiEndpoint(endpoint);
        String rawResponse = isGemini
                ? callGeminiNative(restTemplate, endpoint, prompt, input)
                : callOpenAiCompatible(restTemplate, endpoint, prompt, input);
        String contentText = extractContentText(rawResponse, isGemini);
        String cleaned = cleanJsonContent(contentText);
        if (!StringUtils.hasText(cleaned)) {
            throw new IOException("Empty JSON content from AI provider");
        }
        return mapper.readTree(cleaned);
    }

    RestTemplate buildRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        int timeoutMs = Math.max(1, properties.getTimeoutSeconds()) * 1000;
        factory.setConnectTimeout(timeoutMs);
        factory.setReadTimeout(timeoutMs);
        return new RestTemplate(factory);
    }

    private boolean isGeminiEndpoint(String endpoint) {
        return endpoint != null && endpoint.contains("generativelanguage.googleapis.com");
    }

    private String resolveGeminiUrl(String endpoint) {
        String base = endpoint.replaceAll("/+$", "");
        if (base.contains(":generateContent")) {
            return base;
        }
        String model = StringUtils.hasText(properties.getModel())
                ? properties.getModel().trim()
                : DEFAULT_MODEL;
        if (model.startsWith("models/")) {
            model = model.substring("models/".length());
        }
        return base.endsWith("/models")
                ? base + "/" + model + ":generateContent"
                : base + "/models/" + model + ":generateContent";
    }

    private String callGeminiNative(
            RestTemplate restTemplate,
            String endpoint,
            String systemInstruction,
            String userInput
    ) throws IOException {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-goog-api-key", properties.getApiKey().trim());

        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of(
                        "parts", List.of(Map.of("text", systemInstruction))
                ),
                "contents", List.of(
                        Map.of(
                                "role", "user",
                                "parts", List.of(Map.of("text", userInput))
                        )
                ),
                "generationConfig", Map.of(
                        "responseMimeType", "application/json"
                )
        );

        String url = resolveGeminiUrl(endpoint);
        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, headers), String.class);
        if (!response.getStatusCode().is2xxSuccessful() || !StringUtils.hasText(response.getBody())) {
            throw new IOException("Gemini provider returned empty body");
        }
        return response.getBody();
    }

    private String callOpenAiCompatible(
            RestTemplate restTemplate,
            String endpoint,
            String systemInstruction,
            String userInput
    ) throws IOException {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(properties.getApiKey().trim());

        String model = StringUtils.hasText(properties.getModel())
                ? properties.getModel().trim()
                : DEFAULT_MODEL;
        Map<String, Object> body = Map.of(
                "model", model,
                "messages", List.of(
                        Map.of("role", "system", "content", systemInstruction),
                        Map.of("role", "user", "content", userInput)
                ),
                "temperature", 0.2,
                "response_format", Map.of("type", "json_object")
        );

        ResponseEntity<String> response = restTemplate.postForEntity(endpoint, new HttpEntity<>(body, headers), String.class);
        if (!response.getStatusCode().is2xxSuccessful() || !StringUtils.hasText(response.getBody())) {
            throw new IOException("AI provider returned empty body");
        }
        return response.getBody();
    }

    private String extractContentText(String responseJson, boolean isGemini) throws IOException {
        JsonNode root = mapper.readTree(responseJson);
        if (isGemini) {
            JsonNode candidates = root.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                throw new IOException("Invalid Gemini response: missing candidates");
            }
            JsonNode parts = candidates.get(0).path("content").path("parts");
            if (!parts.isArray() || parts.isEmpty()) {
                throw new IOException("Invalid Gemini response: empty parts");
            }
            return parts.get(0).path("text").asText("");
        }
        JsonNode choices = root.path("choices");
        if (!choices.isArray() || choices.isEmpty()) {
            throw new IOException("Invalid AI response: missing choices");
        }
        return choices.get(0).path("message").path("content").asText("");
    }

    private String cleanJsonContent(String content) {
        if (content == null) {
            return "";
        }
        String cleaned = content.trim();
        if (cleaned.startsWith("```json")) {
            cleaned = cleaned.substring(7);
        } else if (cleaned.startsWith("```")) {
            cleaned = cleaned.substring(3);
        }
        if (cleaned.endsWith("```")) {
            cleaned = cleaned.substring(0, cleaned.length() - 3);
        }
        return cleaned.trim();
    }

    private synchronized void reserveRequest(Long userId) {
        long now = System.nanoTime();
        nextRequestAt.values().removeIf(deadline -> deadline != null && deadline - now <= 0);
        if (nextRequestAt.containsKey(userId)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Wait before requesting another plan");
        }
        nextRequestAt.put(userId, null);
    }

    private synchronized void finishRequest(Long userId) {
        nextRequestAt.put(userId, System.nanoTime() + COOLDOWN_NANOS);
    }
}
