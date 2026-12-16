package com.plotguard.controller;

import com.plotguard.entity.User;
import com.plotguard.service.RazorpayService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/billing")
public class BillingController {
  private final RazorpayService razorpayService;

  public BillingController(RazorpayService razorpayService) {
    this.razorpayService = razorpayService;
  }

  public record CreateOrderRequest(@NotNull Long projectId, String couponCode) {}

  public record ProjectDraftRequest(
      @NotBlank String projectName,
      String city,
      String reraNumber,
      String siteDomain
  ) {}

  public record CreatePlanOrderRequest(
      @NotBlank String planCode,
      @Valid List<ProjectDraftRequest> projects,
      String projectName,
      String city,
      String reraNumber,
      String siteDomain,
      String couponCode
  ) {}

  public record VerifyPaymentRequest(
      @NotBlank String razorpayOrderId,
      @NotBlank String razorpayPaymentId,
      @NotBlank String razorpaySignature
  ) {}

  @GetMapping("/validate-coupon")
  public ResponseEntity<Map<String, Object>> validateCoupon(
      @RequestParam String code,
      @RequestParam int amountInr) {
    return ResponseEntity.ok(razorpayService.previewCoupon(code, amountInr));
  }

  @PostMapping("/create-order")
  public ResponseEntity<Map<String, Object>> createOrder(
      @Valid @RequestBody CreateOrderRequest req,
      @AuthenticationPrincipal User user) {
    return ResponseEntity.ok(razorpayService.createRechargeOrder(req.projectId(), req.couponCode(), user));
  }

  @PostMapping("/create-plan-order")
  public ResponseEntity<Map<String, Object>> createPlanOrder(
      @Valid @RequestBody CreatePlanOrderRequest req,
      @AuthenticationPrincipal User user) {
    List<RazorpayService.ProjectDraft> drafts = (req.projects() != null && !req.projects().isEmpty())
        ? req.projects().stream()
            .map(d -> new RazorpayService.ProjectDraft(d.projectName(), d.city(), d.reraNumber(), d.siteDomain()))
            .toList()
        : (req.projectName() != null && !req.projectName().isBlank()
            ? List.of(new RazorpayService.ProjectDraft(req.projectName(), req.city(), req.reraNumber(), req.siteDomain()))
            : List.of());

    return ResponseEntity.ok(
        razorpayService.createPlanOrder(req.planCode(), drafts, req.couponCode(), user)
    );
  }

  @PostMapping("/verify-payment")
  public ResponseEntity<Map<String, Object>> verifyPayment(
      @Valid @RequestBody VerifyPaymentRequest req,
      @AuthenticationPrincipal User user) {
    return ResponseEntity.ok(
        razorpayService.verifyClientPayment(
            req.razorpayOrderId(),
            req.razorpayPaymentId(),
            req.razorpaySignature(),
            user
        )
    );
  }

  @PostMapping("/razorpay-webhook")
  public ResponseEntity<Map<String, Object>> webhook(
      @RequestBody String rawBody,
      @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature) {
    return ResponseEntity.ok(razorpayService.processWebhook(rawBody, signature));
  }
}

