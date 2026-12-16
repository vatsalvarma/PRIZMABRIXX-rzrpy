package com.plotguard.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plotguard.entity.*;
import com.plotguard.repository.*;
import com.plotguard.service.LeadService;
import com.plotguard.service.LicenseService;
import com.plotguard.service.RealtimeEventService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/portal")
public class ClientPortalController {
  private final ProjectRepository projectRepository;
  private final LeadRepository leadRepository;
  private final PaymentRepository paymentRepository;
  private final AdCampaignRepository adCampaignRepository;
  private final ReminderLogRepository reminderLogRepository;
  private final SubscriptionPlanRepository subscriptionPlanRepository;
  private final UserRepository userRepository;
  private final AppNotificationRepository notificationRepository;
  private final ProjectModificationRepository modificationRepository;
  private final ProjectModificationImageRepository modificationImageRepository;
  private final LeadService leadService;
  private final LicenseService licenseService;
  private final RealtimeEventService realtimeEventService;
  private final DtoMapper dtoMapper;
  private final ObjectMapper objectMapper;

  public ClientPortalController(
      ProjectRepository projectRepository,
      LeadRepository leadRepository,
      PaymentRepository paymentRepository,
      AdCampaignRepository adCampaignRepository,
      ReminderLogRepository reminderLogRepository,
      SubscriptionPlanRepository subscriptionPlanRepository,
      UserRepository userRepository,
      AppNotificationRepository notificationRepository,
      ProjectModificationRepository modificationRepository,
      ProjectModificationImageRepository modificationImageRepository,
      LeadService leadService,
      LicenseService licenseService,
      RealtimeEventService realtimeEventService,
      DtoMapper dtoMapper,
      ObjectMapper objectMapper) {
    this.projectRepository = projectRepository;
    this.leadRepository = leadRepository;
    this.paymentRepository = paymentRepository;
    this.adCampaignRepository = adCampaignRepository;
    this.reminderLogRepository = reminderLogRepository;
    this.subscriptionPlanRepository = subscriptionPlanRepository;
    this.userRepository = userRepository;
    this.notificationRepository = notificationRepository;
    this.modificationRepository = modificationRepository;
    this.modificationImageRepository = modificationImageRepository;
    this.leadService = leadService;
    this.licenseService = licenseService;
    this.realtimeEventService = realtimeEventService;
    this.dtoMapper = dtoMapper;
    this.objectMapper = objectMapper;
  }

  public record UseCreditProjectRequest(
      @NotBlank String projectName,
      String city,
      String reraNumber,
      String siteDomain
  ) {}

  public record UpdateLeadStatusRequest(@NotNull LeadStatus status) {}

  public record CreateCampaignRequest(
      @NotNull Long projectId,
      @NotBlank String platform,
      @NotBlank String campaignName,
      String baseSiteUrl
  ) {}

  public record UpdatePlotsRequest(@NotBlank String plotsJson) {}

  public record ModificationImageInput(String name, String dataUrl) {}

  public record CreateProjectModificationRequest(
      @NotBlank String instructions,
      List<String> referenceLinks,
      List<ModificationImageInput> images
  ) {}

  @GetMapping("/plans")
  public List<Map<String, Object>> plans() {
    return subscriptionPlanRepository.findByActiveTrueOrderByProjectCountAsc()
        .stream().map(dtoMapper::toPlanDto).toList();
  }

  @PostMapping("/projects/use-credit")
  @Transactional
  public ResponseEntity<Map<String, Object>> createProjectUsingCredit(
      @Valid @RequestBody UseCreditProjectRequest req,
      @AuthenticationPrincipal User authUser) {
    User user = userRepository.findById(authUser.getId())
        .orElseThrow(() -> new IllegalArgumentException("User not found"));
    int credits = user.getProjectCredits() != null ? user.getProjectCredits() : 0;
    if (credits <= 0) {
      throw new IllegalArgumentException("No prepaid project slots remaining. Please select a plan and pay via Razorpay.");
    }
    Instant now = Instant.now();
    if (user.getPlanCreditsExpiresAt() != null && user.getPlanCreditsExpiresAt().isBefore(now)) {
      user.setProjectCredits(0);
      userRepository.save(user);
      throw new IllegalArgumentException("Your bundle credits expired. Please choose a plan below.");
    }

    Instant expiresAt = user.getPlanCreditsExpiresAt() != null
        ? user.getPlanCreditsExpiresAt()
        : now.plus(Duration.ofDays(30));
    Project created = licenseService.provisionProject(
        user,
        req.projectName(),
        req.city(),
        req.reraNumber(),
        req.siteDomain(),
        2999,
        expiresAt);

    user.setProjectCredits(credits - 1);
    userRepository.save(user);

    realtimeEventService.notifyProjectChanged(
        "PROJECT_CREATED",
        created,
        "New Project Created • " + created.getProjectName(),
        user.getFullName() + " created active project " + created.getProjectName() + " (" + created.getLicenseKey() + ")");

    Map<String, Object> body = new LinkedHashMap<>(dtoMapper.toProjectDto(created));
    body.put("remainingProjectCredits", user.getProjectCredits());
    return ResponseEntity.status(HttpStatus.CREATED).body(body);
  }

