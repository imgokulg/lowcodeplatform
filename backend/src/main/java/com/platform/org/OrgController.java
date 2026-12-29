package com.platform.org;

import com.platform.common.exception.ResourceNotFoundException;
import com.platform.user.UserEntity;
import com.platform.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/v1/organizations")
public class OrgController {
    public record OrgRequest(@NotBlank @Size(max = 200) String name) {}
    public record OrgResponse(Long id, String name, String myRole) {}
    public record MemberResponse(Long userId, String username, String email, String displayName, Role role) {}
    public record AddMemberRequest(@NotBlank @Size(max = 100) String username, String email, String displayName,
                                   String password, @NotNull Role role) {}
    public record RoleRequest(@NotNull Role role) {}

    private final OrganizationRepository organizations;
    private final OrgMemberRepository members;
    private final UserRepository users;
    private final AccessService access;
    private final OrgService orgService;
    private final PasswordEncoder passwordEncoder;

    public OrgController(OrganizationRepository organizations, OrgMemberRepository members, UserRepository users,
                         AccessService access, OrgService orgService, PasswordEncoder passwordEncoder) {
        this.organizations = organizations;
        this.members = members;
        this.users = users;
        this.access = access;
        this.orgService = orgService;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public List<OrgResponse> list() {
        return members.findByUserId(access.currentUser().getId()).stream()
            .map(m -> new OrgResponse(m.getOrganization().getId(), m.getOrganization().getName(), m.getRole().name()))
            .sorted(Comparator.comparing(OrgResponse::name, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    @PostMapping
    public OrgResponse create(@Valid @RequestBody OrgRequest request) {
        OrganizationEntity org = orgService.createOrganization(request.name(), access.currentUser());
        return new OrgResponse(org.getId(), org.getName(), Role.ORG_ADMIN.name());
    }

    @PutMapping("/{orgId}")
    public OrgResponse rename(@PathVariable Long orgId, @Valid @RequestBody OrgRequest request) {
        Role role = access.require(orgId, Role.ORG_ADMIN);
        OrganizationEntity org = organizations.findById(orgId)
            .orElseThrow(() -> new ResourceNotFoundException("Organization", orgId));
        org.setName(request.name().trim());
        organizations.save(org);
        return new OrgResponse(org.getId(), org.getName(), role.name());
    }

    @GetMapping("/{orgId}/members")
    public List<MemberResponse> listMembers(@PathVariable Long orgId) {
        access.require(orgId, Role.VIEWER);
        return members.findByOrganizationId(orgId).stream().map(this::toResponse)
            .sorted(Comparator.comparing(MemberResponse::username, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    /** Adds an existing user by username, or creates the user when email and password are supplied. */
    @PostMapping("/{orgId}/members")
    @Transactional
    public MemberResponse addMember(@PathVariable Long orgId, @Valid @RequestBody AddMemberRequest request) {
        access.require(orgId, Role.ORG_ADMIN);
        OrganizationEntity org = organizations.findById(orgId)
            .orElseThrow(() -> new ResourceNotFoundException("Organization", orgId));
        String username = request.username().trim();
        UserEntity user = users.findByUsername(username).orElse(null);
        if (user == null) {
            if (request.email() == null || request.email().isBlank() || request.password() == null
                || request.password().length() < 8) {
                throw new IllegalArgumentException(
                    "User not found. Provide an email and a password (min 8 chars) to create the user.");
            }
            if (users.findByEmailIgnoreCase(request.email().trim()).isPresent()) {
                throw new IllegalArgumentException("Email is already registered");
            }
            user = new UserEntity();
            user.setUsername(username);
            user.setEmail(request.email().trim());
            user.setDisplayName(request.displayName() == null || request.displayName().isBlank()
                ? username : request.displayName().trim());
            user.setPasswordHash(passwordEncoder.encode(request.password()));
            user = users.save(user);
        } else if (members.findByOrganizationIdAndUserId(orgId, user.getId()).isPresent()) {
            throw new IllegalArgumentException("User is already a member of this organization");
        } else if (!"ACTIVE".equals(user.getStatus())) {
            user.setStatus("ACTIVE");
            users.save(user);
        }
        return toResponse(orgService.addMember(org, user, request.role()));
    }

    @PutMapping("/{orgId}/members/{userId}")
    public MemberResponse changeRole(@PathVariable Long orgId, @PathVariable Long userId,
                                     @Valid @RequestBody RoleRequest request) {
        access.require(orgId, Role.ORG_ADMIN);
        OrgMemberEntity member = members.findByOrganizationIdAndUserId(orgId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Member", userId));
        if (member.getRole() == Role.ORG_ADMIN && request.role() != Role.ORG_ADMIN) ensureAnotherAdmin(orgId);
        member.setRole(request.role());
        return toResponse(members.save(member));
    }

    @DeleteMapping("/{orgId}/members/{userId}")
    @Transactional
    public void removeMember(@PathVariable Long orgId, @PathVariable Long userId) {
        access.require(orgId, Role.ORG_ADMIN);
        OrgMemberEntity member = members.findByOrganizationIdAndUserId(orgId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Member", userId));
        if (member.getRole() == Role.ORG_ADMIN) ensureAnotherAdmin(orgId);
        members.delete(member);
        if (members.findByUserId(userId).size() == 0) {
            UserEntity user = member.getUser();
            user.setStatus("INACTIVE");
            users.save(user);
        }
    }

    private void ensureAnotherAdmin(Long orgId) {
        if (members.countByOrganizationIdAndRole(orgId, Role.ORG_ADMIN) <= 1) {
            throw new IllegalArgumentException("An organization must keep at least one Org Admin");
        }
    }

    private MemberResponse toResponse(OrgMemberEntity m) {
        UserEntity u = m.getUser();
        return new MemberResponse(u.getId(), u.getUsername(), u.getEmail(), u.getDisplayName(), m.getRole());
    }
}
