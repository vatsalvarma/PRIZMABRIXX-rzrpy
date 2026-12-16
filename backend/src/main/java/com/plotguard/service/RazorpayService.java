package com.plotguard.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plotguard.controller.DtoMapper;
import com.plotguard.entity.*;
import com.plotguard.repository.*;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RazorpayService {
  private final PaymentRepository paymentRepository;
  private final ProjectRepository projectRepository;
  private final SubscriptionRepository subscriptionRepository;
  private final CouponRepository couponRepository;
  private final SubscriptionPlanRepository subscriptionPlanRepository;
  private final UserRepository userRepository;
  private final LicenseService licenseService;
  private final RealtimeEventService realtimeEventService;
  private final DtoMapper dtoMapper;
  private final ObjectMapper objectMapper;
  private final HttpClient httpClient = HttpClient.newHttpClient();

  private final String keyId;
  private final String keySecret;
  private final String webhookSecret;
  private final int cycleDays;

  public record ProjectDraft(
      String projectName,
      String city,
      String reraNumber,
      String siteDomain
  ) {}

  public RazorpayService(
      PaymentRepository paymentRepository,
      ProjectRepository projectRepository,
      SubscriptionRepository subscriptionRepository,
      CouponRepository couponRepository,
      SubscriptionPlanRepository subscriptionPlanRepository,
      UserRepository userRepository,
      LicenseService licenseService,
      RealtimeEventService realtimeEventService,
      DtoMapper dtoMapper,
      ObjectMapper objectMapper,
      @Value("${app.razorpay.key-id:}") String keyId,
      @Value("${app.razorpay.key-secret:}") String keySecret,
      @Value("${app.razorpay.webhook-secret:}") String webhookSecret,
      @Value("${app.billing.cycle-days:30}") int cycleDays) {
    this.paymentRepository = paymentRepository;
    this.projectRepository = projectRepository;
    this.subscriptionRepository = subscriptionRepository;
    this.couponRepository = couponRepository;
    this.subscriptionPlanRepository = subscriptionPlanRepository;
    this.userRepository = userRepository;
    this.licenseService = licenseService;
    this.realtimeEventService = realtimeEventService;
    this.dtoMapper = dtoMapper;
    this.objectMapper = objectMapper;
    this.keyId = keyId != null ? keyId.trim() : "";
    this.keySecret = keySecret != null ? keySecret.trim() : "";
    this.webhookSecret = webhookSecret != null ? webhookSecret.trim() : "";
    this.cycleDays = cycleDays;
  }

  public boolean isLiveGatewayConfigured() {
    return !keyId.isBlank() && !keySecret.isBlank();
  }

  private record DiscountCalc(
      Coupon coupon,
      String couponCode,
      int originalAmountPaise,
      int discountPercent,
      int discountPaise,
      int finalAmountPaise
  ) {}

  private DiscountCalc applyCoupon(int originalAmountPaise, String rawCode) {
    if (rawCode == null || rawCode.isBlank()) {
      return new DiscountCalc(null, null, originalAmountPaise, 0, 0, originalAmountPaise);
    }
    String clean = rawCode.trim().toUpperCase();
    Coupon coupon = couponRepository.findByCodeIgnoreCase(clean)
        .orElseThrow(() -> new IllegalArgumentException("Invalid coupon code: " + clean));
    if (!coupon.isActive()) {
      throw new IllegalArgumentException("Coupon " + coupon.getCode() + " is currently paused");
    }
    int pct = coupon.getDiscountPercent();
    int originalInr = originalAmountPaise / 100;
    int discountInr = (int) Math.round(originalInr * (pct / 100.0));
    int finalInr = Math.max(1, originalInr - discountInr);
    int discountPaise = discountInr * 100;
    int finalPaise = finalInr * 100;
    return new DiscountCalc(coupon, coupon.getCode(), originalAmountPaise, pct, discountPaise, finalPaise);
  }

  public Map<String, Object> previewCoupon(String code, int originalAmountInr) {
    if (originalAmountInr <= 0) {
      throw new IllegalArgumentException("Amount must be positive");
    }
    DiscountCalc calc = applyCoupon(originalAmountInr * 100, code);
    if (calc.coupon() == null) {
      throw new IllegalArgumentException("Please enter a coupon code");
    }
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("valid", true);
    out.put("code", calc.couponCode());
    out.put("title", calc.coupon().getTitle());
    out.put("discountPercent", calc.discountPercent());
    out.put("originalAmountInr", originalAmountInr);
    out.put("discountInr", calc.discountPaise() / 100);
    out.put("finalAmountInr", calc.finalAmountPaise() / 100);
    return out;
  }

  @Transactional
  public Map<String, Object> createRechargeOrder(Long projectId, String couponCode, User currentUser) {
    Project project = projectRepository.findById(projectId)
        .orElseThrow(() -> new IllegalArgumentException("Project not found"));

    if (!currentUser.getRole().name().equals("ADMIN")
        && !project.getOwner().getId().equals(currentUser.getId())) {
      throw new SecurityException("You do not own this project");
    }

    int originalPaise = project.getMonthlyPriceInr() * 100;
    DiscountCalc calc = applyCoupon(originalPaise, couponCode);
    boolean demoMode = !isLiveGatewayConfigured();

    String orderId = demoMode
        ? "order_demo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14)
        : callRazorpayCreateOrderApi(
            "rcpt_proj_" + project.getId(),
            Map.of("projectId", project.getId(), "licenseKey", project.getLicenseKey()),
            calc.finalAmountPaise());

    Payment payment = new Payment();
    payment.setProject(project);
    payment.setUser(currentUser);
    payment.setRazorpayOrderId(orderId);
    payment.setOriginalAmountPaise(calc.originalAmountPaise());
    payment.setDiscountPercent(calc.discountPercent());
    payment.setDiscountPaise(calc.discountPaise());
    payment.setCouponCode(calc.couponCode());
    payment.setAmountPaise(calc.finalAmountPaise());
    payment.setCurrency("INR");
    payment.setStatus(PaymentStatus.CREATED);
    payment.setDemoMode(demoMode);
    paymentRepository.save(payment);

    return buildCreateOrderResponse(
        payment, project.getId(), project.getProjectName(), currentUser);
  }

  @Transactional
  public Map<String, Object> createPlanOrder(
      String planCode,
      List<ProjectDraft> drafts,
      String couponCode,
      User currentUser) {
    SubscriptionPlan plan = subscriptionPlanRepository.findByCodeIgnoreCase(planCode.trim())
        .orElseThrow(() -> new IllegalArgumentException("Unknown plan code: " + planCode));
    if (!plan.isActive()) {
      throw new IllegalArgumentException("Selected plan is not active");
    }
    if (drafts == null || drafts.isEmpty()) {
      throw new IllegalArgumentException("Please enter at least 1 project");
    }
    for (int i = 0; i < drafts.size(); i++) {
      if (drafts.get(i).projectName() == null || drafts.get(i).projectName().isBlank()) {
        throw new IllegalArgumentException("Project #" + (i + 1) + " name is required");
      }
    }
    if (drafts.size() > 1 && drafts.size() != plan.getProjectCount()) {
      throw new IllegalArgumentException(
          "Selected plan requires exactly " + plan.getProjectCount() + " project(s)");
    }

    int originalPaise = plan.getPriceInr() * 100;
    DiscountCalc calc = applyCoupon(originalPaise, couponCode);
    boolean demoMode = !isLiveGatewayConfigured();

    List<Map<String, Object>> pendingList = new ArrayList<>();
    for (ProjectDraft d : drafts) {
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("projectName", d.projectName().trim());
      item.put("city", d.city() != null ? d.city().trim() : "");
      item.put("reraNumber", d.reraNumber() != null ? d.reraNumber().trim() : "");
      item.put("siteDomain", d.siteDomain() != null ? d.siteDomain().trim() : "");
      pendingList.add(item);
    }

    String pendingJson;
    try {
      pendingJson = objectMapper.writeValueAsString(pendingList);
    } catch (Exception e) {
      throw new IllegalStateException("Unable to serialize pending project data", e);
    }

    String firstProjName = drafts.get(0).projectName().trim();
    String summaryLabel = drafts.size() > 1
        ? plan.getName() + " (" + drafts.size() + " Projects)"
        : plan.getName() + " — " + firstProjName;

    String orderId = demoMode
        ? "order_demo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14)
        : callRazorpayCreateOrderApi(
            "rcpt_plan_" + currentUser.getId(),
            Map.of(
                "planCode", plan.getCode(),
                "userId", currentUser.getId(),
                "projectCount", drafts.size(),
                "primaryProject", firstProjName),
            calc.finalAmountPaise());

    Payment payment = new Payment();
    payment.setProject(null);
    payment.setUser(currentUser);
    payment.setRazorpayOrderId(orderId);
    payment.setOriginalAmountPaise(calc.originalAmountPaise());
    payment.setDiscountPercent(calc.discountPercent());
    payment.setDiscountPaise(calc.discountPaise());
    payment.setCouponCode(calc.couponCode());
    payment.setPlanCode(plan.getCode());
    payment.setPendingProjectJson(pendingJson);
    payment.setAmountPaise(calc.finalAmountPaise());
    payment.setCurrency("INR");
    payment.setStatus(PaymentStatus.CREATED);
    payment.setDemoMode(demoMode);
    paymentRepository.save(payment);

    return buildCreateOrderResponse(payment, null, summaryLabel, currentUser);
  }

  private Map<String, Object> buildCreateOrderResponse(
      Payment payment, Long projectId, String displayName, User currentUser) {
    Map<String, Object> resp = new LinkedHashMap<>();
    resp.put("orderId", payment.getRazorpayOrderId());
    resp.put("amountPaise", payment.getAmountPaise());
    resp.put("amountInr", payment.getAmountPaise() / 100);
    resp.put("originalAmountInr", (payment.getOriginalAmountPaise() != null
        ? payment.getOriginalAmountPaise() : payment.getAmountPaise()) / 100);
    resp.put("discountPercent", payment.getDiscountPercent() != null ? payment.getDiscountPercent() : 0);
    resp.put("discountInr", payment.getDiscountPaise() != null ? payment.getDiscountPaise() / 100 : 0);
    resp.put("couponCode", payment.getCouponCode());
    resp.put("planCode", payment.getPlanCode());
    resp.put("currency", "INR");
    resp.put("keyId", payment.isDemoMode() ? "rzp_test_demo_mode" : keyId);
    resp.put("demoMode", payment.isDemoMode());
    resp.put("projectId", projectId);
    resp.put("projectName", displayName);
    resp.put("customerName", currentUser.getFullName());
    resp.put("customerEmail", currentUser.getEmail());
    resp.put("customerPhone", currentUser.getPhone());
    return resp;
  }

  @Transactional
  public Map<String, Object> verifyClientPayment(
      String orderId, String paymentId, String signature, User currentUser) {
    Payment payment = paymentRepository.findByRazorpayOrderId(orderId)
        .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderId));

    if (!currentUser.getRole().name().equals("ADMIN")
        && !payment.getUser().getId().equals(currentUser.getId())) {
      throw new SecurityException("Unauthorized payment verification");
    }

    if (payment.getStatus() == PaymentStatus.CAPTURED) {
      return buildPaymentResult(payment, "Already verified");
    }

    boolean verified;
    if (payment.isDemoMode() && !isLiveGatewayConfigured()) {
      verified = signature != null && signature.startsWith("demo_sig_");
    } else {
      String expected = hmacSha256Hex(orderId + "|" + paymentId, keySecret);
      verified = constantTimeEquals(expected, signature);
    }

    if (!verified) {
      payment.setStatus(PaymentStatus.FAILED);
      paymentRepository.save(payment);
      throw new SecurityException("Invalid Razorpay payment signature");
    }

    return finalizeCapturedPayment(payment, paymentId, signature);
  }

  @Transactional
  public Map<String, Object> processWebhook(String rawBody, String signatureHeader) {
    if (!webhookSecret.isBlank()) {
      String expected = hmacSha256Hex(rawBody, webhookSecret);
      if (!constantTimeEquals(expected, signatureHeader)) {
        throw new SecurityException("Invalid X-Razorpay-Signature webhook header");
      }
    } else if (isLiveGatewayConfigured()) {
      throw new SecurityException("Webhook secret must be configured in live/test Razorpay mode");
    }

    try {
      JsonNode root = objectMapper.readTree(rawBody);
      String event = root.path("event").asText("");
      if (!"order.paid".equals(event) && !"payment.captured".equals(event)) {
        return Map.of("status", "ignored", "event", event);
      }

      JsonNode paymentEntity = root.path("payload").path("payment").path("entity");
      String orderId = paymentEntity.path("order_id").asText("");
      String paymentId = paymentEntity.path("id").asText("");

      Payment payment = paymentRepository.findByRazorpayOrderId(orderId)
          .orElseThrow(() -> new IllegalArgumentException("Unknown order_id in webhook: " + orderId));

      if (payment.getStatus() == PaymentStatus.CAPTURED) {
        return Map.of("status", "already_processed", "orderId", orderId);
      }

      Map<String, Object> res = finalizeCapturedPayment(payment, paymentId, signatureHeader);
      res.put("status", "processed");
      return res;
    } catch (SecurityException | IllegalArgumentException ex) {
      throw ex;
    } catch (Exception ex) {
      throw new IllegalArgumentException("Malformed Razorpay webhook payload", ex);
    }
  }

  private Map<String, Object> finalizeCapturedPayment(
      Payment payment, String paymentId, String signature) {
    payment.setRazorpayPaymentId(paymentId);
    payment.setRazorpaySignature(signature);
    payment.setStatus(PaymentStatus.CAPTURED);
    payment.setPaidAt(Instant.now());

    if (payment.getCouponCode() != null && !payment.getCouponCode().isBlank()) {
      couponRepository.findByCodeIgnoreCase(payment.getCouponCode()).ifPresent(c -> {
        c.setUsageCount((c.getUsageCount() != null ? c.getUsageCount() : 0) + 1);
        couponRepository.save(c);
      });
    }

    if (payment.getPendingProjectJson() != null && !payment.getPendingProjectJson().isBlank()) {
      try {
        JsonNode pj = objectMapper.readTree(payment.getPendingProjectJson());
        SubscriptionPlan plan = subscriptionPlanRepository.findByCodeIgnoreCase(payment.getPlanCode())
            .orElseThrow(() -> new IllegalStateException("Plan not found: " + payment.getPlanCode()));
        User owner = userRepository.findById(payment.getUser().getId())
            .orElseThrow(() -> new IllegalStateException("User not found"));

        Instant expiresAt = Instant.now().plus(Duration.ofDays(plan.getValidityDays()));
        List<Project> createdProjects = new ArrayList<>();
        if (pj.isArray()) {
          for (JsonNode item : pj) {
            createdProjects.add(licenseService.provisionProject(
                owner,
                item.path("projectName").asText("New Plot Project"),
                item.path("city").asText(""),
                item.path("reraNumber").asText(""),
                item.path("siteDomain").asText(""),
                2999,
                expiresAt));
          }
        } else {
          createdProjects.add(licenseService.provisionProject(
              owner,
              pj.path("projectName").asText("New Plot Project"),
              pj.path("city").asText(""),
              pj.path("reraNumber").asText(""),
              pj.path("siteDomain").asText(""),
              2999,
              expiresAt));
        }

        Project primary = createdProjects.get(0);
        payment.setProject(primary);
        paymentRepository.save(payment);

        int extraCredits = Math.max(0, plan.getProjectCount() - createdProjects.size());
        if (extraCredits > 0) {
          int existingCredits = owner.getProjectCredits() != null ? owner.getProjectCredits() : 0;
          owner.setProjectCredits(existingCredits + extraCredits);
          owner.setPlanCreditsExpiresAt(expiresAt);
          userRepository.save(owner);
        }

        String msg = extraCredits > 0
            ? String.format("Payment verified! Created %d project(s) + %d extra slot(s) added.",
                createdProjects.size(), extraCredits)
            : String.format("Payment verified! All %d project(s) are now ACTIVE with license keys.",
                createdProjects.size());

        realtimeEventService.notifyPaymentAndProjects(payment, owner, createdProjects, null);

        Map<String, Object> out = buildPaymentResult(payment, msg);
        out.put("newExpiresAt", expiresAt.toString());
        out.put("subscriptionStatus", SubscriptionStatus.ACTIVE.name());
        out.put("createdProject", dtoMapper.toProjectDto(primary));
        out.put("createdProjects", createdProjects.stream().map(dtoMapper::toProjectDto).toList());
        out.put("remainingProjectCredits", owner.getProjectCredits() != null ? owner.getProjectCredits() : 0);
        return out;
      } catch (Exception e) {
        throw new IllegalStateException("Failed to provision purchased project: " + e.getMessage(), e);
      }
    }

    paymentRepository.save(payment);
    Subscription updatedSub = extendSubscription(payment.getProject());
    User payer = userRepository.findById(payment.getUser().getId()).orElse(payment.getUser());
    realtimeEventService.notifyPaymentAndProjects(payment, payer, null, payment.getProject());

    Map<String, Object> out = buildPaymentResult(payment, "Payment verified and plan unlocked for 30 days");
    out.put("newExpiresAt", updatedSub.getExpiresAt().toString());
    out.put("subscriptionStatus", updatedSub.getStatus().name());
    return out;
  }

  private Subscription extendSubscription(Project project) {
    Subscription sub = subscriptionRepository.findByProjectId(project.getId())
        .orElseThrow(() -> new IllegalStateException("Subscription missing for project"));
    Instant now = Instant.now();
    Instant base = sub.getExpiresAt().isAfter(now) ? sub.getExpiresAt() : now;
    if (sub.getExpiresAt().isBefore(now)) {
      sub.setStartsAt(now);
    }
    sub.setExpiresAt(base.plus(Duration.ofDays(cycleDays)));
    sub.setStatus(SubscriptionStatus.ACTIVE);
    sub.setUpdatedAt(now);
    return subscriptionRepository.save(sub);
  }

  private String callRazorpayCreateOrderApi(
      String receiptPrefix, Map<String, Object> notes, int amountPaise) {
    try {
      Map<String, Object> bodyMap = new LinkedHashMap<>();
      bodyMap.put("amount", amountPaise);
      bodyMap.put("currency", "INR");
      bodyMap.put("receipt", receiptPrefix + "_" + System.currentTimeMillis());
      bodyMap.put("notes", notes);

      String jsonBody = objectMapper.writeValueAsString(bodyMap);
      String basicAuth = Base64.getEncoder()
          .encodeToString((keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));

      HttpRequest req = HttpRequest.newBuilder()
          .uri(URI.create("https://api.razorpay.com/v1/orders"))
          .header("Authorization", "Basic " + basicAuth)
          .header("Content-Type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
          .build();

      HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
      if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
        throw new IllegalStateException("Razorpay order creation failed: HTTP " + resp.statusCode());
      }
      JsonNode node = objectMapper.readTree(resp.body());
      return node.path("id").asText();
    } catch (Exception e) {
      throw new IllegalStateException("Unable to create Razorpay order: " + e.getMessage(), e);
    }
  }

  public static String hmacSha256Hex(String data, String secret) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder(hash.length * 2);
      for (byte b : hash) {
        sb.append(String.format("%02x", b));
      }
      return sb.toString();
    } catch (Exception e) {
      throw new IllegalStateException("HMAC calculation failed", e);
    }
  }

  private static boolean constantTimeEquals(String a, String b) {
    if (a == null || b == null) return false;
    return MessageDigest.isEqual(
        a.getBytes(StandardCharsets.UTF_8),
        b.getBytes(StandardCharsets.UTF_8)
    );
  }

  private Map<String, Object> buildPaymentResult(Payment p, String message) {
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("status", p.getStatus().name());
    out.put("orderId", p.getRazorpayOrderId());
    out.put("paymentId", p.getRazorpayPaymentId());
    out.put("amountInr", p.getAmountPaise() / 100);
    out.put("demoMode", p.isDemoMode());
    out.put("message", message);
    return out;
  }
}

