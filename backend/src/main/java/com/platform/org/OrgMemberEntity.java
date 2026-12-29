package com.platform.org;

import com.platform.common.id.IdentifiedEntity;
import com.platform.user.UserEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "org_members", uniqueConstraints = @UniqueConstraint(columnNames = {"organization_id", "user_id"}))
public class OrgMemberEntity extends IdentifiedEntity {
    @ManyToOne(optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private OrganizationEntity organization;
    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserEntity user;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role = Role.VIEWER;

    public OrganizationEntity getOrganization() { return organization; }
    public void setOrganization(OrganizationEntity organization) { this.organization = organization; }
    public UserEntity getUser() { return user; }
    public void setUser(UserEntity user) { this.user = user; }
    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
}
