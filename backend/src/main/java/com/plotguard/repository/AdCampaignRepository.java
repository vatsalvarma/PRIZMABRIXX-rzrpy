package com.plotguard.repository;

import com.plotguard.entity.AdCampaign;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdCampaignRepository extends JpaRepository<AdCampaign, Long> {
  List<AdCampaign> findByProjectOwnerIdOrderByCreatedAtDesc(Long ownerId);
  List<AdCampaign> findByProjectIdOrderByCreatedAtDesc(Long projectId);
  List<AdCampaign> findAllByOrderByCreatedAtDesc();
  void deleteByProjectId(Long projectId);
}

