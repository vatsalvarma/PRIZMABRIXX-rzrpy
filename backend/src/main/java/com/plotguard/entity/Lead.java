package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
    name = "leads",
    indexes = @Index(name = "idx_lead_project_phone", columnList = "project_id,buyer_phone")
)
public class Lead {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "project_id", nullable = false)
  private Project project;

  @Column(name = "buyer_name", nullable = false, length = 120)
  private String buyerName;

  @Column(name = "buyer_phone", nullable = false, length = 30)
  private String buyerPhone;

  @Column(name = "buyer_email", length = 150)
  private String buyerEmail;

  @Column(nullable = false, length = 60)
  private String source = "DIRECT";

  @Column(name = "utm_campaign", length = 150)
  private String utmCampaign;

  @Column(name = "plot_interest", length = 100)
  private String plotInterest;

  @Column(length = 500)
  private String notes;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private LeadStatus status = LeadStatus.NEW;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public String getBuyerName() { return buyerName; }
  public void setBuyerName(String buyerName) { this.buyerName = buyerName; }
  public String getBuyerPhone() { return buyerPhone; }
  public void setBuyerPhone(String buyerPhone) { this.buyerPhone = buyerPhone; }
  public String getBuyerEmail() { return buyerEmail; }
  public void setBuyerEmail(String buyerEmail) { this.buyerEmail = buyerEmail; }
  public String getSource() { return source; }
  public void setSource(String source) { this.source = source; }
  public String getUtmCampaign() { return utmCampaign; }
  public void setUtmCampaign(String utmCampaign) { this.utmCampaign = utmCampaign; }
  public String getPlotInterest() { return plotInterest; }
  public void setPlotInterest(String plotInterest) { this.plotInterest = plotInterest; }
  public String getNotes() { return notes; }
  public void setNotes(String notes) { this.notes = notes; }
  public LeadStatus getStatus() { return status; }
  public void setStatus(LeadStatus status) { this.status = status; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

