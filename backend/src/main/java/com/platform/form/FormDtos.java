package com.platform.form;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;

public class FormDtos {
    public record CreateRequest(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 4000) String description
    ) {}
    public record UpdateRequest(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 4000) String description,
        @Size(max = 500) List<Field> fields
    ) {}
    public record Field(
        @NotBlank @Size(max = 100) String key,
        @NotBlank @Size(max = 200) String label,
        @NotBlank String type,
        Map<String, Object> configuration,
        int displayOrder
    ) {}
    public record Response(Long id, Long applicationId, String name, String description,
                           String status, Integer publishedVersion) {
        public static Response from(FormEntity form) {
            return new Response(form.getId(), form.getApplication().getId(), form.getName(),
                form.getDescription(), form.getStatus(), form.getPublishedVersion());
        }
    }
}
