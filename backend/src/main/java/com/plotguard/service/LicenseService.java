package com.plotguard.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plotguard.entity.Project;
import com.plotguard.entity.Subscription;
import com.plotguard.entity.SubscriptionStatus;
import com.plotguard.entity.User;
import com.plotguard.repository.ProjectRepository;
import com.plotguard.repository.SubscriptionRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LicenseService {
  private final ProjectRepository projectRepository;
  private final SubscriptionRepository subscriptionRepository;
  private final ObjectMapper objectMapper;
  private final String portalUrl;
  private final int reminderDaysBefore;

  public LicenseService(
      ProjectRepository projectRepository,
      SubscriptionRepository subscriptionRepository,
      ObjectMapper objectMapper,
      @Value("${app.portal-url}") String portalUrl,
      @Value("${app.billing.reminder-days-before:3}") int reminderDaysBefore) {
    this.projectRepository = projectRepository;
    this.subscriptionRepository = subscriptionRepository;
    this.objectMapper = objectMapper;
    this.portalUrl = portalUrl;
    this.reminderDaysBefore = reminderDaysBefore;
  }

  @Transactional
  public SubscriptionStatus evaluateStatus(Subscription sub) {
    Instant now = Instant.now();
    Instant expiresAt = sub.getExpiresAt();
    int graceDays = sub.getGraceDays() != null ? sub.getGraceDays() : 2;
    Instant hardStopAt = expiresAt.plus(Duration.ofDays(graceDays));

    SubscriptionStatus computed;
    if (now.isAfter(hardStopAt)) {
      computed = SubscriptionStatus.EXPIRED;
    } else if (now.isAfter(expiresAt.minus(Duration.ofDays(reminderDaysBefore)))) {
      computed = SubscriptionStatus.EXPIRING_SOON;
    } else {
      computed = SubscriptionStatus.ACTIVE;
    }

    if (sub.getStatus() != computed) {
      sub.setStatus(computed);
      sub.setUpdatedAt(now);
      subscriptionRepository.save(sub);
    }
    return computed;
  }

  @Transactional
  public Map<String, Object> verifyLicense(String licenseKey) {
    Project project = projectRepository.findByLicenseKey(licenseKey)
        .orElseThrow(() -> new IllegalArgumentException("Invalid license key: " + licenseKey));
    Subscription sub = subscriptionRepository.findByProjectId(project.getId())
        .orElseThrow(() -> new IllegalStateException("No subscription configured for project"));

    SubscriptionStatus status = evaluateStatus(sub);
    Instant now = Instant.now();
    long daysRemaining = Duration.between(now, sub.getExpiresAt()).toDays();
    boolean active = status != SubscriptionStatus.EXPIRED;

    String warningMessage = null;
    if (status == SubscriptionStatus.EXPIRING_SOON) {
      warningMessage = daysRemaining < 0
          ? "Plan expired! In grace period — recharge immediately to avoid service lock."
          : "Plan expires in " + Math.max(0, daysRemaining) + " day(s). Please recharge soon.";
    }

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("licenseKey", project.getLicenseKey());
    out.put("projectId", project.getId());
    out.put("projectName", project.getProjectName());
    out.put("city", project.getCity());
    out.put("reraNumber", project.getReraNumber());
    out.put("active", active);
    out.put("blocked", !active);
    out.put("status", status.name());
    out.put("expiresAt", sub.getExpiresAt().toString());
    out.put("daysRemaining", daysRemaining);
    out.put("monthlyPriceInr", project.getMonthlyPriceInr());
    out.put("warningMessage", warningMessage);
    out.put("rechargeUrl", portalUrl + "/?recharge=" + project.getLicenseKey());
    return out;
  }

  @Transactional
  public Map<String, Object> getProjectDataForSite(String licenseKey) {
    Map<String, Object> verification = verifyLicense(licenseKey);
    if (Boolean.FALSE.equals(verification.get("active"))) {
      return verification;
    }

    Project project = projectRepository.findByLicenseKey(licenseKey).orElseThrow();
    List<Map<String, Object>> plots = parsePlots(project.getPlotsJson());
    verification.put("plots", plots);
    return verification;
  }

  @Transactional
  public Project provisionProject(
      User owner,
      String projectName,
      String city,
      String reraNumber,
      String siteDomain,
      int monthlyPriceInr,
      Instant expiresAt) {
    String cleanName = projectName.trim();
    String prefix = cleanName.replaceAll("[^A-Za-z0-9]", "").toUpperCase();
    if (prefix.isEmpty()) prefix = "PLOT";
    prefix = prefix.length() > 6 ? prefix.substring(0, 6) : prefix;
    String licenseKey = "PRJ-" + prefix + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();

    Project p = new Project();
    p.setOwner(owner);
    p.setProjectName(cleanName);
    p.setCity(city != null && !city.isBlank() ? city.trim() : null);
    p.setReraNumber(reraNumber != null && !reraNumber.isBlank() ? reraNumber.trim() : null);
    p.setLicenseKey(licenseKey);
    p.setSiteDomain(siteDomain != null && !siteDomain.isBlank() ? siteDomain.trim() : null);
    p.setMonthlyPriceInr(monthlyPriceInr);
    p.setPlotsJson("""
        [
          {"plotNo":"Plot 1","sizeSqFt":1200,"facing":"East","priceInr":2200000,"status":"AVAILABLE"},
          {"plotNo":"Plot 2","sizeSqFt":1500,"facing":"North","priceInr":2800000,"status":"AVAILABLE"}
        ]
        """);
    Project saved = projectRepository.save(p);

    Instant now = Instant.now();
    Subscription sub = new Subscription();
    sub.setProject(saved);
    sub.setStartsAt(now);
    sub.setExpiresAt(expiresAt != null ? expiresAt : now.plus(Duration.ofDays(30)));
    sub.setGraceDays(2);
    sub.setStatus(SubscriptionStatus.ACTIVE);
    subscriptionRepository.save(sub);
    return saved;
  }

  private List<Map<String, Object>> parsePlots(String plotsJson) {
    if (plotsJson == null || plotsJson.isBlank()) {
      return Collections.emptyList();
    }
    try {
      return objectMapper.readValue(plotsJson, new TypeReference<>() {});
    } catch (Exception e) {
      return Collections.emptyList();
    }
  }
}

