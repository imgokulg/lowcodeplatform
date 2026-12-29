package com.platform.application;

import com.platform.application.ApplicationDtos.CreateRequest;
import com.platform.application.ApplicationDtos.UpdateRequest;
import com.platform.application.ApplicationDtos.Response;
import com.platform.common.dto.PageResponse;
import com.platform.common.exception.ForbiddenException;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.org.AccessService;
import com.platform.org.OrganizationEntity;
import com.platform.org.OrganizationRepository;
import com.platform.org.Role;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/applications")
public class ApplicationController {
    private final ApplicationRepository applications;
    private final OrganizationRepository organizations;
    private final AccessService access;

    public ApplicationController(ApplicationRepository applications, OrganizationRepository organizations,
                                 AccessService access) {
        this.applications = applications;
        this.organizations = organizations;
        this.access = access;
    }

    @GetMapping
    public PageResponse<Response> list(@RequestParam(required = false) Long organizationId, Pageable pageable) {
        List<Long> orgIds = access.orgIdsOfCurrentUser();
        if (organizationId != null) {
            if (!orgIds.contains(organizationId)) throw new ForbiddenException("You are not a member of this organization");
            orgIds = List.of(organizationId);
        }
        if (orgIds.isEmpty()) return PageResponse.from(Page.empty(pageable));
        Page<ApplicationEntity> page = applications.findByOrganizationIdIn(orgIds, pageable);
        return PageResponse.from(page.map(app -> Response.from(app, access.roleIn(app.getOrganization().getId()))));
    }

    @PostMapping
    public Response create(@Valid @RequestBody CreateRequest request) {
        Role role = access.require(request.organizationId(), Role.BUILDER);
        OrganizationEntity org = organizations.findById(request.organizationId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization", request.organizationId()));
        ApplicationEntity app = new ApplicationEntity();
        app.setOrganization(org);
        app.setCreatedBy(access.currentUser());
        app.setName(request.name());
        app.setDescription(request.description());
        return Response.from(applications.save(app), role);
    }

    @GetMapping("/{applicationId}")
    public Response get(@PathVariable Long applicationId) {
        ApplicationEntity app = find(applicationId);
        return Response.from(app, access.require(app.getOrganization().getId(), Role.VIEWER));
    }

    @PutMapping("/{applicationId}")
    public Response update(@PathVariable Long applicationId, @Valid @RequestBody UpdateRequest request) {
        ApplicationEntity app = find(applicationId);
        Role role = access.require(app.getOrganization().getId(), Role.BUILDER);
        app.setName(request.name());
        app.setDescription(request.description());
        return Response.from(applications.save(app), role);
    }

    @PostMapping("/{applicationId}/publish")
    public Response publish(@PathVariable Long applicationId) {
        return setStatus(applicationId, "PUBLISHED");
    }

    @PostMapping("/{applicationId}/archive")
    public Response archive(@PathVariable Long applicationId) {
        return setStatus(applicationId, "ARCHIVED");
    }

    @DeleteMapping("/{applicationId}")
    public void delete(@PathVariable Long applicationId) {
        ApplicationEntity app = find(applicationId);
        access.require(app.getOrganization().getId(), Role.ORG_ADMIN);
        applications.delete(app);
    }

    private Response setStatus(Long applicationId, String status) {
        ApplicationEntity app = find(applicationId);
        Role role = access.require(app.getOrganization().getId(), Role.BUILDER);
        app.setStatus(status);
        return Response.from(applications.save(app), role);
    }

    private ApplicationEntity find(Long applicationId) {
        return applications.findById(applicationId)
            .orElseThrow(() -> new ResourceNotFoundException("Application", applicationId));
    }
}
