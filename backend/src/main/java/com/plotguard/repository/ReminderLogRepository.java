package com.plotguard.repository;

import com.plotguard.entity.ReminderLog;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReminderLogRepository extends JpaRepository<ReminderLog, Long> {
  List<ReminderLog> findTop50ByOrderBySentAtDesc();
  List<ReminderLog> findTop50ByProjectOwnerIdOrderBySentAtDesc(Long ownerId);
  void deleteByProjectId(Long projectId);
}

