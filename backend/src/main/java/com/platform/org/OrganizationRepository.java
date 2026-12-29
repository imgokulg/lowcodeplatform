package com.platform.org;

import org.springframework.data.jpa.repository.JpaRepository;

public interface OrganizationRepository extends JpaRepository<OrganizationEntity, Long> {
    boolean existsByNameIgnoreCase(String name);
}
