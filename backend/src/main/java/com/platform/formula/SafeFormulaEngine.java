package com.platform.formula;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

public class SafeFormulaEngine {
    public Object evaluate(String expression, Map<String, Object> fields) {
        if (expression == null || expression.isBlank()) return null;
        if (expression.length() > 1000) throw new IllegalArgumentException("Formula exceeds complexity limit");
        return new Parser(expression, fields).parse();
    }

    private static class Parser {
        private final String text;
        private final Map<String, Object> fields;
        private int pos;
        Parser(String text, Map<String, Object> fields) { this.text = text; this.fields = fields; }

        Object parse() {
            Object value = parseLogical();
            skip();
            if (pos != text.length()) throw invalid();
            return value;
        }

        private Object parseLogical() {
            Object left = parseComparison();
            while (consumeKeyword("AND") || consumeKeyword("OR")) {
                String op = text.substring(pos - 3, pos).trim();
                if (text.substring(pos - 3, pos).equalsIgnoreCase("OR")) op = "OR";
                Object right = parseComparison();
                left = op.equals("OR") ? truth(left) || truth(right) : truth(left) && truth(right);
            }
            return left;
        }

        private Object parseComparison() {
            Object left = parseAdd();
            skip();
            for (String op : List.of(">=", "<=", "==", "!=", ">", "<")) {
                if (text.startsWith(op, pos)) {
                    pos += op.length();
                    Object right = parseAdd();
                    return switch (op) {
                        case ">" -> compare(left, right) > 0;
                        case "<" -> compare(left, right) < 0;
                        case ">=" -> compare(left, right) >= 0;
                        case "<=" -> compare(left, right) <= 0;
                        case "==" -> Objects.equals(left, right);
                        default -> !Objects.equals(left, right);
                    };
                }
            }
            return left;
        }

        private Object parseAdd() {
            Object left = parseMultiply();
            while (true) {
                skip();
                if (consume('+')) left = add(left, parseMultiply());
                else if (consume('-')) left = subtract(left, parseMultiply());
                else return left;
            }
        }

        private Object parseMultiply() {
            Object left = parseUnary();
            while (true) {
                skip();
                if (consume('*')) left = multiply(left, parseUnary());
                else if (consume('/')) left = divide(left, parseUnary());
                else if (consume('%')) left = modulo(left, parseUnary());
                else return left;
            }
        }

        private Object parseUnary() {
            skip();
            if (consume('+')) return parseUnary();
            if (consume('-')) return negate(parseUnary());
            if (consumeKeyword("NOT")) return !truth(parseUnary());
            return parsePrimary();
        }

        private Object parsePrimary() {
            skip();
            if (consume('(')) {
                Object value = parseLogical();
                if (!consume(')')) throw invalid();
                return value;
            }
            if (Character.isDigit(text.charAt(pos))) return parseNumber();
            if (text.charAt(pos) == '"') return parseString();
            if (text.charAt(pos) == '\'') return parseString();
            if (consumeKeyword("TRUE")) return true;
            if (consumeKeyword("FALSE")) return false;

            int start = pos;
            while (pos < text.length() && (Character.isLetterOrDigit(text.charAt(pos)) || text.charAt(pos) == '_')) pos++;
            if (start == pos) throw invalid();
            String name = text.substring(start, pos);
            skip();
            if (consume('(')) {
                List<Object> args = new ArrayList<>();
                if (!consume(')')) {
                    do {
                        args.add(parseLogical());
                    } while (consume(','));
                    if (!consume(')')) throw invalid();
                }
                return call(name, args);
            }
            if (!fields.containsKey(name)) throw new IllegalArgumentException("Unknown formula field: " + name);
            Object value = fields.get(name);
            return value == null ? null : value;
        }

        private Object parseNumber() {
            int start = pos;
            while (pos < text.length() && (Character.isDigit(text.charAt(pos)) || text.charAt(pos) == '.')) pos++;
            return new BigDecimal(text.substring(start, pos));
        }

        private Object parseString() {
            char quote = text.charAt(pos++);
            int start = pos;
            while (pos < text.length() && text.charAt(pos) != quote) pos++;
            if (pos >= text.length()) throw invalid();
            return text.substring(start, pos++);
        }

