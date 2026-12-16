package com.plotguard.repository;

import com.plotguard.entity.SubscriptionPlan;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, Long> {
  Optional<SubscriptionPlan> findByCodeIgnoreCase(String code);
  List<SubscriptionPlan> findByActiveTrueOrderByProjectCountAsc();
  List<SubscriptionPlan> findAllByOrderByProjectCountAsc();
}

