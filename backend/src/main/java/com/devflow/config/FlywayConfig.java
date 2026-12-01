package com.devflow.config;

import org.springframework.boot.autoconfigure.flyway.FlywayConfigurationCustomizer;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

/**
 * Allows the optional migration account variables to be present but blank.
 * A blank value falls back to the normal datasource credentials, which keeps
 * the simple local setup working while still supporting a separate DDL login.
 */
@Configuration
public class FlywayConfig {

    @Bean
    public FlywayConfigurationCustomizer flywayCredentialFallback(DataSourceProperties dataSourceProperties) {
        return configuration -> {
            if (!StringUtils.hasText(configuration.getUser())
                    && StringUtils.hasText(dataSourceProperties.getUrl())) {
                configuration.dataSource(dataSourceProperties.getUrl(),
                        dataSourceProperties.getUsername(), dataSourceProperties.getPassword());
            }
        };
    }
}