        private Object call(String name, List<Object> args) {
            switch (name.toUpperCase()) {
                case "ROUND": require(args, 1, 2); return SafeFormulaEngine.decimal(args.get(0)).setScale(args.size() == 2 ? scale(args.get(1)) : 0, RoundingMode.HALF_UP);
                case "CEIL": require(args, 1, 1); return Math.ceil(SafeFormulaEngine.decimal(args.get(0)).doubleValue());
                case "FLOOR": require(args, 1, 1); return Math.floor(SafeFormulaEngine.decimal(args.get(0)).doubleValue());
                case "ABS": require(args, 1, 1); return SafeFormulaEngine.decimal(args.get(0)).abs();
                case "MIN": require(args, 2, 100); return args.stream().map(SafeFormulaEngine::decimal).min(BigDecimal::compareTo).orElseThrow();
                case "MAX": require(args, 2, 100); return args.stream().map(SafeFormulaEngine::decimal).max(BigDecimal::compareTo).orElseThrow();
                case "IF": require(args, 3, 3); return truth(args.get(0)) ? args.get(1) : args.get(2);
                case "AND": require(args, 2, 100); return args.stream().allMatch(SafeFormulaEngine::truth);
                case "OR": require(args, 2, 100); return args.stream().anyMatch(SafeFormulaEngine::truth);
                case "NOT": require(args, 1, 1); return !truth(args.get(0));
                case "CONCAT": return args.stream().map(v -> v == null ? "" : v.toString()).reduce("", String::concat);
                case "UPPER": require(args, 1, 1); return args.get(0) == null ? null : args.get(0).toString().toUpperCase();
                case "LOWER": require(args, 1, 1); return args.get(0) == null ? null : args.get(0).toString().toLowerCase();
                case "TRIM": require(args, 1, 1); return args.get(0) == null ? null : args.get(0).toString().trim();
                case "LENGTH": require(args, 1, 1); return args.get(0) == null ? 0 : args.get(0).toString().length();
                default: throw new IllegalArgumentException("Unsupported formula function: " + name);
            }
        }

        private static void require(List<Object> args, int min, int max) {
            if (args.size() < min || args.size() > max) throw new IllegalArgumentException("Invalid formula function arguments");
        }
        private int scale(Object value) { return ((Number) value).intValue(); }
        private void skip() { while (pos < text.length() && Character.isWhitespace(text.charAt(pos))) pos++; }
        private boolean consume(char c) { skip(); if (pos < text.length() && text.charAt(pos) == c) { pos++; return true; } return false; }
        private boolean consumeKeyword(String keyword) {
            skip(); if (text.regionMatches(true, pos, keyword, 0, keyword.length())) {
                int end = pos + keyword.length();
                if (end == text.length() || !Character.isLetterOrDigit(text.charAt(end))) { pos = end; return true; }
            }
            return false;
        }
        private IllegalArgumentException invalid() { return new IllegalArgumentException("Invalid formula expression at position " + pos); }
    }

    private static BigDecimal decimal(Object value) {
        if (value instanceof BigDecimal decimal) return decimal;
        if (value instanceof Number number) return new BigDecimal(number.toString());
        if (value == null) return BigDecimal.ZERO;
        return new BigDecimal(value.toString());
    }
    private static boolean truth(Object value) { return value instanceof Boolean b ? b : value != null && !value.equals(0); }
    private static Object add(Object left, Object right) { if (left instanceof String || right instanceof String) return String.valueOf(left).concat(String.valueOf(right)); return decimal(left).add(decimal(right)); }
    private static Object subtract(Object left, Object right) { return decimal(left).subtract(decimal(right)); }
    private static Object multiply(Object left, Object right) { return decimal(left).multiply(decimal(right)); }
    private static Object divide(Object left, Object right) { BigDecimal divisor = decimal(right); if (divisor.compareTo(BigDecimal.ZERO) == 0) throw new IllegalArgumentException("Division by zero"); return decimal(left).divide(divisor, 12, RoundingMode.HALF_UP); }
    private static Object modulo(Object left, Object right) { BigDecimal divisor = decimal(right); if (divisor.compareTo(BigDecimal.ZERO) == 0) throw new IllegalArgumentException("Division by zero"); return decimal(left).remainder(divisor); }
    private static Object negate(Object value) { return decimal(value).negate(); }
    private static int compare(Object left, Object right) { if (left instanceof Number || right instanceof Number) return decimal(left).compareTo(decimal(right)); return String.valueOf(left).compareTo(String.valueOf(right)); }
}
