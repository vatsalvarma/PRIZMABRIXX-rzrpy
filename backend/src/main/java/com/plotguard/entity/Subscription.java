package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "subscriptions")
public class Subscription {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @OneToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "project_id", nullable = false, unique = true)
  private Project project;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private SubscriptionStatus status = SubscriptionStatus.ACTIVE;

  @Column(name = "starts_at", nullable = false)
  private Instant startsAt;

  @Column(name = "expires_at", nullable = false)
  private Instant expiresAt;

  @Column(name = "grace_days", nullable = false)
  private Integer graceDays = 2;

  @Column(name = "last_reminder_sent_at")
  private Instant lastReminderSentAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public SubscriptionStatus getStatus() { return status; }
  public void setStatus(SubscriptionStatus status) { this.status = status; }
  public Instant getStartsAt() { return startsAt; }
  public void setStartsAt(Instant startsAt) { this.startsAt = startsAt; }
  public Instant getExpiresAt() { return expiresAt; }
  public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
  public Integer getGraceDays() { return graceDays; }
  public void setGraceDays(Integer graceDays) { this.graceDays = graceDays; }
  public Instant getLastReminderSentAt() { return lastReminderSentAt; }
  public void setLastReminderSentAt(Instant lastReminderSentAt) { this.lastReminderSentAt = lastReminderSentAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

