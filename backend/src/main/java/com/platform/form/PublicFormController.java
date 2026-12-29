package com.platform.form;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.record.RecordController;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import java.util.*;

/** Anonymous access to published forms: view the form and submit entries from the shared URL. */
@RestController
@RequestMapping("/api/v1/public/forms")
public class PublicFormController {
    private final FormRepository forms;
    private final FormController formController;
    private final RecordController recordController;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public PublicFormController(FormRepository forms, FormController formController,
                                RecordController recordController, JdbcTemplate jdbc, ObjectMapper mapper) {
        this.forms = forms; this.formController = formController;
        this.recordController = recordController; this.jdbc = jdbc; this.mapper = mapper;
    }

    private FormEntity published(Long formId) {
        FormEntity form = forms.findById(formId).orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        if (form.getPublishedVersion() == null) throw new ResourceNotFoundException("Form", formId);
        return form;
    }

    @GetMapping("/{formId}")
    public Map<String, Object> get(@PathVariable Long formId) {
        FormEntity form = published(formId);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", form.getId());
        body.put("name", form.getName());
        body.put("description", form.getDescription());
        body.put("fields", formController.loadPublishedSchema(formId));
        return body;
    }

    @GetMapping("/{formId}/lookups/{fieldKey}")
    public List<String> lookup(@PathVariable Long formId, @PathVariable String fieldKey) {
        published(formId);
        JsonNode fields = (JsonNode) formController.loadPublishedSchema(formId);
        for (JsonNode field : fields) {
            if (!fieldKey.equals(field.path("key").asText()) || !"LOOKUP".equals(field.path("type").asText())) continue;
            String source = field.path("configuration").path("sourceFormId").asText("");
            String key = field.path("configuration").path("sourceFieldKey").asText("");
            if (source.isBlank() || key.isBlank()) return List.of();
            Set<String> values = new LinkedHashSet<>();
            for (String payload : jdbc.queryForList(
                "SELECT payload::varchar FROM records WHERE form_id=? ORDER BY created_at DESC LIMIT 500",
                String.class, Long.parseLong(source))) {
                try {
                    JsonNode node = mapper.readTree(payload);
                    if (node.isTextual()) node = mapper.readTree(node.asText());
                    JsonNode value = node.path(key);
                    if (value.isArray()) value.forEach(item -> values.add(item.asText()));
                    else if (!value.isMissingNode() && !value.isNull() && !value.asText().isEmpty()) values.add(value.asText());
                } catch (Exception ignored) { /* skip unreadable payloads */ }
            }
            return new ArrayList<>(values);
        }
        throw new ResourceNotFoundException("Field", fieldKey);
    }

    @PostMapping("/{formId}/entries")
    public RecordController.RecordResponse submit(@PathVariable Long formId,
                                                  @RequestBody RecordController.RecordRequest request) {
        published(formId);
        return recordController.createUnchecked(formId, request);
    }
}
