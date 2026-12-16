package com.plotguard.repository;

import com.plotguard.entity.ProjectModificationImage;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectModificationImageRepository extends JpaRepository<ProjectModificationImage, Long> {
  List<ProjectModificationImage> findByModificationIdOrderByIdAsc(Long modificationId);
  void deleteByModificationId(Long modificationId);
  void deleteByModificationProjectId(Long projectId);
  void deleteByModificationSubmittedById(Long submittedById);
}

