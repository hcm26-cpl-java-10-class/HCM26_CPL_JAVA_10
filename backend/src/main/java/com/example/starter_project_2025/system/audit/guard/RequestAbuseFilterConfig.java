package com.example.starter_project_2025.system.audit.guard;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class RequestAbuseFilterConfig {

    @Bean
    public RequestAbuseFilter requestAbuseFilter(
            RequestAbuseDetector detector,
            SecurityAlertService alertService,
            IpBlockService ipBlockService
    ) {
        return new RequestAbuseFilter(detector, alertService, ipBlockService);
    }
}