  @GetMapping("/projects")
  public List<Map<String, Object>> myProjects(@AuthenticationPrincipal User user) {
    List<Project> projects = user.getRole() == Role.ADMIN
        ? projectRepository.findAllByOrderByCreatedAtDesc()
        : projectRepository.findByOwnerIdOrderByCreatedAtDesc(user.getId());
    return projects.stream().map(dtoMapper::toProjectDto).toList();
  }

  @GetMapping("/projects/{id}")
  public ResponseEntity<Map<String, Object>> getProjectById(
      @PathVariable Long id,
      @AuthenticationPrincipal User user) {
    Project project = findAuthorizedProject(id, user);
    return ResponseEntity.ok(dtoMapper.toProjectDto(project));
  }

  @GetMapping("/projects/{id}/modifications")
  public List<Map<String, Object>> listProjectModifications(
      @PathVariable Long id,
      @AuthenticationPrincipal User user) {
    Project project = findAuthorizedProject(id, user);
    return modificationRepository.findByProjectIdOrderByCreatedAtDesc(project.getId())
        .stream()
        .map(dtoMapper::toModificationDto)
        .toList();
  }

  @PostMapping("/projects/{id}/modifications")
  @Transactional
  public ResponseEntity<Map<String, Object>> submitProjectModification(
      @PathVariable Long id,
      @Valid @RequestBody CreateProjectModificationRequest req,
      @AuthenticationPrincipal User authUser) {
    Project project = findAuthorizedProject(id, authUser);
    User actor = userRepository.findById(authUser.getId())
        .orElseThrow(() -> new IllegalArgumentException("User not found"));

    String instructions = req.instructions() != null ? req.instructions().trim() : "";
    if (instructions.isEmpty()) {
      throw new IllegalArgumentException("Please describe how you want to modify this project");
    }

    List<String> sanitizedLinks = new java.util.ArrayList<>();
    if (req.referenceLinks() != null) {
      for (String raw : req.referenceLinks()) {
        if (raw == null || raw.isBlank()) continue;
        String trimmed = raw.trim();
        if (trimmed.toLowerCase().startsWith("javascript:") || trimmed.toLowerCase().startsWith("data:")) {
          throw new IllegalArgumentException("Invalid reference link scheme");
        }
        String normalized = trimmed.matches("(?i)^https?://.*") ? trimmed : "https://" + trimmed;
        sanitizedLinks.add(normalized);
        if (sanitizedLinks.size() >= 10) break;
      }
    }

    List<Map<String, String>> sanitizedImages = new java.util.ArrayList<>();
    if (req.images() != null) {
      if (req.images().size() > 6) {
        throw new IllegalArgumentException("Maximum 6 reference images allowed per update request");
      }
      for (ModificationImageInput img : req.images()) {
        if (img == null || img.dataUrl() == null || img.dataUrl().isBlank()) continue;
        String dataUrl = img.dataUrl().trim();
        if (!dataUrl.startsWith("data:image/")) {
          throw new IllegalArgumentException("Only valid image uploads are allowed");
        }
        if (dataUrl.length() > 3_000_000) {
          throw new IllegalArgumentException("Each uploaded image must be under 2MB after compression");
        }
        String safeName = img.name() != null && !img.name().isBlank() ? img.name().trim() : "reference.jpg";
        if (safeName.length() > 120) safeName = safeName.substring(0, 120);
        sanitizedImages.add(Map.of("name", safeName, "dataUrl", dataUrl));
      }
    }

    List<Map<String, Object>> imageMetadata = new java.util.ArrayList<>();
    for (Map<String, String> im : sanitizedImages) {
      imageMetadata.add(Map.of("name", im.get("name"), "sizeBytes", im.get("dataUrl").length()));
    }

    ProjectModification mod = new ProjectModification();
    mod.setProject(project);
    mod.setSubmittedBy(actor);
    mod.setInstructions(instructions);
    mod.setStatus(ModificationStatus.PENDING);
    try {
      mod.setReferenceLinksJson(sanitizedLinks.isEmpty() ? null : objectMapper.writeValueAsString(sanitizedLinks));
      mod.setImagesJson(imageMetadata.isEmpty() ? null : objectMapper.writeValueAsString(imageMetadata));
    } catch (Exception ex) {
      throw new IllegalArgumentException("Unable to serialize modification attachments");
    }

    ProjectModification saved = modificationRepository.save(mod);
    if (!sanitizedImages.isEmpty()) {
      List<ProjectModificationImage> imgEntities = new java.util.ArrayList<>();
      for (Map<String, String> im : sanitizedImages) {
        String dataUrl = im.get("dataUrl");
        String mimeType = "image/jpeg";
        int semi = dataUrl.indexOf(';');
        if (semi > 5) {
          mimeType = dataUrl.substring(5, semi);
        }
        ProjectModificationImage entity = new ProjectModificationImage();
        entity.setModification(saved);
        entity.setFileName(im.get("name"));
        entity.setMimeType(mimeType);
        entity.setSizeBytes(dataUrl.length());
        entity.setDataUrl(dataUrl);
        imgEntities.add(entity);
      }
      modificationImageRepository.saveAll(imgEntities);
    }

    realtimeEventService.notifyProjectModificationSubmitted(saved, actor, sanitizedImages.size(), sanitizedLinks.size());
    return ResponseEntity.status(HttpStatus.CREATED).body(dtoMapper.toModificationDto(saved));
  }

