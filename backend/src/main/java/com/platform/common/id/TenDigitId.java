package com.platform.common.id;

import java.security.SecureRandom;

/** Random 10-digit identifiers (1000000000 - 9999999999) used for every entity. */
public final class TenDigitId {
    private static final SecureRandom RANDOM = new SecureRandom();

    private TenDigitId() {}

    public static long next() {
        return RANDOM.nextLong(1_000_000_000L, 10_000_000_000L);
    }
}
