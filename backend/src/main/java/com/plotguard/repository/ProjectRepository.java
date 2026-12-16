package com.plotguard.repository;

import com.plotguard.entity.Project;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectRepository extends JpaRepository<Project, Long> {
  Optional<Project> findByLicenseKey(String licenseKey);
  boolean existsByLicenseKey(String licenseKey);
  List<Project> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
  List<Project> findAllByOrderByCreatedAtDesc();
}

