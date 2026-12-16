package com.plotguard.controller;

import com.plotguard.config.PhoneUtils;
import com.plotguard.entity.*;
import com.plotguard.repository.*;
import com.plotguard.service.LicenseService;
import com.plotguard.service.RazorpayService;
import com.plotguard.service.RealtimeEventService;
import com.plotguard.service.ReminderScheduler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final SubscriptionRepository subscriptionRepository;
  private final PaymentRepository paymentRepository;
  private final LeadRepository leadRepository;
  private final AdCampaignRepository adCampaignRepository;
  private final ReminderLogRepository reminderLogRepository;
  private final CouponRepository couponRepository;
  private final ProjectModificationRepository modificationRepository;
  private final ProjectModificationImageRepository modificationImageRepository;
  private final PasswordEncoder passwordEncoder;
  private final LicenseService licenseService;
  private final ReminderScheduler reminderScheduler;
  private final RazorpayService razorpayService;
  private final RealtimeEventService realtimeEventService;
  private final DtoMapper dtoMapper;

  public AdminController(
      UserRepository userRepository,
      ProjectRepository projectRepository,
      SubscriptionRepository subscriptionRepository,
      PaymentRepository paymentRepository,
      LeadRepository leadRepository,
      AdCampaignRepository adCampaignRepository,
      ReminderLogRepository reminderLogRepository,
      CouponRepository couponRepository,
      ProjectModificationRepository modificationRepository,
      ProjectModificationImageRepository modificationImageRepository,
      PasswordEncoder passwordEncoder,
      LicenseService licenseService,
      ReminderScheduler reminderScheduler,
      RazorpayService razorpayService,
      RealtimeEventService realtimeEventService,
      DtoMapper dtoMapper) {
    this.userRepository = userRepository;
    this.projectRepository = projectRepository;
    this.subscriptionRepository = subscriptionRepository;
    this.paymentRepository = paymentRepository;
    this.leadRepository = leadRepository;
    this.adCampaignRepository = adCampaignRepository;
    this.reminderLogRepository = reminderLogRepository;
    this.couponRepository = couponRepository;
    this.modificationRepository = modificationRepository;
    this.modificationImageRepository = modificationImageRepository;
    this.passwordEncoder = passwordEncoder;
    this.licenseService = licenseService;
    this.reminderScheduler = reminderScheduler;
    this.razorpayService = razorpayService;
    this.realtimeEventService = realtimeEventService;
    this.dtoMapper = dtoMapper;
  }

  public record CreateClientRequest(
      @NotBlank String username,
      @NotBlank String password,
      @NotBlank String fullName,
      String companyName,
      @NotBlank @Email String email,
      String phone
  ) {}

  public record UpdateClientRequest(
      @NotBlank String fullName,
      String companyName,
      @NotBlank @Email String email,
      String phone,
      String newPassword
  ) {}

  public record CreateProjectRequest(
      Long ownerId,
      @Valid CreateClientRequest newClient,
      @NotBlank String projectName,
      String city,
      String reraNumber,
      String siteDomain,
      @Min(1) Integer monthlyPriceInr,
      Integer initialValidDays
  ) {}

  public record UpdateProjectRequest(
      @NotNull Long ownerId,
      @NotBlank String projectName,
      String city,
      String reraNumber,
      String siteDomain,
      @NotNull Integer monthlyPriceInr,
      String plotsJson
  ) {}

  public record SubscriptionActionRequest(
      @NotBlank String action,
      Integer days,
      Integer graceDays
  ) {}

  public record CreateCouponRequest(
      @NotBlank String code,
      @NotNull Integer discountPercent,
      String title,
      String description
  ) {}

  public record UpdateModificationStatusRequest(
      @NotNull ModificationStatus status,
      String adminNote
  ) {}

  @GetMapping("/overview")
  public Map<String, Object> overview() {
    List<Project> allProjects = projectRepository.findAll();
    long activeCount = 0;
    long expiringCount = 0;
    long expiredCount = 0;

    for (Project p : allProjects) {
      Subscription sub = subscriptionRepository.findByProjectId(p.getId()).orElse(null);
      if (sub == null) {
        expiredCount++;
        continue;
      }
      SubscriptionStatus st = licenseService.evaluateStatus(sub);
      if (st == SubscriptionStatus.ACTIVE) activeCount++;
      else if (st == SubscriptionStatus.EXPIRING_SOON) expiringCount++;
      else expiredCount++;
    }

    long totalCollectedInr = paymentRepository.findAll().stream()
        .filter(p -> p.getStatus() == PaymentStatus.CAPTURED)
        .mapToLong(p -> p.getAmountPaise() / 100)
        .sum();

    Map<String, Object> m = new LinkedHashMap<>();
    m.put("totalClients", userRepository.findByRoleOrderByCreatedAtDesc(Role.CLIENT).size());
    m.put("totalProjects", allProjects.size());
    m.put("activeProjects", activeCount);
    m.put("expiringSoonProjects", expiringCount);
    m.put("blockedProjects", expiredCount);
    m.put("totalLeads", leadRepository.count());
    m.put("totalCampaigns", adCampaignRepository.count());
    m.put("totalReminders", reminderLogRepository.count());
    m.put("totalCoupons", couponRepository.count());
    m.put("totalRevenueInr", totalCollectedInr);
    m.put("razorpayLiveConfigured", razorpayService.isLiveGatewayConfigured());
    return m;
  }

  @GetMapping("/clients")
  public List<Map<String, Object>> listClients() {
    return userRepository.findByRoleOrderByCreatedAtDesc(Role.CLIENT)
        .stream()
        .map(u -> {
          Map<String, Object> dto = dtoMapper.toUserDto(u);
          dto.put("projectCount", projectRepository.findByOwnerIdOrderByCreatedAtDesc(u.getId()).size());
          return dto;
        })
        .toList();
  }

  @PostMapping("/clients")
  public ResponseEntity<Map<String, Object>> createClient(@Valid @RequestBody CreateClientRequest req) {
    if (userRepository.existsByUsername(req.username().trim())) {
      throw new IllegalArgumentException("Username already exists");
    }
    User u = new User();
    u.setUsername(req.username().trim());
    u.setPasswordHash(passwordEncoder.encode(req.password()));
    u.setFullName(req.fullName().trim());
    u.setCompanyName(req.companyName());
    u.setEmail(req.email().trim());
    u.setPhone(PhoneUtils.normalize(req.phone()));
    u.setRole(Role.CLIENT);
    User saved = userRepository.save(u);
    realtimeEventService.notifyGlobalSync("CLIENTS_UPDATED", saved.getId());
    return ResponseEntity.status(HttpStatus.CREATED).body(dtoMapper.toUserDto(saved));
  }

  @PutMapping("/clients/{id}")
  public ResponseEntity<Map<String, Object>> updateClient(
      @PathVariable Long id,
      @Valid @RequestBody UpdateClientRequest req) {
    User u = userRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Client not found"));
    if (u.getRole() == Role.ADMIN) {
      throw new SecurityException("Cannot modify admin account from client manager");
    }
    u.setFullName(req.fullName().trim());
    u.setCompanyName(req.companyName());
    u.setEmail(req.email().trim());
    u.setPhone(PhoneUtils.normalize(req.phone()));
    if (req.newPassword() != null && !req.newPassword().isBlank()) {
      u.setPasswordHash(passwordEncoder.encode(req.newPassword().trim()));
    }
    User saved = userRepository.save(u);
    realtimeEventService.notifyGlobalSync("CLIENTS_UPDATED", saved.getId());
    return ResponseEntity.ok(dtoMapper.toUserDto(saved));
  }

  @DeleteMapping("/clients/{id}")
  @Transactional
  public ResponseEntity<Map<String, Object>> deleteClient(@PathVariable Long id) {
    User u = userRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Client not found"));
    if (u.getRole() == Role.ADMIN) {
      throw new SecurityException("Cannot delete admin account");
    }
    List<Project> ownedProjects = projectRepository.findByOwnerIdOrderByCreatedAtDesc(id);
    for (Project project : ownedProjects) {
      deleteProjectAndChildren(project);
    }
    modificationImageRepository.deleteByModificationSubmittedById(id);
    modificationRepository.deleteBySubmittedById(id);
    paymentRepository.deleteByUserId(id);
    userRepository.delete(u);
    realtimeEventService.notifyGlobalSync("CLIENTS_UPDATED", null);
    return ResponseEntity.ok(Map.of("deleted", true, "id", id));
  }

  @PostMapping("/projects")
  @Transactional
  public ResponseEntity<Map<String, Object>> createProject(@Valid @RequestBody CreateProjectRequest req) {
    User owner;
    if (req.newClient() != null) {
      CreateClientRequest nc = req.newClient();
      if (userRepository.existsByUsername(nc.username().trim())) {
        throw new IllegalArgumentException("Username already exists: " + nc.username());
      }
      User u = new User();
      u.setUsername(nc.username().trim());
      u.setPasswordHash(passwordEncoder.encode(nc.password()));
      u.setFullName(nc.fullName().trim());
      u.setCompanyName(nc.companyName());
      u.setEmail(nc.email().trim());
      u.setPhone(PhoneUtils.normalize(nc.phone()));
      u.setRole(Role.CLIENT);
      owner = userRepository.save(u);
    } else if (req.ownerId() != null) {
      owner = userRepository.findById(req.ownerId())
          .orElseThrow(() -> new IllegalArgumentException("Owner user not found"));
    } else {
      throw new IllegalArgumentException("Provide either an existing ownerId or newClient credentials");
    }

    int validDays = req.initialValidDays() != null ? req.initialValidDays() : 30;
    Project saved = licenseService.provisionProject(
        owner,
        req.projectName(),
        req.city(),
        req.reraNumber(),
        req.siteDomain(),
        req.monthlyPriceInr() != null ? req.monthlyPriceInr() : 2999,
        Instant.now().plus(Duration.ofDays(validDays)));

    realtimeEventService.notifyProjectChanged(
        "PROJECT_CREATED",
        saved,
        "Project Assigned • " + saved.getProjectName(),
        "Created " + saved.getProjectName() + " (" + saved.getLicenseKey() + ") for " + owner.getFullName());
    return ResponseEntity.status(HttpStatus.CREATED).body(dtoMapper.toProjectDto(saved));
  }

  @PutMapping("/projects/{id}")
  public ResponseEntity<Map<String, Object>> updateProject(
      @PathVariable Long id,
      @Valid @RequestBody UpdateProjectRequest req) {
    Project p = projectRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    User owner = userRepository.findById(req.ownerId())
        .orElseThrow(() -> new IllegalArgumentException("Owner not found"));
    p.setOwner(owner);
    p.setProjectName(req.projectName().trim());
    p.setCity(req.city());
    p.setReraNumber(req.reraNumber());
    p.setSiteDomain(req.siteDomain());
    p.setMonthlyPriceInr(req.monthlyPriceInr());
    if (req.plotsJson() != null && !req.plotsJson().isBlank()) {
      p.setPlotsJson(req.plotsJson());
    }
    Project saved = projectRepository.save(p);
    realtimeEventService.notifyProjectChanged("PROJECT_UPDATED", saved, null, null);
    return ResponseEntity.ok(dtoMapper.toProjectDto(saved));
  }

  @DeleteMapping("/projects/{id}")
  @Transactional
  public ResponseEntity<Map<String, Object>> deleteProject(@PathVariable Long id) {
    Project p = projectRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    Long ownerId = p.getOwner().getId();
    deleteProjectAndChildren(p);
    realtimeEventService.notifyGlobalSync("PROJECT_DELETED", ownerId);
    return ResponseEntity.ok(Map.of("deleted", true, "id", id));
  }

  private void deleteProjectAndChildren(Project project) {
    Long pid = project.getId();
    modificationImageRepository.deleteByModificationProjectId(pid);
    modificationRepository.deleteByProjectId(pid);
    reminderLogRepository.deleteByProjectId(pid);
    leadRepository.deleteByProjectId(pid);
    adCampaignRepository.deleteByProjectId(pid);
    paymentRepository.deleteByProjectId(pid);
    subscriptionRepository.deleteByProjectId(pid);
    projectRepository.delete(project);
  }

  @PatchMapping("/projects/{id}/subscription")
  @Transactional
  public ResponseEntity<Map<String, Object>> updateSubscription(
      @PathVariable Long id,
      @Valid @RequestBody SubscriptionActionRequest req) {
    Project project = projectRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));
    Subscription sub = subscriptionRepository.findByProjectId(project.getId())
        .orElseThrow(() -> new IllegalStateException("Subscription not found"));

    Instant now = Instant.now();
    String action = req.action().trim().toUpperCase();
    switch (action) {
      case "EXTEND" -> {
        int daysToAdd = req.days() != null && req.days() > 0 ? req.days() : 30;
        Instant base = sub.getExpiresAt().isAfter(now) ? sub.getExpiresAt() : now;
        if (sub.getExpiresAt().isBefore(now)) {
          sub.setStartsAt(now);
        }
        sub.setExpiresAt(base.plus(Duration.ofDays(daysToAdd)));
        sub.setStatus(SubscriptionStatus.ACTIVE);
      }
      case "WARN_SOON" -> {
        sub.setExpiresAt(now.plus(Duration.ofDays(2)));
        sub.setStatus(SubscriptionStatus.EXPIRING_SOON);
      }
      case "EXPIRE" -> {
        sub.setExpiresAt(now.minus(Duration.ofDays(5)));
        sub.setStatus(SubscriptionStatus.EXPIRED);
      }
      default -> throw new IllegalArgumentException("Unsupported subscription action: " + req.action());
    }

    if (req.graceDays() != null && req.graceDays() >= 0) {
      sub.setGraceDays(req.graceDays());
    }
    sub.setUpdatedAt(now);
    subscriptionRepository.save(sub);

    Map<String, Object> response = new LinkedHashMap<>(dtoMapper.toProjectDto(project));
    if ("WARN_SOON".equals(action)) {
      response.put("whatsappWarning", reminderScheduler.dispatchManualWhatsAppWarning(project, sub));
      realtimeEventService.notifyProjectChanged(
          "SUBSCRIPTION_WARN",
          project,
          "WhatsApp Warning • " + project.getProjectName(),
          "License " + project.getLicenseKey() + " marked EXPIRING_SOON & WhatsApp warning logged.");
    } else if ("EXTEND".equals(action)) {
      realtimeEventService.notifyProjectChanged(
          "SUBSCRIPTION_EXTENDED",
          project,
          "Plan Unlocked (+30d) • " + project.getProjectName(),
          "License " + project.getLicenseKey() + " extended by admin.");
    } else if ("EXPIRE".equals(action)) {
      realtimeEventService.notifyProjectChanged(
          "SUBSCRIPTION_BLOCKED",
          project,
          "Site Locked (402) • " + project.getProjectName(),
          "License " + project.getLicenseKey() + " expired & locked.");
    }
    return ResponseEntity.ok(response);
  }

  @PostMapping("/projects/{id}/warn-whatsapp")
  @Transactional
  public ResponseEntity<Map<String, Object>> warnViaWhatsApp(@PathVariable Long id) {
    return updateSubscription(id, new SubscriptionActionRequest("WARN_SOON", null, null));
  }

  @PostMapping("/projects/{id}/expire-now")
  public ResponseEntity<Map<String, Object>> forceExpireForTesting(@PathVariable Long id) {
    return updateSubscription(id, new SubscriptionActionRequest("EXPIRE", null, null));
  }

  @PostMapping("/reminders/run-now")
  public Map<String, Object> triggerRemindersNow() {
    Map<String, Object> out = reminderScheduler.runReminderSweep(true);
    realtimeEventService.notifyGlobalSync("REMINDERS_DISPATCHED", null);
    return out;
  }

  @GetMapping("/coupons")
  public List<Map<String, Object>> listCoupons() {
    return couponRepository.findAllByOrderByDiscountPercentAscCreatedAtDesc()
        .stream().map(dtoMapper::toCouponDto).toList();
  }

  @PostMapping("/coupons")
  public ResponseEntity<Map<String, Object>> createCoupon(@Valid @RequestBody CreateCouponRequest req) {
    String cleanCode = req.code().trim().toUpperCase().replaceAll("[^A-Z0-9_-]", "");
    if (cleanCode.length() < 3) {
      throw new IllegalArgumentException("Coupon code must be at least 3 characters");
    }
    if (req.discountPercent() < 1 || req.discountPercent() > 90) {
      throw new IllegalArgumentException("Discount percent must be between 1 and 90");
    }
    if (couponRepository.existsByCodeIgnoreCase(cleanCode)) {
      throw new IllegalArgumentException("Coupon code already exists: " + cleanCode);
    }

    Coupon c = new Coupon();
    c.setCode(cleanCode);
    c.setDiscountPercent(req.discountPercent());
    c.setTitle(req.title() != null && !req.title().isBlank()
        ? req.title().trim()
        : req.discountPercent() + "% Off Promo");
    c.setDescription(req.description() != null ? req.description().trim() : null);
    c.setActive(true);
    c.setUsageCount(0);
    Coupon saved = couponRepository.save(c);
    realtimeEventService.notifyGlobalSync("COUPONS_UPDATED", null);
    return ResponseEntity.status(HttpStatus.CREATED).body(dtoMapper.toCouponDto(saved));
  }

  @PatchMapping("/coupons/{id}/toggle")
  public ResponseEntity<Map<String, Object>> toggleCoupon(@PathVariable Long id) {
    Coupon c = couponRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Coupon not found"));
    c.setActive(!c.isActive());
    Coupon saved = couponRepository.save(c);
    realtimeEventService.notifyGlobalSync("COUPONS_UPDATED", null);
    return ResponseEntity.ok(dtoMapper.toCouponDto(saved));
  }

  @DeleteMapping("/coupons/{id}")
  public ResponseEntity<Map<String, Object>> deleteCoupon(@PathVariable Long id) {
    Coupon c = couponRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Coupon not found"));
    couponRepository.delete(c);
    realtimeEventService.notifyGlobalSync("COUPONS_UPDATED", null);
    return ResponseEntity.ok(Map.of("deleted", true, "id", id));
  }

  @GetMapping("/modifications")
  public List<Map<String, Object>> listAllModifications() {
    return modificationRepository.findAllByOrderByCreatedAtDesc()
        .stream()
        .map(dtoMapper::toModificationDto)
        .toList();
  }

  @PatchMapping("/modifications/{id}/status")
  @Transactional
  public ResponseEntity<Map<String, Object>> updateModificationStatus(
      @PathVariable Long id,
      @Valid @RequestBody UpdateModificationStatusRequest req) {
    ProjectModification mod = modificationRepository.findById(id)
        .orElseThrow(() -> new IllegalArgumentException("Modification request not found"));
    mod.setStatus(req.status());
    mod.setAdminNote(req.adminNote() != null && !req.adminNote().isBlank() ? req.adminNote().trim() : null);
    mod.setUpdatedAt(Instant.now());
    ProjectModification saved = modificationRepository.save(mod);
    realtimeEventService.notifyProjectModificationUpdated(saved);
    return ResponseEntity.ok(dtoMapper.toModificationDto(saved));
  }
}
