package com.plotguard.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plotguard.entity.*;
import com.plotguard.repository.LeadRepository;
import com.plotguard.repository.ProjectModificationImageRepository;
import com.plotguard.repository.ProjectModificationRepository;
import com.plotguard.repository.SubscriptionRepository;
import com.plotguard.service.LicenseService;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class DtoMapper {
  private final SubscriptionRepository subscriptionRepository;
  private final LeadRepository leadRepository;
  private final ProjectModificationRepository modificationRepository;
  private final ProjectModificationImageRepository modificationImageRepository;
  private final LicenseService licenseService;
  private final ObjectMapper objectMapper;

  public DtoMapper(
      SubscriptionRepository subscriptionRepository,
      LeadRepository leadRepository,
      ProjectModificationRepository modificationRepository,
      ProjectModificationImageRepository modificationImageRepository,
      LicenseService licenseService,
      ObjectMapper objectMapper) {
    this.subscriptionRepository = subscriptionRepository;
    this.leadRepository = leadRepository;
    this.modificationRepository = modificationRepository;
    this.modificationImageRepository = modificationImageRepository;
    this.licenseService = licenseService;
    this.objectMapper = objectMapper;
  }

  public Map<String, Object> toUserDto(User u) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", u.getId());
    m.put("username", u.getUsername());
    m.put("fullName", u.getFullName());
    m.put("companyName", u.getCompanyName());
    m.put("email", u.getEmail());
    m.put("phone", u.getPhone());
    m.put("role", u.getRole().name());
    m.put("projectCredits", u.getProjectCredits() != null ? u.getProjectCredits() : 0);
    m.put("planCreditsExpiresAt", u.getPlanCreditsExpiresAt() != null ? u.getPlanCreditsExpiresAt().toString() : null);
    return m;
  }

  public Map<String, Object> toProjectDto(Project p) {
    Subscription sub = subscriptionRepository.findByProjectId(p.getId()).orElse(null);
    SubscriptionStatus status = sub != null ? licenseService.evaluateStatus(sub) : SubscriptionStatus.EXPIRED;
    long daysLeft = sub != null ? Duration.between(Instant.now(), sub.getExpiresAt()).toDays() : 0;

    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", p.getId());
    m.put("ownerId", p.getOwner().getId());
    m.put("ownerName", p.getOwner().getFullName());
    m.put("ownerPhone", p.getOwner().getPhone());
    m.put("companyName", p.getOwner().getCompanyName());
    m.put("projectName", p.getProjectName());
    m.put("city", p.getCity());
    m.put("reraNumber", p.getReraNumber());
    m.put("licenseKey", p.getLicenseKey());
    m.put("siteDomain", p.getSiteDomain());
    m.put("monthlyPriceInr", p.getMonthlyPriceInr());
    m.put("plotsJson", p.getPlotsJson());
    m.put("status", status.name());
    m.put("active", status != SubscriptionStatus.EXPIRED);
    m.put("expiresAt", sub != null ? sub.getExpiresAt().toString() : null);
    m.put("daysRemaining", daysLeft);
    m.put("leadCount", leadRepository.countByProjectId(p.getId()));
    m.put("modificationCount", modificationRepository.countByProjectId(p.getId()));
    return m;
  }

  public Map<String, Object> toLeadDto(Lead l) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", l.getId());
    m.put("projectId", l.getProject().getId());
    m.put("projectName", l.getProject().getProjectName());
    m.put("licenseKey", l.getProject().getLicenseKey());
    m.put("buyerName", l.getBuyerName());
    m.put("buyerPhone", l.getBuyerPhone());
    m.put("buyerEmail", l.getBuyerEmail());
    m.put("source", l.getSource());
    m.put("utmCampaign", l.getUtmCampaign());
    m.put("plotInterest", l.getPlotInterest());
    m.put("notes", l.getNotes());
    m.put("status", l.getStatus().name());
    m.put("createdAt", l.getCreatedAt().toString());
    return m;
  }

  public Map<String, Object> toPaymentDto(Payment p) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", p.getId());
    m.put("projectId", p.getProject() != null ? p.getProject().getId() : null);
    m.put("projectName", p.getProject() != null
        ? p.getProject().getProjectName()
        : (p.getPlanCode() != null ? "New Plan (" + p.getPlanCode() + ")" : "Pending Plan Order"));
    m.put("razorpayOrderId", p.getRazorpayOrderId());
    m.put("razorpayPaymentId", p.getRazorpayPaymentId());
    m.put("amountInr", p.getAmountPaise() / 100);
    m.put("originalAmountInr", p.getOriginalAmountPaise() != null ? p.getOriginalAmountPaise() / 100 : p.getAmountPaise() / 100);
    m.put("discountPercent", p.getDiscountPercent() != null ? p.getDiscountPercent() : 0);
    m.put("discountInr", p.getDiscountPaise() != null ? p.getDiscountPaise() / 100 : 0);
    m.put("couponCode", p.getCouponCode());
    m.put("planCode", p.getPlanCode());
    m.put("currency", p.getCurrency());
    m.put("status", p.getStatus().name());
    m.put("demoMode", p.isDemoMode());
    m.put("paidAt", p.getPaidAt() != null ? p.getPaidAt().toString() : null);
    m.put("createdAt", p.getCreatedAt().toString());
    return m;
  }

  public Map<String, Object> toPlanDto(SubscriptionPlan sp) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", sp.getId());
    m.put("code", sp.getCode());
    m.put("name", sp.getName());
    m.put("projectCount", sp.getProjectCount());
    m.put("priceInr", sp.getPriceInr());
    m.put("originalPriceInr", sp.getOriginalPriceInr());
    m.put("savingsInr", Math.max(0, sp.getOriginalPriceInr() - sp.getPriceInr()));
    m.put("validityDays", sp.getValidityDays());
    m.put("badge", sp.getBadge());
    m.put("description", sp.getDescription());
    m.put("active", sp.isActive());
    return m;
  }

  public Map<String, Object> toCouponDto(Coupon c) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", c.getId());
    m.put("code", c.getCode());
    m.put("discountPercent", c.getDiscountPercent());
    m.put("title", c.getTitle());
    m.put("description", c.getDescription());
    m.put("active", c.isActive());
    m.put("usageCount", c.getUsageCount() != null ? c.getUsageCount() : 0);
    m.put("createdAt", c.getCreatedAt().toString());
    return m;
  }

  public Map<String, Object> toCampaignDto(AdCampaign c) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", c.getId());
    m.put("projectId", c.getProject().getId());
    m.put("projectName", c.getProject().getProjectName());
    m.put("platform", c.getPlatform());
    m.put("campaignName", c.getCampaignName());
    m.put("utmSource", c.getUtmSource());
    m.put("trackedUrl", c.getTrackedUrl());
    m.put("clicksCount", c.getClicksCount());
    m.put("createdAt", c.getCreatedAt().toString());
    return m;
  }

  public Map<String, Object> toReminderDto(ReminderLog r) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", r.getId());
    m.put("projectId", r.getProject().getId());
    m.put("projectName", r.getProject().getProjectName());
    m.put("channel", r.getChannel().name());
    m.put("reminderType", r.getReminderType());
    m.put("recipient", r.getRecipient());
    m.put("messagePreview", r.getMessagePreview());
    m.put("sentAt", r.getSentAt().toString());
    return m;
  }

  public Map<String, Object> toNotificationDto(AppNotification n) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", n.getId());
    m.put("recipientRole", n.getRecipientRole());
    m.put("recipientUserId", n.getRecipientUserId());
    m.put("eventType", n.getEventType());
    m.put("title", n.getTitle());
    m.put("message", n.getMessage());
    m.put("projectId", n.getProjectId());
    m.put("licenseKey", n.getLicenseKey());
    m.put("read", n.isRead());
    m.put("createdAt", n.getCreatedAt().toString());
    return m;
  }

  public Map<String, Object> toModificationDto(ProjectModification mod) {
    List<String> referenceLinks = Collections.emptyList();
    if (mod.getReferenceLinksJson() != null && !mod.getReferenceLinksJson().isBlank()) {
      try {
        referenceLinks = objectMapper.readValue(mod.getReferenceLinksJson(), new TypeReference<>() {});
      } catch (Exception ignored) {
        referenceLinks = Collections.emptyList();
      }
    }

    List<ProjectModificationImage> storedImages =
        modificationImageRepository.findByModificationIdOrderByIdAsc(mod.getId());
    List<Map<String, Object>> images = new java.util.ArrayList<>();
    if (!storedImages.isEmpty()) {
      for (ProjectModificationImage img : storedImages) {
        Map<String, Object> im = new LinkedHashMap<>();
        im.put("id", img.getId());
        im.put("name", img.getFileName());
        im.put("mimeType", img.getMimeType());
        im.put("sizeBytes", img.getSizeBytes());
        im.put("dataUrl", img.getDataUrl());
        images.add(im);
      }
    } else if (mod.getImagesJson() != null && !mod.getImagesJson().isBlank()) {
      try {
        images = objectMapper.readValue(mod.getImagesJson(), new TypeReference<>() {});
      } catch (Exception ignored) {
        images = Collections.emptyList();
      }
    }

    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", mod.getId());
    m.put("projectId", mod.getProject().getId());
    m.put("projectName", mod.getProject().getProjectName());
    m.put("licenseKey", mod.getProject().getLicenseKey());
    m.put("city", mod.getProject().getCity());
    m.put("submittedById", mod.getSubmittedBy().getId());
    m.put("submittedByName", mod.getSubmittedBy().getFullName());
    m.put("instructions", mod.getInstructions());
    m.put("referenceLinks", referenceLinks);
    m.put("images", images);
    m.put("status", mod.getStatus().name());
    m.put("adminNote", mod.getAdminNote());
    m.put("createdAt", mod.getCreatedAt().toString());
    m.put("updatedAt", mod.getUpdatedAt().toString());
    return m;
  }
}

