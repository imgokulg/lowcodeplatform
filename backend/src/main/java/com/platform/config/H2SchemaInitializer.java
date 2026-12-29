package com.platform.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

@Configuration
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.h2.Driver")
public class H2SchemaInitializer {

    @Bean
    ApplicationRunner initializeDynamicTables(JdbcTemplate jdbc) {
        return args -> {
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS form_versions (
                    id BIGINT PRIMARY KEY,
                    form_id BIGINT NOT NULL,
                    version_number INTEGER NOT NULL,
                    schema_json JSON DEFAULT '[]',
                    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
                    published_at TIMESTAMP,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(form_id, version_number)
                )
                """);
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS form_fields (
                    id BIGINT PRIMARY KEY,
                    form_version_id BIGINT NOT NULL,
                    field_key VARCHAR(100) NOT NULL,
                    label VARCHAR(200) NOT NULL,
                    field_type VARCHAR(30) NOT NULL,
                    configuration_json JSON DEFAULT '{}',
                    display_order INTEGER NOT NULL DEFAULT 0,
                    UNIQUE(form_version_id, field_key)
                )
                """);
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS records (
                    id BIGINT PRIMARY KEY,
                    application_id BIGINT,
                    form_id BIGINT,
                    form_version INTEGER,
                    payload JSON DEFAULT '{}',
                    created_by BIGINT,
                    updated_by BIGINT,
                    version INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """);
            for (String column : new String[] {"created_by_name VARCHAR(255)", "updated_by_name VARCHAR(255)", "submitted_ip VARCHAR(64)"})
                jdbc.execute("ALTER TABLE records ADD COLUMN IF NOT EXISTS " + column);
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS reports (
                    id BIGINT PRIMARY KEY,
                    application_id BIGINT,
                    form_id BIGINT,
                    name VARCHAR(200) NOT NULL,
                    report_type VARCHAR(30) NOT NULL,
                    configuration_json JSON DEFAULT '{}',
                    version INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """);
        };
    }
}