  private Project findAuthorizedProject(Long projectId, User user) {
    Project project = projectRepository.findById(projectId)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    if (user.getRole() != Role.ADMIN && !project.getOwner().getId().equals(user.getId())) {
      throw new SecurityException("Unauthorized");
    }
    return project;
  }

  @PatchMapping("/projects/{id}/plots")
  public ResponseEntity<Map<String, Object>> updatePlots(
      @PathVariable Long id,
      @Valid @RequestBody UpdatePlotsRequest req,
      @AuthenticationPrincipal User user) {
    Project project = projectRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    if (user.getRole() != Role.ADMIN && !project.getOwner().getId().equals(user.getId())) {
      throw new SecurityException("Unauthorized");
    }
    try {
      JsonNode parsed = objectMapper.readTree(req.plotsJson());
      if (parsed == null || !parsed.isArray()) {
        throw new IllegalArgumentException("plotsJson must be a valid JSON array");
      }
    } catch (IllegalArgumentException ex) {
      throw ex;
    } catch (Exception ex) {
      throw new IllegalArgumentException("Invalid JSON format in plotsJson");
    }
    project.setPlotsJson(req.plotsJson());
    Project saved = projectRepository.save(project);
    realtimeEventService.notifyProjectChanged("PLOTS_UPDATED", saved, null, null);
    return ResponseEntity.ok(dtoMapper.toProjectDto(saved));
  }

  @GetMapping("/leads")
  public List<Map<String, Object>> myLeads(@AuthenticationPrincipal User user) {
    List<Lead> leads = user.getRole() == Role.ADMIN
        ? leadRepository.findAllByOrderByCreatedAtDesc()
        : leadRepository.findByProjectOwnerIdOrderByCreatedAtDesc(user.getId());
    return leads.stream().map(dtoMapper::toLeadDto).toList();
  }

  @PatchMapping("/leads/{id}/status")
  public ResponseEntity<Map<String, Object>> updateLeadStatus(
      @PathVariable Long id,
      @Valid @RequestBody UpdateLeadStatusRequest req,
      @AuthenticationPrincipal User user) {
    Lead lead = leadRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Lead not found"));
    if (user.getRole() != Role.ADMIN && !lead.getProject().getOwner().getId().equals(user.getId())) {
      throw new SecurityException("Unauthorized");
    }
    lead.setStatus(req.status());
    Lead saved = leadRepository.save(lead);
    realtimeEventService.notifyGlobalSync("LEAD_STATUS_UPDATED", saved.getProject().getOwner().getId());
    return ResponseEntity.ok(dtoMapper.toLeadDto(saved));
  }

