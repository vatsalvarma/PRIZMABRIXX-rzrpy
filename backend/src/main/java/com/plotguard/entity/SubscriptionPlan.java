package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "subscription_plans")
public class SubscriptionPlan {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false, unique = true, length = 40)
  private String code;

  @Column(nullable = false, length = 120)
  private String name;

  @Column(name = "project_count", nullable = false)
  private Integer projectCount = 1;

  @Column(name = "price_inr", nullable = false)
  private Integer priceInr;

  @Column(name = "original_price_inr", nullable = false)
  private Integer originalPriceInr;

  @Column(name = "validity_days", nullable = false)
  private Integer validityDays = 30;

  @Column(length = 50)
  private String badge;

  @Column(length = 255)
  private String description;

  @Column(nullable = false)
  private boolean active = true;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public String getCode() { return code; }
  public void setCode(String code) { this.code = code; }
  public String getName() { return name; }
  public void setName(String name) { this.name = name; }
  public Integer getProjectCount() { return projectCount; }
  public void setProjectCount(Integer projectCount) { this.projectCount = projectCount; }
  public Integer getPriceInr() { return priceInr; }
  public void setPriceInr(Integer priceInr) { this.priceInr = priceInr; }
  public Integer getOriginalPriceInr() { return originalPriceInr; }
  public void setOriginalPriceInr(Integer originalPriceInr) { this.originalPriceInr = originalPriceInr; }
  public Integer getValidityDays() { return validityDays; }
  public void setValidityDays(Integer validityDays) { this.validityDays = validityDays; }
  public String getBadge() { return badge; }
  public void setBadge(String badge) { this.badge = badge; }
  public String getDescription() { return description; }
  public void setDescription(String description) { this.description = description; }
  public boolean isActive() { return active; }
  public void setActive(boolean active) { this.active = active; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

