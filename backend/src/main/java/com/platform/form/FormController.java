package com.platform.form;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.application.ApplicationRepository;
import com.platform.application.ApplicationEntity;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.form.FormDtos.*;
import com.platform.common.dto.PageResponse;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import com.platform.common.id.TenDigitId;
import com.platform.org.AccessService;
import com.platform.org.Role;

@RestController
@RequestMapping("/api/v1")
public class FormController {
    private final FormRepository forms;
    private final ApplicationRepository applications;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final AccessService access;

    public FormController(FormRepository forms, ApplicationRepository applications,
                          JdbcTemplate jdbc, ObjectMapper mapper, AccessService access) {
        this.access = access;
        this.forms = forms;
        this.applications = applications;
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @GetMapping("/applications/{applicationId}/forms")
    public PageResponse<Response> list(@PathVariable Long applicationId, Pageable pageable) {
        access.requireForApplication(applicationId, Role.VIEWER);
        Page<FormEntity> page = forms.findByApplicationId(applicationId, pageable);
        return PageResponse.from(page.map(Response::from));
    }

    @PostMapping("/applications/{applicationId}/forms")
    public Response create(@PathVariable Long applicationId, @Valid @RequestBody CreateRequest request) {
        access.requireForApplication(applicationId, Role.BUILDER);
        ApplicationEntity app = applications.findById(applicationId)
            .orElseThrow(() -> new ResourceNotFoundException("Application", applicationId));
        FormEntity form = new FormEntity();
        form.setApplication(app);
        form.setName(request.name());
        form.setDescription(request.description());
        form = forms.save(form);
        jdbc.update("INSERT INTO form_versions(id,form_id,version_number,status,schema_json) VALUES (?,?,1,'DRAFT','[]'::jsonb)",
            TenDigitId.next(), form.getId());
        return Response.from(form);
    }

    @GetMapping("/forms/{formId}")
    public Response get(@PathVariable Long formId) {
        access.requireForForm(formId, Role.VIEWER);
        return forms.findById(formId).map(Response::from)
            .orElseThrow(() -> new ResourceNotFoundException("Form", formId));
    }

    private String latestSchema(Long formId) {
        List<String> rows = jdbc.queryForList(
            "SELECT schema_json::varchar FROM form_versions WHERE form_id=? ORDER BY CASE WHEN status='DRAFT' THEN 1 ELSE 0 END DESC, version_number DESC LIMIT 1",
            String.class, formId);
        return rows.isEmpty() ? "[]" : rows.get(0);
    }

    private Long ensureDraft(Long formId) {
        List<Long> ids = jdbc.queryForList(
            "SELECT id FROM form_versions WHERE form_id=? AND status='DRAFT' ORDER BY version_number DESC LIMIT 1",
            Long.class, formId);
        if (!ids.isEmpty()) {
            return ids.get(0);
        }
        String schema = latestSchema(formId);
        jdbc.update(
            "INSERT INTO form_versions(id,form_id,version_number,status,schema_json) SELECT ?, ?, COALESCE(MAX(version_number),0)+1, 'DRAFT', ?::jsonb FROM form_versions WHERE form_id=?",
            TenDigitId.next(), formId, schema, formId);
        return jdbc.queryForObject(
            "SELECT id FROM form_versions WHERE form_id=? AND status='DRAFT' ORDER BY version_number DESC LIMIT 1",
            Long.class, formId);
    }

    private JsonNode parseSchema(String json) {
        try {
            JsonNode node = mapper.readTree(json);
            return node.isTextual() ? mapper.readTree(node.asText()) : node;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid form schema");
        }
    }

    @GetMapping("/forms/{formId}/schema")
    public Object schema(@PathVariable Long formId) {
        access.requireForForm(formId, Role.VIEWER);
        if (!forms.existsById(formId)) {
            throw new ResourceNotFoundException("Form", formId);
        }
        return parseSchema(latestSchema(formId));
    }

    @GetMapping("/forms/{formId}/published-schema")
    public Object publishedSchema(@PathVariable Long formId) {
        access.requireForForm(formId, Role.VIEWER);
        return loadPublishedSchema(formId);
    }

    /** No access check: callers must authorize (the public endpoint exposes published forms by design). */
    public Object loadPublishedSchema(Long formId) {
        FormEntity form = forms.findById(formId)
            .orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        if (form.getPublishedVersion() == null) {
            throw new IllegalArgumentException("Form has no published version");
        }
        List<String> rows = jdbc.queryForList(
            "SELECT schema_json::varchar FROM form_versions WHERE form_id=? AND version_number=?",
            String.class, formId, form.getPublishedVersion());
        return parseSchema(rows.isEmpty() ? "[]" : rows.get(0));
    }
    @PutMapping("/forms/{formId}")
    public Response update(@PathVariable Long formId, @Valid @RequestBody UpdateRequest request) {
        access.requireForForm(formId, Role.BUILDER);
        FormEntity form = forms.findById(formId)
            .orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        form.setName(request.name());
        form.setDescription(request.description());
        String schema;
        try {
            schema = mapper.writeValueAsString(request.fields());
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid form schema");
        }
        Long versionId = ensureDraft(formId);
        jdbc.update("UPDATE form_versions SET schema_json=?::jsonb, updated_at=now() WHERE id=?", schema, versionId);
        return Response.from(forms.save(form));
    }

    public record RenameRequest(@jakarta.validation.constraints.NotBlank String name, String description) {}

    @PatchMapping("/forms/{formId}")
    public Response rename(@PathVariable Long formId, @Valid @RequestBody RenameRequest request) {
        access.requireForForm(formId, Role.BUILDER);
        FormEntity form = forms.findById(formId)
            .orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        form.setName(request.name().trim());
        if (request.description() != null) form.setDescription(request.description());
        return Response.from(forms.save(form));
    }

    @PostMapping("/forms/{formId}/publish")
    public Response publish(@PathVariable Long formId) {
        access.requireForForm(formId, Role.BUILDER);
        FormEntity form = forms.findById(formId)
            .orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        Long draftId = ensureDraft(formId);
        jdbc.update("UPDATE form_versions SET status='PUBLISHED', published_at=now(), updated_at=now() WHERE id=?", draftId);
        Integer version = jdbc.queryForObject("SELECT version_number FROM form_versions WHERE id=?", Integer.class, draftId);
        form.setPublishedVersion(version);
        form.setStatus("PUBLISHED");
        return Response.from(forms.save(form));
    }
}