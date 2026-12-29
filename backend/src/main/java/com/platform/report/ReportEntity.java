package com.platform.report;

import com.platform.application.ApplicationEntity;
import com.platform.form.FormEntity;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.OffsetDateTime;

@Entity
@Table(name = "reports")
public class ReportEntity extends com.platform.common.id.IdentifiedEntity {
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "application_id", nullable = false)
    private ApplicationEntity application;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "form_id", nullable = false)
    private FormEntity form;
    @Column(nullable = false) private String name;
    @Column(name = "report_type", nullable = false) private String reportType = "TABLE";
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "configuration_json", columnDefinition = "jsonb", nullable = false)
    private String configurationJson = "{}";
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt = OffsetDateTime.now();
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt = OffsetDateTime.now();
    @Version private Integer version;

    public ApplicationEntity getApplication() { return application; }
    public void setApplication(ApplicationEntity application) { this.application = application; }
    public FormEntity getForm() { return form; }
    public void setForm(FormEntity form) { this.form = form; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getReportType() { return reportType; }
    public void setReportType(String reportType) { this.reportType = reportType; }
    public String getConfigurationJson() { return configurationJson; }
    public void setConfigurationJson(String configurationJson) { this.configurationJson = configurationJson; }
}
