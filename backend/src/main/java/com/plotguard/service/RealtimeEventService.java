package com.plotguard.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plotguard.config.PlotGuardWebSocketHandler;
import com.plotguard.controller.DtoMapper;
import com.plotguard.entity.AppNotification;
import com.plotguard.entity.Lead;
import com.plotguard.entity.Payment;
import com.plotguard.entity.Project;
import com.plotguard.entity.ProjectModification;
import com.plotguard.entity.User;
import com.plotguard.repository.AppNotificationRepository;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class RealtimeEventService {
  private final PlotGuardWebSocketHandler wsHandler;
  private final AppNotificationRepository notificationRepository;
  private final DtoMapper dtoMapper;
  private final ObjectMapper objectMapper;

  public RealtimeEventService(
      PlotGuardWebSocketHandler wsHandler,
      AppNotificationRepository notificationRepository,
      DtoMapper dtoMapper,
      ObjectMapper objectMapper) {
    this.wsHandler = wsHandler;
    this.notificationRepository = notificationRepository;
    this.dtoMapper = dtoMapper;
    this.objectMapper = objectMapper;
  }

  public void notifyPaymentAndProjects(
      Payment payment, User client, List<Project> createdProjects, Project renewedProject) {
    int amountInr = payment.getAmountPaise() / 100;
    String couponInfo = payment.getCouponCode() != null
        ? " (Coupon " + payment.getCouponCode() + " -" + payment.getDiscountPercent() + "%)"
        : "";

    if (createdProjects != null && !createdProjects.isEmpty()) {
      String names = createdProjects.stream()
          .map(p -> p.getProjectName() + " [" + p.getLicenseKey() + "]")
          .collect(Collectors.joining(", "));

      String adminTitle = String.format(
          "Payment ₹%d Received • %d Active Project(s) Created",
          amountInr, createdProjects.size());
      String adminMsg = String.format(
          "%s paid ₹%d%s and launched %d active project(s): %s",
          client.getFullName(), amountInr, couponInfo, createdProjects.size(), names);

      AppNotification adminNotif = saveNotification(
          "ADMIN",
          null,
          "PAYMENT_PROJECTS_CREATED",
          adminTitle,
          adminMsg,
          createdProjects.get(0).getId(),
          createdProjects.get(0).getLicenseKey());

      pushNotificationFrame("ADMIN", null, adminNotif);

      String clientTitle = String.format(
          "Plan Activated • %d New Project(s) Ready", createdProjects.size());
      AppNotification clientNotif = saveNotification(
          "CLIENT",
          client.getId(),
          "PAYMENT_PROJECTS_CREATED",
          clientTitle,
          "Payment ₹" + amountInr + " verified. Active projects: " + names,
          createdProjects.get(0).getId(),
          createdProjects.get(0).getLicenseKey());

      pushNotificationFrame("CLIENT", client.getId(), clientNotif);

      for (Project proj : createdProjects) {
        broadcastLicenseChange(proj.getLicenseKey(), "ACTIVE");
      }
      broadcastDataSync("PROJECTS_CREATED", client.getId(), createdProjects.get(0).getLicenseKey());
      return;
    }

    if (renewedProject != null) {
      String adminTitle = "Razorpay Renewal ₹" + amountInr + " • " + renewedProject.getProjectName();
      String adminMsg = String.format(
          "%s renewed %s (%s) for ₹%d%s (+30 days ACTIVE).",
          client.getFullName(),
          renewedProject.getProjectName(),
          renewedProject.getLicenseKey(),
          amountInr,
          couponInfo);

      AppNotification adminNotif = saveNotification(
          "ADMIN",
          null,
          "PAYMENT_CAPTURED",
          adminTitle,
          adminMsg,
          renewedProject.getId(),
          renewedProject.getLicenseKey());
      pushNotificationFrame("ADMIN", null, adminNotif);

      AppNotification clientNotif = saveNotification(
          "CLIENT",
          renewedProject.getOwner().getId(),
          "PAYMENT_CAPTURED",
          "License Unlocked • " + renewedProject.getProjectName(),
          "Payment ₹" + amountInr + " verified! Extended active period by 30 days.",
          renewedProject.getId(),
          renewedProject.getLicenseKey());
      pushNotificationFrame("CLIENT", renewedProject.getOwner().getId(), clientNotif);

      broadcastLicenseChange(renewedProject.getLicenseKey(), "ACTIVE");
      broadcastDataSync("PAYMENT_CAPTURED", renewedProject.getOwner().getId(), renewedProject.getLicenseKey());
    }
  }

  public void notifyProjectChanged(String eventType, Project project, String customTitle, String customMsg) {
    Long ownerId = project.getOwner().getId();
    if (customTitle != null) {
      AppNotification adminNotif = saveNotification(
          "ADMIN",
          null,
          eventType,
          customTitle,
          customMsg,
          project.getId(),
          project.getLicenseKey());
      pushNotificationFrame("ADMIN", null, adminNotif);

      AppNotification clientNotif = saveNotification(
          "CLIENT",
          ownerId,
          eventType,
          customTitle,
          customMsg,
          project.getId(),
          project.getLicenseKey());
      pushNotificationFrame("CLIENT", ownerId, clientNotif);
    }
    broadcastLicenseChange(project.getLicenseKey(), null);
    broadcastDataSync(eventType, ownerId, project.getLicenseKey());
  }

  public void notifyLeadCaptured(Lead lead, boolean deduplicated) {
    Project project = lead.getProject();
    Long ownerId = project.getOwner().getId();
    String title = deduplicated
        ? "Updated Lead • " + lead.getBuyerName()
        : "New " + lead.getSource() + " Lead • " + lead.getBuyerName();
    String msg = String.format(
        "%s (%s) inquired on %s%s",
        lead.getBuyerName(),
        lead.getBuyerPhone(),
        project.getProjectName(),
        lead.getPlotInterest() != null && !lead.getPlotInterest().isBlank() ? " • " + lead.getPlotInterest() : "");

    AppNotification adminNotif = saveNotification(
        "ADMIN", null, "LEAD_CAPTURED", title, msg, project.getId(), project.getLicenseKey());
    pushNotificationFrame("ADMIN", null, adminNotif);

    AppNotification clientNotif = saveNotification(
        "CLIENT", ownerId, "LEAD_CAPTURED", title, msg, project.getId(), project.getLicenseKey());
    pushNotificationFrame("CLIENT", ownerId, clientNotif);

    broadcastDataSync("LEAD_CAPTURED", ownerId, project.getLicenseKey());
  }

  public void notifyProjectModificationSubmitted(ProjectModification mod, User actor, int imageCount, int linkCount) {
    Project project = mod.getProject();
    Long ownerId = project.getOwner().getId();
    String summary = mod.getInstructions().replaceAll("\\s+", " ").trim();
    if (summary.length() > 140) {
      summary = summary.substring(0, 140) + "...";
    }
    String extras = "";
    if (imageCount > 0 || linkCount > 0) {
      extras = " [" + imageCount + " image(s), " + linkCount + " link(s)]";
    }
    String title = "Project Update Request • " + project.getProjectName();
    String msg = actor.getFullName() + " requested modifications on " + project.getProjectName()
        + " (" + project.getLicenseKey() + ")" + extras + ": " + summary;
    if (msg.length() > 495) {
      msg = msg.substring(0, 492) + "...";
    }

    AppNotification adminNotif = saveNotification(
        "ADMIN",
        null,
        "PROJECT_MODIFICATION_REQUESTED",
        title,
        msg,
        project.getId(),
        project.getLicenseKey());
    pushNotificationFrame("ADMIN", null, adminNotif);
    broadcastDataSync("PROJECT_MODIFICATION_REQUESTED", ownerId, project.getLicenseKey());
  }

  public void notifyProjectModificationUpdated(ProjectModification mod) {
    Project project = mod.getProject();
    Long ownerId = project.getOwner().getId();
    String statusLabel = mod.getStatus().name().replace('_', ' ');
    String title = "Update Request " + statusLabel + " • " + project.getProjectName();
    String msg = "Your modification request for " + project.getProjectName() + " (" + project.getLicenseKey()
        + ") is now " + statusLabel
        + (mod.getAdminNote() != null && !mod.getAdminNote().isBlank() ? ": " + mod.getAdminNote() : ".");
    if (msg.length() > 495) {
      msg = msg.substring(0, 492) + "...";
    }

    AppNotification clientNotif = saveNotification(
        "CLIENT",
        ownerId,
        "PROJECT_MODIFICATION_UPDATED",
        title,
        msg,
        project.getId(),
        project.getLicenseKey());
    pushNotificationFrame("CLIENT", ownerId, clientNotif);
    broadcastDataSync("PROJECT_MODIFICATION_UPDATED", ownerId, project.getLicenseKey());
  }

  public void notifyGlobalSync(String eventType, Long ownerId) {
    broadcastDataSync(eventType, ownerId, null);
  }

  private AppNotification saveNotification(
      String role,
      Long userId,
      String eventType,
      String title,
      String message,
      Long projectId,
      String licenseKey) {
    AppNotification n = new AppNotification();
    n.setRecipientRole(role);
    n.setRecipientUserId(userId);
    n.setEventType(eventType);
    n.setTitle(title);
    n.setMessage(message);
    n.setProjectId(projectId);
    n.setLicenseKey(licenseKey);
    return notificationRepository.save(n);
  }

  private void pushNotificationFrame(String role, Long userId, AppNotification n) {
    Map<String, Object> frame = new LinkedHashMap<>();
    frame.put("type", "NOTIFICATION");
    frame.put("eventType", n.getEventType());
    frame.put("notification", dtoMapper.toNotificationDto(n));
    String json = toJson(frame);
    if (json == null) return;
    if ("ADMIN".equals(role)) {
      wsHandler.sendToAdmins(json);
    } else if (userId != null) {
      wsHandler.sendToUser(userId, json);
    }
  }

  private void broadcastDataSync(String eventType, Long ownerId, String licenseKey) {
    Map<String, Object> frame = new LinkedHashMap<>();
    frame.put("type", "DATA_SYNC");
    frame.put("eventType", eventType);
    if (licenseKey != null) frame.put("licenseKey", licenseKey);
    String json = toJson(frame);
    if (json == null) return;
    wsHandler.sendToAdmins(json);
    if (ownerId != null) {
      wsHandler.sendToUser(ownerId, json);
    }
  }

  private void broadcastLicenseChange(String licenseKey, String statusHint) {
    if (licenseKey == null || licenseKey.isBlank()) return;
    Map<String, Object> frame = new LinkedHashMap<>();
    frame.put("type", "LICENSE_CHANGED");
    frame.put("licenseKey", licenseKey);
    if (statusHint != null) frame.put("status", statusHint);
    String json = toJson(frame);
    if (json != null) {
      wsHandler.sendToPublicLicenseWatchers(licenseKey, json);
    }
  }

  private String toJson(Object obj) {
    try {
      return objectMapper.writeValueAsString(obj);
    } catch (Exception e) {
      return null;
    }
  }
}

