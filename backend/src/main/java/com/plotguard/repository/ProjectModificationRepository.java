package com.plotguard.repository;

import com.plotguard.entity.ProjectModification;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectModificationRepository extends JpaRepository<ProjectModification, Long> {
  List<ProjectModification> findByProjectIdOrderByCreatedAtDesc(Long projectId);
  List<ProjectModification> findAllByOrderByCreatedAtDesc();
  long countByProjectId(Long projectId);
  void deleteByProjectId(Long projectId);
  void deleteBySubmittedById(Long submittedById);
}

