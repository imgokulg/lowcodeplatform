package com.platform.org;

import com.platform.common.exception.ForbiddenException;
import com.platform.common.exception.ResourceNotFoundException;
import com.platform.user.UserEntity;
import com.platform.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class AccessService {
    private final UserRepository users;
    private final OrgMemberRepository members;
    private final JdbcTemplate jdbc;

    public AccessService(UserRepository users, OrgMemberRepository members, JdbcTemplate jdbc) {
        this.users = users;
        this.members = members;
        this.jdbc = jdbc;
    }

    public UserEntity currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) throw new ForbiddenException("Not authenticated");
        return users.findByUsername(auth.getName())
            .orElseThrow(() -> new ForbiddenException("Unknown user"));
    }

    public Role roleIn(Long orgId) {
        return members.findByOrganizationIdAndUserId(orgId, currentUser().getId())
            .map(OrgMemberEntity::getRole).orElse(null);
    }

    public Role require(Long orgId, Role minimum) {
        Role role = roleIn(orgId);
        if (role == null) throw new ForbiddenException("You are not a member of this organization");
        if (!role.atLeast(minimum)) throw new ForbiddenException("Requires role " + minimum + " or higher");
        return role;
    }

    public List<Long> orgIdsOfCurrentUser() {
        return members.findByUserId(currentUser().getId()).stream()
            .map(m -> m.getOrganization().getId()).toList();
    }

    public Role requireForApplication(Long applicationId, Role minimum) {
        return require(orgOf("select organization_id from applications where id = ?", applicationId, "Application"), minimum);
    }

    public Role requireForForm(Long formId, Role minimum) {
        return require(orgOf("select a.organization_id from forms f join applications a on a.id = f.application_id where f.id = ?",
            formId, "Form"), minimum);
    }

    public Role requireForReport(Long reportId, Role minimum) {
        return require(orgOf("select a.organization_id from reports r join applications a on a.id = r.application_id where r.id = ?",
            reportId, "Report"), minimum);
    }

    private Long orgOf(String sql, Long id, String resource) {
        List<Long> result = jdbc.queryForList(sql, Long.class, id);
        if (result.isEmpty()) throw new ResourceNotFoundException(resource, id);
        return result.get(0);
    }
}
