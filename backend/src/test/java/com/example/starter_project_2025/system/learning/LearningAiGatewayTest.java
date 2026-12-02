package com.example.starter_project_2025.system.learning;

import com.example.starter_project_2025.system.exam.ai.AiGradingProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class LearningAiGatewayTest {

    private final ObjectMapper mapper = new ObjectMapper();

    private AiGradingProperties configuredProps() {
        AiGradingProperties props = new AiGradingProperties();
        props.setEnabled(true);
        props.setApiKey("test-api-key");
        props.setModel("gemini-3.5-flash-lite");
        props.setEndpoint("https://generativelanguage.googleapis.com/v1beta/models");
        props.setTimeoutSeconds(10);
        return props;
    }

    private LearningAiGateway gatewayWithServer(AiGradingProperties props, RestTemplate restTemplate) {
        return new LearningAiGateway(props, mapper) {
            @Override
            RestTemplate buildRestTemplate() {
                return restTemplate;
            }
        };
    }

    @Test
    void isAvailableDependsOnEnabledAndApiKey() {
        AiGradingProperties props = configuredProps();
        assertTrue(new LearningAiGateway(props, mapper).isAvailable());

        props.setEnabled(false);
        assertFalse(new LearningAiGateway(props, mapper).isAvailable());

        props.setEnabled(true);
        props.setApiKey("   ");
        assertFalse(new LearningAiGateway(props, mapper).isAvailable());
    }

    @Test
    void generateCallsGeminiAndCleansMarkdownJson() {
        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.createServer(restTemplate);
        String expectedUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";
        String geminiPayload = """
                {
                  "candidates": [
                    {
                      "content": {
                        "parts": [
                          {
                            "text": "```json\\n{\\"summary\\":\\"Focus on Java Streams\\",\\"steps\\":[\\"Finish lesson 5\\"]}\\n```"
                          }
                        ]
                      }
                    }
                  ]
                }
                """;
        server.expect(requestTo(expectedUrl))
                .andRespond(withSuccess(geminiPayload, MediaType.APPLICATION_JSON));

        LearningAiGateway gateway = gatewayWithServer(configuredProps(), restTemplate);
        String summary = gateway.generate(1L, "Create plan", Map.of("courses", 1),
                json -> json.path("summary").asText());

        assertEquals("Focus on Java Streams", summary);
        server.verify();
    }

    @Test
    void generateRetriesOnceOnServerError() {
        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.createServer(restTemplate);
        String expectedUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";
        String geminiPayload = """
                {"candidates":[{"content":{"parts":[{"text":"{\\"ok\\":true}"}]}}]}
                """;

        server.expect(times(1), requestTo(expectedUrl))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        server.expect(times(1), requestTo(expectedUrl))
                .andRespond(withSuccess(geminiPayload, MediaType.APPLICATION_JSON));

        LearningAiGateway gateway = gatewayWithServer(configuredProps(), restTemplate);
        boolean ok = gateway.generate(2L, "Prompt", Map.of("k", "v"), json -> json.path("ok").asBoolean());

        assertTrue(ok);
        server.verify();
    }

    @Test
    void generateEnforcesCooldownAfterRequest() {
        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.createServer(restTemplate);
        String expectedUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

        server.expect(requestTo(expectedUrl))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        LearningAiGateway gateway = gatewayWithServer(configuredProps(), restTemplate);
        ResponseStatusException first = assertThrows(ResponseStatusException.class,
                () -> gateway.generate(3L, "Prompt", Map.of(), json -> json));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, first.getStatusCode());

        ResponseStatusException second = assertThrows(ResponseStatusException.class,
                () -> gateway.generate(3L, "Prompt", Map.of(), json -> json));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, second.getStatusCode());
        server.verify();
    }
}
