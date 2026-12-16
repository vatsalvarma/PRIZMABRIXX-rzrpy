package com.plotguard.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.plotguard.config.PhoneUtils;
import com.plotguard.entity.AdCampaign;
import com.plotguard.entity.Lead;
import com.plotguard.entity.LeadStatus;
import com.plotguard.entity.Project;
import com.plotguard.repository.AdCampaignRepository;
import com.plotguard.repository.LeadRepository;
import com.plotguard.repository.ProjectRepository;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LeadService {
  private final LeadRepository leadRepository;
  private final ProjectRepository projectRepository;
  private final AdCampaignRepository adCampaignRepository;
  private final RealtimeEventService realtimeEventService;
  private final String portalUrl;

  public LeadService(
      LeadRepository leadRepository,
      ProjectRepository projectRepository,
      AdCampaignRepository adCampaignRepository,
      RealtimeEventService realtimeEventService,
      @Value("${app.portal-url:http://localhost:5173}") String portalUrl) {
    this.leadRepository = leadRepository;
    this.projectRepository = projectRepository;
    this.adCampaignRepository = adCampaignRepository;
    this.realtimeEventService = realtimeEventService;
    this.portalUrl = portalUrl != null ? portalUrl.replaceAll("/+$", "") : "http://localhost:5173";
  }

  @Transactional
  public Map<String, Object> captureLead(
      String licenseKey,
      String buyerName,
      String buyerPhone,
      String buyerEmail,
      String source,
      String utmCampaign,
      String plotInterest,
      String notes) {
    Project project = projectRepository.findByLicenseKey(licenseKey)
        .orElseThrow(() -> new IllegalArgumentException("Unknown project license key: " + licenseKey));

    String normalizedPhone = PhoneUtils.normalize(buyerPhone);
    if (normalizedPhone == null) {
      normalizedPhone = buyerPhone.trim();
    }
    String cleanSource = (source != null && !source.isBlank()) ? source.trim().toUpperCase() : "DIRECT";

    Optional<Lead> existingOpt = leadRepository.findFirstByProjectIdAndBuyerPhone(project.getId(), normalizedPhone);
    if (existingOpt.isPresent()) {
      Lead existing = existingOpt.get();
      if (plotInterest != null && !plotInterest.isBlank()) {
        existing.setPlotInterest(plotInterest);
      }
      if (notes != null && !notes.isBlank()) {
        existing.setNotes((existing.getNotes() != null ? existing.getNotes() + " | " : "") + notes);
      }
      leadRepository.save(existing);
      realtimeEventService.notifyLeadCaptured(existing, true);
      return Map.of(
          "leadId", existing.getId(),
          "deduplicated", true,
          "projectName", project.getProjectName(),
          "source", existing.getSource(),
          "message", "Existing buyer inquiry updated (duplicate phone prevented)"
      );
    }

    Lead lead = new Lead();
    lead.setProject(project);
    lead.setBuyerName(buyerName.trim());
    lead.setBuyerPhone(normalizedPhone);
    lead.setBuyerEmail(buyerEmail != null ? buyerEmail.trim() : null);
    lead.setSource(cleanSource);
    lead.setUtmCampaign(utmCampaign != null ? utmCampaign.trim() : null);
    lead.setPlotInterest(plotInterest != null ? plotInterest.trim() : null);
    lead.setNotes(notes != null ? notes.trim() : null);
    lead.setStatus(LeadStatus.NEW);
    Lead saved = leadRepository.save(lead);
    realtimeEventService.notifyLeadCaptured(saved, false);

    Map<String, Object> out = new LinkedHashMap<>();
    out.put("leadId", saved.getId());
    out.put("deduplicated", false);
    out.put("projectName", project.getProjectName());
    out.put("source", saved.getSource());
    out.put("message", "Lead captured and routed to builder CRM");
    return out;
  }

  @Transactional
  public Map<String, Object> handleExternalWebhook(String source, JsonNode body) {
    String licenseKey = firstNonBlank(
        body.path("licenseKey").asText(""),
        body.path("project_key").asText(""),
        body.path("license_key").asText("")
    );
    String name = firstNonBlank(
        body.path("buyerName").asText(""),
        body.path("name").asText(""),
        body.path("buyer").path("name").asText(""),
        "Portal Inquiry"
    );
    String phone = firstNonBlank(
        body.path("buyerPhone").asText(""),
        body.path("phone").asText(""),
        body.path("buyer").path("phone").asText("")
    );
    String email = firstNonBlank(
        body.path("buyerEmail").asText(""),
        body.path("email").asText(""),
        body.path("buyer").path("email").asText("")
    );
    String message = firstNonBlank(
        body.path("message").asText(""),
        body.path("notes").asText(""),
        "Captured via " + source + " webhook"
    );
    String plot = body.path("plotInterest").asText("");

    if (licenseKey.isBlank() || phone.isBlank()) {
      throw new IllegalArgumentException("Webhook requires licenseKey and buyer phone");
    }
    return captureLead(licenseKey, name, phone, email, source, "webhook", plot, message);
  }

  @Transactional
  public AdCampaign createCampaignLink(
      Project project, String platform, String campaignName, String baseSiteUrl) {
    String utmSource = platform.trim().toLowerCase().replaceAll("[^a-z0-9]+", "_");
    String targetBase = (baseSiteUrl != null && !baseSiteUrl.isBlank())
        ? baseSiteUrl.trim()
        : (project.getSiteDomain() != null && !project.getSiteDomain().isBlank()
            ? project.getSiteDomain()
            : portalUrl + "/#/site/" + project.getLicenseKey());

    String sep = targetBase.contains("?") ? "&" : "?";
    String trackedUrl = targetBase
        + sep + "utm_source=" + encode(utmSource)
        + "&utm_campaign=" + encode(campaignName)
        + "&project_key=" + encode(project.getLicenseKey());

    AdCampaign campaign = new AdCampaign();
    campaign.setProject(project);
    campaign.setPlatform(platform.trim());
    campaign.setCampaignName(campaignName.trim());
    campaign.setUtmSource(utmSource);
    campaign.setTrackedUrl(trackedUrl);
    return adCampaignRepository.save(campaign);
  }

  private static String encode(String v) {
    return URLEncoder.encode(v, StandardCharsets.UTF_8);
  }

  private static String firstNonBlank(String... values) {
    for (String v : values) {
      if (v != null && !v.isBlank()) return v;
    }
    return "";
  }
}

