package com.plotguard.repository;

import com.plotguard.entity.AppNotification;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppNotificationRepository extends JpaRepository<AppNotification, Long> {
  List<AppNotification> findTop30ByRecipientRoleOrderByCreatedAtDesc(String recipientRole);
  List<AppNotification> findTop30ByRecipientUserIdOrderByCreatedAtDesc(Long recipientUserId);
  long countByRecipientRoleAndReadFalse(String recipientRole);
  long countByRecipientUserIdAndReadFalse(Long recipientUserId);
}

