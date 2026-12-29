package com.platform.form;

import com.platform.application.ApplicationEntity;
import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "forms")
public class FormEntity extends com.platform.common.id.IdentifiedEntity {
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "application_id", nullable = false)
    private ApplicationEntity application;
    @Column(nullable = false) private String name;
    private String description;
    @Column(name = "published_version") private Integer publishedVersion;
    @Column(nullable = false) private String status = "DRAFT";
    @Version private Integer version;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt = OffsetDateTime.now();
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt = OffsetDateTime.now();

    public ApplicationEntity getApplication() { return application; }
    public void setApplication(ApplicationEntity application) { this.application = application; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Integer getPublishedVersion() { return publishedVersion; }
    public void setPublishedVersion(Integer publishedVersion) { this.publishedVersion = publishedVersion; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
