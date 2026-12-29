package com.platform.org;

import com.platform.user.UserEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrgService {
    private final OrganizationRepository organizations;
    private final OrgMemberRepository members;

    public OrgService(OrganizationRepository organizations, OrgMemberRepository members) {
        this.organizations = organizations;
        this.members = members;
    }

    @Transactional
    public OrganizationEntity createOrganization(String name, UserEntity admin) {
        OrganizationEntity org = new OrganizationEntity();
        org.setName(name.trim());
        org = organizations.save(org);
        addMember(org, admin, Role.ORG_ADMIN);
        return org;
    }

    @Transactional
    public OrgMemberEntity addMember(OrganizationEntity org, UserEntity user, Role role) {
        OrgMemberEntity member = new OrgMemberEntity();
        member.setOrganization(org);
        member.setUser(user);
        member.setRole(role);
        return members.save(member);
    }
}
