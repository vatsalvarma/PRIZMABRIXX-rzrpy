package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "payments")
public class Payment {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "project_id")
  private Project project;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false)
  private User user;

  @Column(name = "razorpay_order_id", nullable = false, unique = true, length = 100)
  private String razorpayOrderId;

  @Column(name = "razorpay_payment_id", unique = true, length = 100)
  private String razorpayPaymentId;

  @Column(name = "razorpay_signature", length = 255)
  private String razorpaySignature;

  @Column(name = "original_amount_paise")
  private Integer originalAmountPaise;

  @Column(name = "discount_percent")
  private Integer discountPercent = 0;

  @Column(name = "discount_paise")
  private Integer discountPaise = 0;

  @Column(name = "coupon_code", length = 40)
  private String couponCode;

  @Column(name = "plan_code", length = 40)
  private String planCode;

  @Column(name = "pending_project_json", columnDefinition = "TEXT")
  private String pendingProjectJson;

  @Column(name = "amount_paise", nullable = false)
  private Integer amountPaise;

  @Column(nullable = false, length = 10)
  private String currency = "INR";

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private PaymentStatus status = PaymentStatus.CREATED;

  @Column(name = "demo_mode", nullable = false)
  private boolean demoMode = false;

  @Column(name = "paid_at")
  private Instant paidAt;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public User getUser() { return user; }
  public void setUser(User user) { this.user = user; }
  public String getRazorpayOrderId() { return razorpayOrderId; }
  public void setRazorpayOrderId(String razorpayOrderId) { this.razorpayOrderId = razorpayOrderId; }
  public String getRazorpayPaymentId() { return razorpayPaymentId; }
  public void setRazorpayPaymentId(String razorpayPaymentId) { this.razorpayPaymentId = razorpayPaymentId; }
  public String getRazorpaySignature() { return razorpaySignature; }
  public void setRazorpaySignature(String razorpaySignature) { this.razorpaySignature = razorpaySignature; }
  public Integer getOriginalAmountPaise() { return originalAmountPaise; }
  public void setOriginalAmountPaise(Integer originalAmountPaise) { this.originalAmountPaise = originalAmountPaise; }
  public Integer getDiscountPercent() { return discountPercent; }
  public void setDiscountPercent(Integer discountPercent) { this.discountPercent = discountPercent; }
  public Integer getDiscountPaise() { return discountPaise; }
  public void setDiscountPaise(Integer discountPaise) { this.discountPaise = discountPaise; }
  public String getCouponCode() { return couponCode; }
  public void setCouponCode(String couponCode) { this.couponCode = couponCode; }
  public String getPlanCode() { return planCode; }
  public void setPlanCode(String planCode) { this.planCode = planCode; }
  public String getPendingProjectJson() { return pendingProjectJson; }
  public void setPendingProjectJson(String pendingProjectJson) { this.pendingProjectJson = pendingProjectJson; }
  public Integer getAmountPaise() { return amountPaise; }
  public void setAmountPaise(Integer amountPaise) { this.amountPaise = amountPaise; }
  public String getCurrency() { return currency; }
  public void setCurrency(String currency) { this.currency = currency; }
  public PaymentStatus getStatus() { return status; }
  public void setStatus(PaymentStatus status) { this.status = status; }
  public boolean isDemoMode() { return demoMode; }
  public void setDemoMode(boolean demoMode) { this.demoMode = demoMode; }
  public Instant getPaidAt() { return paidAt; }
  public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

