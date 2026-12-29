package com.platform.auth;

import com.platform.org.AccessService;
import com.platform.org.OrgMemberRepository;
import com.platform.org.OrgService;
import com.platform.user.UserEntity;
import com.platform.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    public record RegisterRequest(
        @NotBlank @Size(min = 3, max = 100) String username,
        @NotBlank @Email String email,
        @NotBlank @Size(min = 8, max = 100) String password,
        @Size(max = 200) String displayName,
        @NotBlank @Size(max = 200) String organizationName
    ) {}

    private final UserRepository users;
    private final OrgMemberRepository members;
    private final OrgService orgService;
    private final PasswordEncoder passwordEncoder;
    private final AccessService access;

    public AuthController(UserRepository users, OrgMemberRepository members, OrgService orgService,
                          PasswordEncoder passwordEncoder, AccessService access) {
        this.users = users;
        this.members = members;
        this.orgService = orgService;
        this.passwordEncoder = passwordEncoder;
        this.access = access;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    /** Self-registration: creates the user together with their own organization (as Org Admin). */
    @PostMapping("/register")
    @Transactional
    public Map<String, Object> register(@Valid @RequestBody RegisterRequest request) {
        String username = request.username().trim();
        if (users.findByUsername(username).isPresent()) throw new IllegalArgumentException("Username is already taken");
        if (users.findByEmailIgnoreCase(request.email().trim()).isPresent())
            throw new IllegalArgumentException("Email is already registered");
        UserEntity user = new UserEntity();
        user.setUsername(username);
        user.setEmail(request.email().trim());
        user.setDisplayName(request.displayName() == null || request.displayName().isBlank()
            ? username : request.displayName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user = users.save(user);
        orgService.createOrganization(request.organizationName(), user);
        return Map.of("registered", true);
    }

    @GetMapping("/me")
    public Map<String, Object> me(Authentication authentication) {
        Map<String, Object> body = new LinkedHashMap<>();
        boolean authenticated = authentication != null && authentication.isAuthenticated()
            && !"anonymousUser".equals(authentication.getPrincipal());
        body.put("authenticated", authenticated);
        if (!authenticated) {
            body.put("username", "");
            body.put("memberships", List.of());
            return body;
        }
        UserEntity user = access.currentUser();
        body.put("userId", user.getId());
        body.put("username", user.getUsername());
        body.put("displayName", user.getDisplayName());
        body.put("memberships", members.findByUserId(user.getId()).stream().map(m -> Map.of(
            "organizationId", m.getOrganization().getId(),
            "organizationName", m.getOrganization().getName(),
            "role", m.getRole().name())).toList());
        return body;
    }
}
