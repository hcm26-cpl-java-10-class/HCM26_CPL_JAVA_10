package com.example.starter_project_2025.system.rbac.user;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "app.user-import")
@Getter
@Setter
public class UserImportProperties {

    private int blankRowsToStop = 10;
    private int tailRowsToScan = 1000;
    private int maxDataRows = 10_000;
    private int maxScannedRows = 50_000;
    private long maxXlsFileBytes = 5 * 1024 * 1024;
}
