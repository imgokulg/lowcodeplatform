package com.platform.org;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface OrgMemberRepository extends JpaRepository<OrgMemberEntity, Long> {
    List<OrgMemberEntity> findByUserId(Long userId);
    List<OrgMemberEntity> findByOrganizationId(Long organizationId);
    Optional<OrgMemberEntity> findByOrganizationIdAndUserId(Long organizationId, Long userId);
    long countByOrganizationIdAndRole(Long organizationId, Role role);
}
