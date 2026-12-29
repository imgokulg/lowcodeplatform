package com.platform.application;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;

public class ApplicationDtos {
    public record CreateRequest(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 4000) String description,
        @jakarta.validation.constraints.NotNull Long organizationId
    ) {}
    public record UpdateRequest(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 4000) String description
    ) {}
    public record Response(Long id, Long organizationId, String organizationName, String myRole, String name,
                           String description, String status,
                           OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        public static Response from(ApplicationEntity app, com.platform.org.Role role) {
            return new Response(app.getId(), app.getOrganization().getId(), app.getOrganization().getName(),
                role == null ? null : role.name(), app.getName(), app.getDescription(), app.getStatus(),
                app.getCreatedAt(), app.getUpdatedAt());
        }
    }
}