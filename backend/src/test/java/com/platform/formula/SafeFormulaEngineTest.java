package com.platform.formula;

import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class SafeFormulaEngineTest {
    private final SafeFormulaEngine engine = new SafeFormulaEngine();

    @Test
    void evaluatesArithmeticAndFieldReferences() {
        Object result = engine.evaluate("Quantity * UnitPrice", Map.of(
            "Quantity", 10, "UnitPrice", 25));
        assertEquals("250", result.toString());
    }

    @Test
    void evaluatesConditionalAndFunctions() {
        Object result = engine.evaluate("IF(Quantity > 10, ROUND(Quantity * 0.9, 2), 0)", Map.of("Quantity", 12));
        assertNotNull(result);
    }

    @Test
    void rejectsUnknownFieldsAndFunctions() {
        assertThrows(IllegalArgumentException.class,
            () -> engine.evaluate("Unknown + 1", Map.of()));
        assertThrows(IllegalArgumentException.class,
            () -> engine.evaluate("getClass()", Map.of()));
    }

    @Test
    void rejectsDivisionByZero() {
        assertThrows(IllegalArgumentException.class,
            () -> engine.evaluate("10 / 0", Map.of()));
    }
}
