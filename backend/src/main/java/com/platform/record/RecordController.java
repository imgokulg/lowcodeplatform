package com.platform.record;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.form.FormRepository;
import com.platform.form.FormEntity;
import com.platform.formula.SafeFormulaEngine;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import com.platform.common.id.TenDigitId;
import com.platform.org.AccessService;
import com.platform.org.Role;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class RecordController {
    private final JdbcTemplate jdbc;
    private final FormRepository forms;
    private final ObjectMapper mapper;
    private final AccessService access;
    private final SafeFormulaEngine formulaEngine = new SafeFormulaEngine();

    public RecordController(JdbcTemplate jdbc, FormRepository forms, ObjectMapper mapper, AccessService access) {
        this.jdbc = jdbc; this.forms = forms; this.mapper = mapper; this.access = access;
    }

    public record RecordRequest(Map<String, Object> payload) {}
    public record RecordResponse(Long id, Long formId, Integer formVersion, Map<String, Object> payload,
                                 java.time.OffsetDateTime createdAt, java.time.OffsetDateTime updatedAt,
                                 String createdBy, String updatedBy, String submittedIp) {}

    @GetMapping("/forms/{formId}/records")
    public Map<String, Object> list(@PathVariable Long formId,
                                    @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size) {
        access.requireForForm(formId, Role.VIEWER);
        size = Math.min(Math.max(size, 1), 100);
        int offset = page * size;
        Long total = jdbc.queryForObject("SELECT count(*) FROM records WHERE form_id=?", Long.class, formId);
        List<RecordResponse> items = jdbc.query(
            "SELECT id,form_id,form_version,payload,created_at,updated_at,created_by_name,updated_by_name,submitted_ip FROM records WHERE form_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?",
            (rs, row) -> toResponse(rs.getObject("id", Long.class), rs.getObject("form_id", Long.class),
                rs.getInt("form_version"), rs.getString("payload"),
                rs.getObject("created_at", java.time.OffsetDateTime.class),
                rs.getObject("updated_at", java.time.OffsetDateTime.class),
                rs.getString("created_by_name"), rs.getString("updated_by_name"), rs.getString("submitted_ip")),
            formId, size, offset);
        return Map.of("items", items, "page", page, "size", size, "totalElements", total == null ? 0 : total,
            "totalPages", total == null ? 0 : (int) Math.ceil(total / (double) size));
    }

    @PostMapping("/forms/{formId}/records")
    public RecordResponse create(@PathVariable Long formId, @Valid @RequestBody RecordRequest request) {
        access.requireForForm(formId, Role.EDITOR);
        return createUnchecked(formId, request);
    }

    /** No access check: used by the public form endpoint, which only accepts published forms. */
    public RecordResponse createUnchecked(Long formId, RecordRequest request) {
        FormEntity form = forms.findById(formId).orElseThrow(() -> new ResourceNotFoundException("Form", formId));
        if (form.getPublishedVersion() == null) throw new IllegalArgumentException("Form has no published version");
        Map<String, Object> calculated = calculate(formId, form.getPublishedVersion(), request.payload());
        Long id = TenDigitId.next();
        String payload;
        try { payload = mapper.writeValueAsString(calculated); }
        catch (Exception ex) { throw new IllegalArgumentException("Invalid record payload"); }
        jdbc.update("INSERT INTO records(id,application_id,form_id,form_version,payload,created_by,created_by_name,updated_by_name,submitted_ip) SELECT ?,application_id,?,?::integer,?::jsonb,?,?,?,? FROM forms WHERE id=?",
            id, formId, form.getPublishedVersion(), payload, actorId(), actorName(), actorName(), clientIp(), formId);
        return load(id);
    }

    @GetMapping("/records/{recordId}")
    public RecordResponse get(@PathVariable Long recordId) {
        RecordResponse record = load(recordId);
        access.requireForForm(record.formId(), Role.VIEWER);
        return record;
    }

    private RecordResponse load(Long recordId) {
        try {
            return jdbc.queryForObject(
                "SELECT id,form_id,form_version,payload,created_at,updated_at,created_by_name,updated_by_name,submitted_ip FROM records WHERE id=?",
                (rs, row) -> toResponse(rs.getObject("id", Long.class), rs.getObject("form_id", Long.class),
                    rs.getInt("form_version"), rs.getString("payload"),
                    rs.getObject("created_at", java.time.OffsetDateTime.class),
                    rs.getObject("updated_at", java.time.OffsetDateTime.class),
                rs.getString("created_by_name"), rs.getString("updated_by_name"), rs.getString("submitted_ip")),
                recordId);
        } catch (org.springframework.dao.EmptyResultDataAccessException ex) {
            throw new ResourceNotFoundException("Record", recordId);
        }
    }

    @PutMapping("/records/{recordId}")
    public RecordResponse update(@PathVariable Long recordId, @Valid @RequestBody RecordRequest request) {
        RecordResponse existing = load(recordId);
        access.requireForForm(existing.formId(), Role.EDITOR);
        Map<String, Object> calculated = calculate(existing.formId(), existing.formVersion(), request.payload());
        String payload;
        try { payload = mapper.writeValueAsString(calculated); }
        catch (Exception ex) { throw new IllegalArgumentException("Invalid record payload"); }
        jdbc.update("UPDATE records SET payload=?::jsonb,updated_at=now(),version=version+1,updated_by=?,updated_by_name=? WHERE id=?", payload, actorId(), actorName(), recordId);
        return load(recordId);
    }

    @DeleteMapping("/records/{recordId}")
    public void delete(@PathVariable Long recordId) {
        access.requireForForm(load(recordId).formId(), Role.EDITOR);
        if (jdbc.update("DELETE FROM records WHERE id=?", recordId) == 0)
            throw new ResourceNotFoundException("Record", recordId);
    }

    private Map<String, Object> calculate(Long formId, int version, Map<String, Object> payload) {
        Map<String, Object> values = new LinkedHashMap<>(payload);
        String schema;
        try {
            schema = jdbc.queryForObject("SELECT schema_json::text FROM form_versions WHERE form_id=? AND version_number=?",
                String.class, formId, version);
            JsonNode fields = mapper.readTree(schema);
            if (fields.isTextual()) fields = mapper.readTree(fields.asText());
            PayloadValidator.validate(fields, payload);
            for (JsonNode field : fields) {
                if (!"FORMULA".equalsIgnoreCase(field.path("type").asText())) continue;
                String key = field.path("key").asText();
                String expression = field.path("configuration").path("expression").asText();
                values.put(key, formulaEngine.evaluate(expression, values));
            }
        } catch (PayloadValidator.ValidationException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid formula or form schema: " + ex.getMessage());
        }
        return values;
    }

    private com.platform.user.UserEntity actor() {
        try { return access.currentUser(); } catch (RuntimeException ex) { return null; }
    }

    private Long actorId() {
        var user = actor();
        return user == null ? null : user.getId();
    }

    private String actorName() {
        var user = actor();
        return user == null ? "Public form" : user.getUsername();
    }

    public static String clientIp() {
        var attrs = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
        if (!(attrs instanceof org.springframework.web.context.request.ServletRequestAttributes servlet)) return null;
        var request = servlet.getRequest();
        for (String header : new String[] {"CF-Connecting-IP", "True-Client-IP", "X-Forwarded-For", "X-Real-IP"}) {
            String value = request.getHeader(header);
            if (value == null || value.isBlank()) continue;
            for (String candidate : value.split(",")) {
                candidate = candidate.trim();
                if (!candidate.isEmpty() && !"unknown".equalsIgnoreCase(candidate)) return candidate;
            }
        }
        String remote = request.getRemoteAddr();
        return "0:0:0:0:0:0:0:1".equals(remote) ? "127.0.0.1 (localhost)" : remote;
    }

    private RecordResponse toResponse(Long id, Long formId, int version, String json,
                                      java.time.OffsetDateTime created, java.time.OffsetDateTime updated,
                                        String createdBy, String updatedBy, String submittedIp) {
        try {
            @SuppressWarnings("unchecked")
            JsonNode node = mapper.readTree(json);
            if (node.isTextual()) node = mapper.readTree(node.asText());
            Map<String, Object> payload = mapper.convertValue(node, Map.class);
            return new RecordResponse(id, formId, version, payload, created, updated, createdBy, updatedBy, submittedIp);
        } catch (Exception ex) { throw new IllegalArgumentException("Invalid stored record payload"); }
    }
}
