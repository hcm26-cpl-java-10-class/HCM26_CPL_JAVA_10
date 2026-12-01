package com.example.starter_project_2025;

import com.example.starter_project_2025.system.rbac.userreport.UserManagementReportService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@org.springframework.test.context.ActiveProfiles("test")
@SpringBootTest
class StarterProject2025ApplicationTests {

	@Autowired
	private UserManagementReportService userManagementReportService;
	@Autowired
	private UserRepository userRepository;

	@Test
	void contextLoads() {
	}

	@Test
	void userManagementReportQueriesRunAgainstTheConfiguredDatabase() {
		org.junit.jupiter.api.Assertions.assertEquals(
				12, userManagementReportService.getReport().monthlyRegistrations().size());
	}

	@Test
	@Transactional
	void persistsRegularAccountsWithGuestFlagDisabledWhenMapperLeavesItNull() {
		User user = User.builder()
				.email("guest-flag-test-" + UUID.randomUUID() + "@example.com")
				.firstName("Test")
				.passwordHash("not-a-real-password")
				.isGuest(null)
				.build();

		User saved = userRepository.saveAndFlush(user);

		org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, saved.getIsGuest());
	}

}
