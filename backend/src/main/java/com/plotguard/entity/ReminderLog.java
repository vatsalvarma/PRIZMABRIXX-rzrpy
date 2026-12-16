package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "reminder_logs")
public class ReminderLog {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "project_id", nullable = false)
  private Project project;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private ReminderChannel channel;

  @Column(name = "reminder_type", nullable = false, length = 60)
  private String reminderType;

  @Column(nullable = false, length = 150)
  private String recipient;

  @Column(name = "message_preview", nullable = false, length = 500)
  private String messagePreview;

  @Column(name = "sent_at", nullable = false, updatable = false)
  private Instant sentAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public ReminderChannel getChannel() { return channel; }
  public void setChannel(ReminderChannel channel) { this.channel = channel; }
  public String getReminderType() { return reminderType; }
  public void setReminderType(String reminderType) { this.reminderType = reminderType; }
  public String getRecipient() { return recipient; }
  public void setRecipient(String recipient) { this.recipient = recipient; }
  public String getMessagePreview() { return messagePreview; }
  public void setMessagePreview(String messagePreview) { this.messagePreview = messagePreview; }
  public Instant getSentAt() { return sentAt; }
  public void setSentAt(Instant sentAt) { this.sentAt = sentAt; }
}

