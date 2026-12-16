package com.plotguard.service;

import com.plotguard.config.PhoneUtils;
import com.plotguard.entity.Project;
import com.plotguard.entity.ReminderChannel;
import com.plotguard.entity.ReminderLog;
import com.plotguard.entity.Subscription;
import com.plotguard.entity.SubscriptionStatus;
import com.plotguard.entity.User;
import com.plotguard.repository.ReminderLogRepository;
import com.plotguard.repository.SubscriptionRepository;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReminderScheduler {
  private final SubscriptionRepository subscriptionRepository;
  private final ReminderLogRepository reminderLogRepository;
  private final LicenseService licenseService;
  private final RealtimeEventService realtimeEventService;
  private final String portalUrl;

  public ReminderScheduler(
      SubscriptionRepository subscriptionRepository,
      ReminderLogRepository reminderLogRepository,
      LicenseService licenseService,
      RealtimeEventService realtimeEventService,
      @Value("${app.portal-url}") String portalUrl) {
    this.subscriptionRepository = subscriptionRepository;
    this.reminderLogRepository = reminderLogRepository;
    this.licenseService = licenseService;
    this.realtimeEventService = realtimeEventService;
    this.portalUrl = portalUrl;
  }

  // Runs every day at 9:00 AM server time
  @Scheduled(cron = "0 0 9 * * *")
  @Transactional
  public void scheduledDailyCheck() {
    runReminderSweep(false);
  }

  @Transactional
  public Map<String, Object> runReminderSweep(boolean forceIgnoreCooldown) {
    List<Subscription> subs = subscriptionRepository.findAll();
    Instant now = Instant.now();
    int remindersSent = 0;
    int blockedCount = 0;

    for (Subscription sub : subs) {
      SubscriptionStatus status = licenseService.evaluateStatus(sub);
      if (status == SubscriptionStatus.ACTIVE) {
        continue;
      }

      boolean cooledDown = forceIgnoreCooldown
          || sub.getLastReminderSentAt() == null
          || Duration.between(sub.getLastReminderSentAt(), now).toHours() >= 20;

      if (!cooledDown) {
        if (status == SubscriptionStatus.EXPIRED) blockedCount++;
        continue;
      }

      Project project = sub.getProject();
      User owner = project.getOwner();
      String rechargeLink = portalUrl + "/?recharge=" + project.getLicenseKey();

      if (status == SubscriptionStatus.EXPIRING_SOON) {
        String msg = String.format(
            "Reminder: %s (%s) expires soon. Recharge Rs %d at %s to avoid service lock.",
            project.getProjectName(), project.getLicenseKey(), project.getMonthlyPriceInr(), rechargeLink);
        logReminder(project, ReminderChannel.EMAIL, "EXPIRY_WARNING", owner.getEmail(), msg);
        if (owner.getPhone() != null && !owner.getPhone().isBlank()) {
          logReminder(project, ReminderChannel.WHATSAPP, "EXPIRY_WARNING", owner.getPhone(), msg);
        }
        remindersSent++;
      } else if (status == SubscriptionStatus.EXPIRED) {
        blockedCount++;
        String msg = String.format(
            "Service Blocked: %s (%s) has expired. Recharge Rs %d via Razorpay at %s to unlock immediately.",
            project.getProjectName(), project.getLicenseKey(), project.getMonthlyPriceInr(), rechargeLink);
        logReminder(project, ReminderChannel.EMAIL, "SERVICE_BLOCKED_NOTICE", owner.getEmail(), msg);
        if (owner.getPhone() != null && !owner.getPhone().isBlank()) {
          logReminder(project, ReminderChannel.WHATSAPP, "SERVICE_BLOCKED_NOTICE", owner.getPhone(), msg);
        }
        remindersSent++;
      }

      sub.setLastReminderSentAt(now);
      subscriptionRepository.save(sub);
    }

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("checkedSubscriptions", subs.size());
    result.put("remindersDispatched", remindersSent);
    result.put("currentlyBlocked", blockedCount);
    result.put("timestamp", now.toString());
    if (remindersSent > 0) {
      realtimeEventService.notifyGlobalSync("REMINDERS_DISPATCHED", null);
    }
    return result;
  }

  @Transactional
  public Map<String, Object> dispatchManualWhatsAppWarning(Project project, Subscription sub) {
    User owner = project.getOwner();
    String rechargeLink = portalUrl + "/?recharge=" + project.getLicenseKey();
    String message = String.format(
        "Hello %s, warning from PlotGuard: your plotting website license for %s (%s) is expiring soon! "
            + "Please recharge Rs %d via Razorpay to avoid service lock: %s",
        owner.getFullName(),
        project.getProjectName(),
        project.getLicenseKey(),
        project.getMonthlyPriceInr(),
        rechargeLink);

    String rawPhone = owner.getPhone() != null ? owner.getPhone().trim() : "";
    String digitsOnly = PhoneUtils.whatsappDigits(rawPhone);

    String recipient = !rawPhone.isBlank() ? rawPhone : owner.getEmail();
    logReminder(project, ReminderChannel.WHATSAPP, "MANUAL_WHATSAPP_WARN", recipient, message);

    Instant now = Instant.now();
    sub.setLastReminderSentAt(now);
    subscriptionRepository.save(sub);

    String waMeUrl = !digitsOnly.isEmpty()
        ? "https://wa.me/" + digitsOnly + "?text=" + URLEncoder.encode(message, StandardCharsets.UTF_8)
        : null;

    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("logged", true);
    payload.put("channel", "WHATSAPP");
    payload.put("recipientName", owner.getFullName());
    payload.put("phone", rawPhone);
    payload.put("cleanedPhone", digitsOnly);
    payload.put("message", message);
    payload.put("waMeUrl", waMeUrl);
    payload.put("sentAt", now.toString());
    return payload;
  }

  private void logReminder(
      Project project, ReminderChannel channel, String type, String recipient, String preview) {
    ReminderLog log = new ReminderLog();
    log.setProject(project);
    log.setChannel(channel);
    log.setReminderType(type);
    log.setRecipient(recipient);
    log.setMessagePreview(preview);
    reminderLogRepository.save(log);
  }
}