  @GetMapping("/campaigns")
  public List<Map<String, Object>> myCampaigns(@AuthenticationPrincipal User user) {
    List<AdCampaign> campaigns = user.getRole() == Role.ADMIN
        ? adCampaignRepository.findAllByOrderByCreatedAtDesc()
        : adCampaignRepository.findByProjectOwnerIdOrderByCreatedAtDesc(user.getId());
    return campaigns.stream().map(dtoMapper::toCampaignDto).toList();
  }

  @PostMapping("/campaigns")
  public ResponseEntity<Map<String, Object>> createCampaign(
      @Valid @RequestBody CreateCampaignRequest req,
      @AuthenticationPrincipal User user) {
    Project project = projectRepository.findById(req.projectId())
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    if (user.getRole() != Role.ADMIN && !project.getOwner().getId().equals(user.getId())) {
      throw new SecurityException("Unauthorized");
    }
    AdCampaign saved = leadService.createCampaignLink(
        project, req.platform(), req.campaignName(), req.baseSiteUrl());
    realtimeEventService.notifyGlobalSync("CAMPAIGN_CREATED", project.getOwner().getId());
    return ResponseEntity.ok(dtoMapper.toCampaignDto(saved));
  }

  @GetMapping("/payments")
  public List<Map<String, Object>> myPayments(@AuthenticationPrincipal User user) {
    List<Payment> payments = user.getRole() == Role.ADMIN
        ? paymentRepository.findAllByOrderByCreatedAtDesc()
        : paymentRepository.findByProjectOwnerOrUserOrderByCreatedAtDesc(user.getId());
    return payments.stream().map(dtoMapper::toPaymentDto).toList();
  }

  @GetMapping("/reminders")
  public List<Map<String, Object>> myReminders(@AuthenticationPrincipal User user) {
    List<ReminderLog> logs = user.getRole() == Role.ADMIN
        ? reminderLogRepository.findTop50ByOrderBySentAtDesc()
        : reminderLogRepository.findTop50ByProjectOwnerIdOrderBySentAtDesc(user.getId());
    return logs.stream().map(dtoMapper::toReminderDto).toList();
  }

  @GetMapping("/notifications")
  public Map<String, Object> myNotifications(@AuthenticationPrincipal User user) {
    List<AppNotification> items = user.getRole() == Role.ADMIN
        ? notificationRepository.findTop30ByRecipientRoleOrderByCreatedAtDesc("ADMIN")
        : notificationRepository.findTop30ByRecipientUserIdOrderByCreatedAtDesc(user.getId());
    long unreadCount = user.getRole() == Role.ADMIN
        ? notificationRepository.countByRecipientRoleAndReadFalse("ADMIN")
        : notificationRepository.countByRecipientUserIdAndReadFalse(user.getId());
    return Map.of(
        "items", items.stream().map(dtoMapper::toNotificationDto).toList(),
        "unreadCount", unreadCount
    );
  }

  @PostMapping("/notifications/read-all")
  @Transactional
  public Map<String, Object> markAllNotificationsRead(@AuthenticationPrincipal User user) {
    List<AppNotification> items = user.getRole() == Role.ADMIN
        ? notificationRepository.findTop30ByRecipientRoleOrderByCreatedAtDesc("ADMIN")
        : notificationRepository.findTop30ByRecipientUserIdOrderByCreatedAtDesc(user.getId());
    for (AppNotification n : items) {
      if (!n.isRead()) {
        n.setRead(true);
      }
    }
    notificationRepository.saveAll(items);
    realtimeEventService.notifyGlobalSync("NOTIFICATIONS_READ", user.getId());
    return Map.of("ok", true);
  }

  @PostMapping("/notifications/{id}/read")
  public Map<String, Object> markNotificationRead(
      @PathVariable Long id,
      @AuthenticationPrincipal User user) {
    AppNotification n = notificationRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Notification not found"));
    boolean canRead = user.getRole() == Role.ADMIN
        ? "ADMIN".equals(n.getRecipientRole()) || user.getId().equals(n.getRecipientUserId())
        : user.getId().equals(n.getRecipientUserId());
    if (!canRead) {
      throw new SecurityException("Unauthorized");
    }
    n.setRead(true);
    notificationRepository.save(n);
    return Map.of("ok", true);
  }
}

