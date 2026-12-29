package com.platform.application;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;

public interface ApplicationRepository extends JpaRepository<ApplicationEntity, Long> {
    Page<ApplicationEntity> findByOrganizationIdIn(Collection<Long> organizationIds, Pageable pageable);
}