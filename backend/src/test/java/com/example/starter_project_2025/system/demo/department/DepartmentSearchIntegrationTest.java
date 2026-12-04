package com.example.starter_project_2025.system.demo.department;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(properties = "spring.datasource.url=jdbc:h2:mem:department_search;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class DepartmentSearchIntegrationTest {

    @Autowired
    private DepartmentRepository departmentRepository;

    private final DepartmentServiceImpl searchService = new DepartmentServiceImpl(
            null, null, null, null, null, null, null, null, null, null, null
    );

    @Test
    void searchMatchesPartialDepartmentNameWithoutCaseSensitivity() {
        Department department = departmentRepository.saveAndFlush(Department.builder()
                .name("Phòng Phát triển FPT")
                .code("FPT-DEV")
                .description("Training and people operations")
                .build());

        assertThat(search("  PHÁT TRIỂN  "))
                .containsExactly(department);
    }

    @Test
    void searchTreatsSqlWildcardsAsLiteralCharacters() {
        Department matching = departmentRepository.saveAndFlush(Department.builder()
                .name("Research 100% Unit")
                .code("R-100")
                .build());
        departmentRepository.saveAndFlush(Department.builder()
                .name("Research 1000 Unit")
                .code("R-1000")
                .build());

        assertThat(search("100%"))
                .containsExactly(matching);
    }

    private List<Department> search(String keyword) {
        Specification<Department> specification = searchService.buildSearchSpec(keyword);
        return departmentRepository.findAll(specification);
    }
}
