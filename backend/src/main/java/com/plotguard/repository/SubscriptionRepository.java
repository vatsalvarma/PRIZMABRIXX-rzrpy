package com.plotguard.repository;

import com.plotguard.entity.Subscription;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {
  Optional<Subscription> findByProjectId(Long projectId);
  void deleteByProjectId(Long projectId);
}

