package com.plotguard.repository;

import com.plotguard.entity.Lead;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LeadRepository extends JpaRepository<Lead, Long> {
  Optional<Lead> findFirstByProjectIdAndBuyerPhone(Long projectId, String buyerPhone);
  List<Lead> findByProjectOwnerIdOrderByCreatedAtDesc(Long ownerId);
  List<Lead> findAllByOrderByCreatedAtDesc();
  long countByProjectId(Long projectId);
  void deleteByProjectId(Long projectId);
}

