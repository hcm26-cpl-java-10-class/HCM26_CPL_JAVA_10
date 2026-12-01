package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class UserSmartCreationServiceTest {

    @Test
    void extractsOnlySupportedProfileFieldsAndNormalizesInvalidValuesToNull() throws Exception {
        AiTextClient aiTextClient = mock(AiTextClient.class);
        ObjectMapper objectMapper = new ObjectMapper();
        when(aiTextClient.generateJson(anyString(), anyList(), anyDouble()))
                .thenReturn(objectMapper.readTree("""
                        {
                          "firstName": "An",
                          "lastName": "Nguyen",
                          "username": null,
                          "email": "an@example.com",
                          "employeeCode": null,
                          "phone": "+84901234567",
                          "dateOfBirth": "not-a-date",
                          "gender": "unknown",
                          "description": "Java developer"
                        }
                        """));
        UserSmartCreationService service = new UserSmartCreationService(aiTextClient);

        UserSmartCreationResponse result =
                service.extract(new UserSmartCreationRequest("  CV text  "));

        assertEquals("An", result.firstName());
        assertEquals("Nguyen", result.lastName());
        assertEquals("an@example.com", result.email());
        assertEquals("+84901234567", result.phone());
        assertEquals("Java developer", result.description());
        assertNull(result.username());
        assertNull(result.employeeCode());
        assertNull(result.dateOfBirth());
        assertNull(result.gender());
    }

    @Test
    void returnsNormalizedDateAndGenderWhenTheyAreValid() throws Exception {
        AiTextClient aiTextClient = mock(AiTextClient.class);
        ObjectMapper objectMapper = new ObjectMapper();
        when(aiTextClient.generateJson(anyString(), anyList(), anyDouble()))
                .thenReturn(objectMapper.readTree("""
                        {"dateOfBirth":"2000-01-31","gender":"female"}
                        """));

        UserSmartCreationResponse result = new UserSmartCreationService(aiTextClient)
                .extract(new UserSmartCreationRequest("Gender: female; born 2000-01-31"));

        assertEquals("2000-01-31", result.dateOfBirth());
        assertEquals("FEMALE", result.gender());
    }
}
