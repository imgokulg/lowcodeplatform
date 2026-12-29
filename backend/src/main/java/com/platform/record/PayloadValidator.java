package com.platform.record;

import com.fasterxml.jackson.databind.JsonNode;
import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

/** Server-side validation of an entry payload against the published form schema. */
public final class PayloadValidator {
    private static final Pattern PHONE_CHARS = Pattern.compile("^\\+?[0-9\\s().-]+$");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final Pattern DATE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");

    private PayloadValidator() {}

    public static class ValidationException extends RuntimeException {
        private final Map<String, String> fieldErrors;

        public ValidationException(Map<String, String> fieldErrors) {
            super("Entry validation failed");
            this.fieldErrors = fieldErrors;
        }

        public Map<String, String> getFieldErrors() { return fieldErrors; }
    }

    public static void validate(JsonNode fields, Map<String, Object> payload) {
        Map<String, String> errors = new LinkedHashMap<>();
        for (JsonNode field : fields) {
            String type = field.path("type").asText();
            if ("FORMULA".equals(type)) continue;
            String key = field.path("key").asText();
            String label = field.path("label").asText(key);
            JsonNode config = field.path("configuration");
            Object value = payload.get(key);
            boolean empty = value == null || value.toString().isBlank() || (value instanceof Collection<?> c && c.isEmpty());
            if (empty) {
                if (config.path("required").asBoolean(false)) errors.put(key, label + " is required");
                continue;
            }
            String error = check(type, value, config, label);
            if (error != null) errors.put(key, error);
        }
        if (!errors.isEmpty()) throw new ValidationException(errors);
    }

    private static String check(String type, Object value, JsonNode config, String label) {
        String text = value.toString().trim();
        switch (type) {
            case "NUMBER":
                try {
                    double number = value instanceof Number n ? n.doubleValue() : Double.parseDouble(text);
                    if (Double.isNaN(number) || Double.isInfinite(number)) return label + " must be a valid number";
                } catch (NumberFormatException ex) { return label + " must be a valid number"; }
                return null;
            case "DATE":
                if (!DATE.matcher(text).matches()) return label + " must be a valid date (YYYY-MM-DD)";
                try { LocalDate.parse(text); } catch (Exception ex) { return label + " must be a valid date"; }
                return null;
            case "DATETIME":
                try { LocalDateTime.parse(text.length() == 16 ? text + ":00" : text); }
                catch (Exception ex) { return label + " must be a valid date and time"; }
                return null;
            case "EMAIL":
                return EMAIL.matcher(text).matches() ? null : label + " must be a valid email address";
            case "PHONE": {
                long digits = text.chars().filter(Character::isDigit).count();
                return PHONE_CHARS.matcher(text).matches() && digits >= 7 && digits <= 15
                    ? null : label + " must be a valid phone number (7-15 digits, optional leading +)";
            }
            case "URL":
                try {
                    URI uri = new URI(text);
                    String scheme = uri.getScheme();
                    if (uri.getHost() == null || scheme == null
                        || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https")))
                        return label + " must be a valid http(s) URL";
                } catch (Exception ex) { return label + " must be a valid http(s) URL"; }
                return null;
            case "BOOLEAN":
                return value instanceof Boolean ? null : label + " must be true or false";
            case "SELECT": {
                List<String> options = options(config);
                return options.isEmpty() || options.contains(text) ? null : label + " has an invalid choice";
            }
            case "MULTI_SELECT": {
                List<String> options = options(config);
                if (!(value instanceof Collection<?> items)) return label + " must be a list";
                for (Object item : items)
                    if (!options.isEmpty() && !options.contains(String.valueOf(item))) return label + " has an invalid choice";
                return null;
            }
            default:
                return null;
        }
    }

    private static List<String> options(JsonNode config) {
        List<String> result = new ArrayList<>();
        config.path("options").forEach(option -> result.add(option.asText()));
        return result;
    }
}
