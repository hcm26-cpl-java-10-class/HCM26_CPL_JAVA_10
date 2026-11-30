package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.dataio.exporter.service.ExportService;
import com.example.starter_project_2025.base.dataio.importer.service.ImportService;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.JwtAuthenticationFilter;
import com.example.starter_project_2025.security.UserDetailsServiceImpl;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.oauth2.client.servlet.OAuth2ClientAutoConfiguration;
import org.springframework.boot.autoconfigure.security.oauth2.resource.servlet.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ActiveProfiles("test")
@WebMvcTest(
        value = TechnicalGroupController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = JwtAuthenticationFilter.class
        ),
        excludeAutoConfiguration = {
                SecurityAutoConfiguration.class,
                SecurityFilterAutoConfiguration.class,
                UserDetailsServiceAutoConfiguration.class,
                OAuth2ClientAutoConfiguration.class,
                OAuth2ResourceServerAutoConfiguration.class
        }
)
@AutoConfigureMockMvc(addFilters = false)
class TechnicalGroupControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private TechnicalGroupService technicalGroupService;

    @MockBean
    private TechnicalGroupRepository technicalGroupRepository;

    @MockBean
    private ExportService exportService;

    @MockBean
    private ImportService importService;

    @MockBean
    private RefreshTokenService refreshTokenService;

    @MockBean
    private UserDetailsServiceImpl userDetailsService;

    private TechnicalGroupDTO sampleDto;

    @BeforeEach
    void setUp() {
        sampleDto = TechnicalGroupDTO.builder()
                .code("JAVA")
                .name("Java")
                .description("Java backend track")
                .displayOrder(1)
                .topicCount(2L)
                .programCount(1L)
                .build();
        sampleDto.setId(1L);
        sampleDto.setIsActive(true);
    }

    @Test
    @DisplayName("GET /api/technical-groups - returns paginated technical groups")
    void getAll_ReturnsPage() throws Exception {
        when(technicalGroupService.getAll(any(Pageable.class), any(), any()))
                .thenReturn(new PageImpl<>(List.of(sampleDto)));

        mockMvc.perform(get("/api/technical-groups"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].code").value("JAVA"))
                .andExpect(jsonPath("$.content[0].name").value("Java"))
                .andExpect(jsonPath("$.content[0].topicCount").value(2));
    }

    @Test
    @DisplayName("GET /api/technical-groups/active - returns active technical groups")
    void getActiveGroups_ReturnsList() throws Exception {
        when(technicalGroupService.getActiveGroups()).thenReturn(List.of(sampleDto));

        mockMvc.perform(get("/api/technical-groups/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("JAVA"))
                .andExpect(jsonPath("$[0].name").value("Java"));
    }

    @Test
    @DisplayName("POST /api/technical-groups - creates group with valid payload")
    void create_ValidPayload_ReturnsDto() throws Exception {
        when(technicalGroupService.create(any(TechnicalGroupDTO.class))).thenReturn(sampleDto);

        mockMvc.perform(post("/api/technical-groups")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleDto)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("JAVA"));
    }

    @Test
    @DisplayName("POST /api/technical-groups - returns 400 on invalid code or numeric-only name")
    void create_InvalidPayload_ReturnsBadRequest() throws Exception {
        TechnicalGroupDTO invalid = TechnicalGroupDTO.builder()
                .code("bad code!")
                .name("12345")
                .build();

        mockMvc.perform(post("/api/technical-groups")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalid)))
                .andExpect(status().isBadRequest());

        verify(technicalGroupService, never()).create(any());
    }

    @Test
    @DisplayName("PUT /api/technical-groups/{id} - updates group")
    void update_ValidPayload_ReturnsUpdatedDto() throws Exception {
        sampleDto.setName("Java Platform");
        when(technicalGroupService.update(eq(1L), any(TechnicalGroupDTO.class))).thenReturn(sampleDto);

        mockMvc.perform(put("/api/technical-groups/{id}", 1L)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleDto)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Java Platform"));
    }

    @Test
    @DisplayName("PATCH /api/technical-groups/{id}/status - toggles active status")
    void changeStatus_ReturnsUpdatedDto() throws Exception {
        sampleDto.setIsActive(false);
        when(technicalGroupService.changeStatus(1L, false)).thenReturn(sampleDto);

        mockMvc.perform(patch("/api/technical-groups/{id}/status", 1L).param("active", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isActive").value(false));
    }

    @Test
    @DisplayName("GET /api/technical-groups/{id}/is-referenced - returns reference check flag")
    void isReferenced_ReturnsBoolean() throws Exception {
        when(technicalGroupService.isReferenced(1L)).thenReturn(true);

        mockMvc.perform(get("/api/technical-groups/{id}/is-referenced", 1L))
                .andExpect(status().isOk())
                .andExpect(content().string("true"));
    }

    @Test
    @DisplayName("DELETE /api/technical-groups/{id} - returns 204 when deletable, 400 when referenced")
    void delete_HandlesDeletableAndReferenced() throws Exception {
        doNothing().when(technicalGroupService).delete(2L);
        doThrow(new BadRequestException("Cannot delete technical group"))
                .when(technicalGroupService).delete(1L);

        mockMvc.perform(delete("/api/technical-groups/{id}", 2L))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/technical-groups/{id}", 1L))
                .andExpect(status().isBadRequest());
    }
}
