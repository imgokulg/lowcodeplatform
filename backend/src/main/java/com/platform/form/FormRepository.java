package com.platform.form;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface FormRepository extends JpaRepository<FormEntity, Long> {
    Page<FormEntity> findByApplicationId(Long applicationId, Pageable pageable);
}
