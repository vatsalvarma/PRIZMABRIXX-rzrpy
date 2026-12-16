package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "projects")
public class Project {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "owner_id", nullable = false)
  private User owner;

  @Column(name = "project_name", nullable = false, length = 150)
  private String projectName;

  @Column(length = 100)
  private String city;

  @Column(name = "rera_number", length = 100)
  private String reraNumber;

  @Column(name = "license_key", nullable = false, unique = true, length = 80)
  private String licenseKey;

  @Column(name = "site_domain", length = 255)
  private String siteDomain;

  @Column(name = "monthly_price_inr", nullable = false)
  private Integer monthlyPriceInr = 2999;

  @Column(name = "plots_json", columnDefinition = "TEXT")
  private String plotsJson;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public User getOwner() { return owner; }
  public void setOwner(User owner) { this.owner = owner; }
  public String getProjectName() { return projectName; }
  public void setProjectName(String projectName) { this.projectName = projectName; }
  public String getCity() { return city; }
  public void setCity(String city) { this.city = city; }
  public String getReraNumber() { return reraNumber; }
  public void setReraNumber(String reraNumber) { this.reraNumber = reraNumber; }
  public String getLicenseKey() { return licenseKey; }
  public void setLicenseKey(String licenseKey) { this.licenseKey = licenseKey; }
  public String getSiteDomain() { return siteDomain; }
  public void setSiteDomain(String siteDomain) { this.siteDomain = siteDomain; }
  public Integer getMonthlyPriceInr() { return monthlyPriceInr; }
  public void setMonthlyPriceInr(Integer monthlyPriceInr) { this.monthlyPriceInr = monthlyPriceInr; }
  public String getPlotsJson() { return plotsJson; }
  public void setPlotsJson(String plotsJson) { this.plotsJson = plotsJson; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

