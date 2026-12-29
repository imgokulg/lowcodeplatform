package com.platform.org;

/** Organization roles, ordered from least to most privileged. */
public enum Role {
    VIEWER, EDITOR, BUILDER, ORG_ADMIN;

    public boolean atLeast(Role minimum) {
        return ordinal() >= minimum.ordinal();
    }
}
