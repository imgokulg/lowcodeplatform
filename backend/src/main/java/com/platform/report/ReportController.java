package com.platform.report;

import com.platform.application.ApplicationRepository;
import com.platform.application.ApplicationEntity;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.form.FormRepository;
import com.platform.form.FormEntity;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import com.platform.org.AccessService;
import com.platform.org.Role;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class ReportController {
    private final ReportRepository reports;
    private final ApplicationRepository applications;
    private final FormRepository forms;
    private final JdbcTemplate jdbc;
    private final AccessService access;
    private final com.fasterxml.jackson.databind.ObjectMapper mapper;

    public ReportController(ReportRepository reports, ApplicationRepository applications,
                             FormRepository forms, JdbcTemplate jdbc, AccessService access,
                            com.fasterxml.jackson.databind.ObjectMapper mapper) {
        this.mapper = mapper;
        this.access = access;
        this.reports = reports; this.applications = applications; this.forms = forms; this.jdbc = jdbc;
    }

    public record CreateRequest(String name, String reportType, Long formId, Map<String, Object> configuration) {}
    public record Response(Long id, String name, String reportType, Long applicationId, Long formId,
                           Map<String, Object> configuration) {}
    public record UpdateRequest(String name, Map<String, Object> configuration) {}
    public record AggregateRequest(String operation, String field, Integer formVersion) {}

    @GetMapping("/applications/{applicationId}/reports")
    public List<Response> list(@PathVariable Long applicationId) {
        access.requireForApplication(applicationId, Role.VIEWER);
        return reports.findAll().stream()
            .filter(report -> report.getApplication().getId().equals(applicationId))
            .map(this::toResponse).toList();
    }

    @GetMapping("/reports/{reportId}")
    public Response get(@PathVariable Long reportId) {
        access.requireForReport(reportId, Role.VIEWER);
        return reports.findById(reportId).map(this::toResponse)
            .orElseThrow(() -> new ResourceNotFoundException("Report", reportId));
    }

    @PostMapping("/applications/{applicationId}/reports")
    public Response create(@PathVariable Long applicationId, @Valid @RequestBody CreateRequest request) {
        access.requireForApplication(applicationId, Role.BUILDER);
        ApplicationEntity app = applications.findById(applicationId)
            .orElseThrow(() -> new ResourceNotFoundException("Application", applicationId));
        FormEntity form = forms.findById(request.formId())
            .orElseThrow(() -> new ResourceNotFoundException("Form", request.formId()));
        if (!form.getApplication().getId().equals(applicationId))
            throw new IllegalArgumentException("Form does not belong to this application");
        ReportEntity report = new ReportEntity();
        report.setApplication(app);
        report.setForm(form);
        report.setName(request.name());
        report.setReportType(request.reportType() == null ? "TABLE" : request.reportType());
        report.setConfigurationJson(toJson(request.configuration()));
        return toResponse(reports.save(report));
    }

    @PostMapping("/reports/{reportId}/execute")
    public Map<String, Object> execute(@PathVariable Long reportId,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "100") int size,
                                       @RequestParam(required = false) String search,
                                       @RequestParam(required = false) String filters) {
        access.requireForReport(reportId, Role.VIEWER);
        ReportEntity report = reports.findById(reportId)
            .orElseThrow(() -> new ResourceNotFoundException("Report", reportId));
        size = Math.min(Math.max(size, 1), 100);
        page = Math.max(page, 0);
        Long formId = report.getForm().getId();
        String where = "form_id=?";
        List<Object> args = new ArrayList<>(List.of(formId));
        if (search != null && !search.isBlank()) {
            String like = "%" + search.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where += " AND (LOWER(CAST(payload AS VARCHAR)) LIKE ? OR LOWER(COALESCE(created_by_name,'')) LIKE ?"
                + " OR LOWER(COALESCE(updated_by_name,'')) LIKE ? OR LOWER(COALESCE(submitted_ip,'')) LIKE ?)";
            for (int i = 0; i < 4; i++) args.add(like);
        }
        Map<String, String> columnFilters = parseFilters(filters);
        String select = "SELECT id,payload::varchar AS payload,created_at,updated_at,created_by_name AS created_by,updated_by_name AS updated_by,submitted_ip FROM records WHERE "
            + where + " ORDER BY created_at DESC";
        List<Map<String, Object>> items;
        long total;
        if (columnFilters.isEmpty()) {
            Long count = jdbc.queryForObject("SELECT count(*) FROM records WHERE " + where, Long.class, args.toArray());
            total = count == null ? 0 : count;
            List<Object> pageArgs = new ArrayList<>(args);
            pageArgs.add(size);
            pageArgs.add(page * size);
            items = jdbc.queryForList(select + " LIMIT ? OFFSET ?", pageArgs.toArray());
            for (Map<String, Object> item : items) item.put("payload", parsePayload(item.get("payload")));
        } else {
            List<Map<String, Object>> all = jdbc.queryForList(select, args.toArray());
            List<Map<String, Object>> matched = new ArrayList<>();
            for (Map<String, Object> item : all) {
                item.put("payload", parsePayload(item.get("payload")));
                if (matchesFilters(item, columnFilters)) matched.add(item);
            }
            total = matched.size();
            items = matched.subList(Math.min(page * size, matched.size()), Math.min(page * size + size, matched.size()));
        }
        return Map.of("items", items, "page", page, "size", size,
            "totalElements", total,
            "totalPages", (int) Math.ceil(total / (double) size));
    }

    @PostMapping("/reports/{reportId}/aggregate")
    public Map<String, Object> aggregate(@PathVariable Long reportId,
                                         @Valid @RequestBody AggregateRequest request) {
        if (!Set.of("COUNT", "SUM", "AVG", "MIN", "MAX").contains(request.operation().toUpperCase()))
            throw new IllegalArgumentException("Unsupported aggregation");
        access.requireForReport(reportId, Role.VIEWER);
        ReportEntity report = reports.findById(reportId)
            .orElseThrow(() -> new ResourceNotFoundException("Report", reportId));
        if (!request.field().matches("[A-Za-z_][A-Za-z0-9_]*"))
            throw new IllegalArgumentException("Invalid field identifier");
        String sql = "SELECT " + request.operation().toUpperCase()
            + "((payload->>?)) FROM records WHERE form_id=?";
        if (Set.of("SUM", "AVG", "MIN", "MAX").contains(request.operation().toUpperCase()))
            sql = "SELECT " + request.operation().toUpperCase()
                + "((payload->>?)::numeric) FROM records WHERE form_id=? "
                + "AND payload->>? IS NOT NULL";
        Object result;
        if (Set.of("SUM", "AVG", "MIN", "MAX").contains(request.operation().toUpperCase()))
            result = jdbc.queryForObject(sql, Object.class, request.field(), report.getForm().getId(), request.field());
        else
            result = jdbc.queryForObject(sql, Object.class, request.field(), report.getForm().getId());
        return Map.of("operation", request.operation().toUpperCase(), "field", request.field(), "value", result);
    }

    private Map<String, String> parseFilters(String filters) {
        Map<String, String> result = new LinkedHashMap<>();
        if (filters == null || filters.isBlank()) return result;
        try {
            mapper.readTree(filters).fields().forEachRemaining(entry -> {
                String value = entry.getValue().asText("").trim().toLowerCase();
                if (!value.isEmpty()) result.put(entry.getKey(), value);
            });
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid filters");
        }
        return result;
    }

    private static final Map<String, String> SYSTEM_COLUMNS = Map.of(
        "_created_by", "created_by", "_created_at", "created_at", "_updated_by", "updated_by",
        "_updated_at", "updated_at", "_submitted_ip", "submitted_ip");

    @SuppressWarnings("unchecked")
    private boolean matchesFilters(Map<String, Object> item, Map<String, String> filters) {
        Map<String, Object> payload = (Map<String, Object>) item.get("payload");
        for (Map.Entry<String, String> filter : filters.entrySet()) {
            Object value = SYSTEM_COLUMNS.containsKey(filter.getKey())
                ? item.get(SYSTEM_COLUMNS.get(filter.getKey())) : payload.get(filter.getKey());
            String text = value == null ? "" : String.valueOf(value).toLowerCase();
            if (!text.contains(filter.getValue())) return false;
        }
        return true;
    }

    private String toJson(Map<String, Object> configuration) {
        try {
            return mapper.writeValueAsString(configuration == null ? Map.of() : configuration);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid report configuration");
        }
    }

    @PutMapping("/reports/{reportId}")
    public Response update(@PathVariable Long reportId, @RequestBody UpdateRequest request) {
        access.requireForReport(reportId, Role.BUILDER);
        ReportEntity report = reports.findById(reportId)
            .orElseThrow(() -> new ResourceNotFoundException("Report", reportId));
        if (request.name() != null && !request.name().isBlank()) report.setName(request.name().trim());
        if (request.configuration() != null) report.setConfigurationJson(toJson(request.configuration()));
        return toResponse(reports.save(report));
    }

    @DeleteMapping("/reports/{reportId}")
    public void delete(@PathVariable Long reportId) {
        access.requireForReport(reportId, Role.BUILDER);
        reports.deleteById(reportId);
    }

    private Object parsePayload(Object raw) {
        try {
            com.fasterxml.jackson.databind.JsonNode node = mapper.readTree(String.valueOf(raw));
            if (node.isTextual()) node = mapper.readTree(node.asText());
            return mapper.convertValue(node, Map.class);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private Response toResponse(ReportEntity report) {
        Map<String, Object> configuration = Map.of();
        try {
            if (report.getConfigurationJson() != null)
                {
                com.fasterxml.jackson.databind.JsonNode node = mapper.readTree(report.getConfigurationJson());
                if (node.isTextual()) node = mapper.readTree(node.asText());
                if (node.isObject()) configuration = mapper.convertValue(node, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
            }
        } catch (Exception ignored) { /* legacy non-JSON configuration */ }
        return new Response(report.getId(), report.getName(), report.getReportType(),
            report.getApplication().getId(), report.getForm().getId(), configuration);
    }
}
