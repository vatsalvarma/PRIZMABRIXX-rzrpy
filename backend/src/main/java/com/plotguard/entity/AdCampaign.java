package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "ad_campaigns")
public class AdCampaign {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "project_id", nullable = false)
  private Project project;

  @Column(nullable = false, length = 60)
  private String platform;

  @Column(name = "campaign_name", nullable = false, length = 150)
  private String campaignName;

  @Column(name = "utm_source", nullable = false, length = 60)
  private String utmSource;

  @Column(name = "tracked_url", nullable = false, length = 500)
  private String trackedUrl;

  @Column(name = "clicks_count", nullable = false)
  private Integer clicksCount = 0;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public String getPlatform() { return platform; }
  public void setPlatform(String platform) { this.platform = platform; }
  public String getCampaignName() { return campaignName; }
  public void setCampaignName(String campaignName) { this.campaignName = campaignName; }
  public String getUtmSource() { return utmSource; }
  public void setUtmSource(String utmSource) { this.utmSource = utmSource; }
  public String getTrackedUrl() { return trackedUrl; }
  public void setTrackedUrl(String trackedUrl) { this.trackedUrl = trackedUrl; }
  public Integer getClicksCount() { return clicksCount; }
  public void setClicksCount(Integer clicksCount) { this.clicksCount = clicksCount; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

