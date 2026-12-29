package com.platform.common.id;

import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;

@MappedSuperclass
public abstract class IdentifiedEntity {
    @Id
    private Long id;

    @PrePersist
    void assignId() {
        if (id == null) id = TenDigitId.next();
    }

    public Long getId() { return id; }
}
