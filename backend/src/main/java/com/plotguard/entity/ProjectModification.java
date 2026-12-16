package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "project_modifications")
public class ProjectModification {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "project_id", nullable = false)
  private Project project;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "submitted_by_id", nullable = false)
  private User submittedBy;

  @Column(nullable = false, columnDefinition = "TEXT")
  private String instructions;

  @Column(name = "reference_links_json", columnDefinition = "TEXT")
  private String referenceLinksJson;

  @Column(name = "images_json", columnDefinition = "LONGTEXT")
  private String imagesJson;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private ModificationStatus status = ModificationStatus.PENDING;

  @Column(name = "admin_note", length = 500)
  private String adminNote;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public Project getProject() { return project; }
  public void setProject(Project project) { this.project = project; }
  public User getSubmittedBy() { return submittedBy; }
  public void setSubmittedBy(User submittedBy) { this.submittedBy = submittedBy; }
  public String getInstructions() { return instructions; }
  public void setInstructions(String instructions) { this.instructions = instructions; }
  public String getReferenceLinksJson() { return referenceLinksJson; }
  public void setReferenceLinksJson(String referenceLinksJson) { this.referenceLinksJson = referenceLinksJson; }
  public String getImagesJson() { return imagesJson; }
  public void setImagesJson(String imagesJson) { this.imagesJson = imagesJson; }
  public ModificationStatus getStatus() { return status; }
  public void setStatus(ModificationStatus status) { this.status = status; }
  public String getAdminNote() { return adminNote; }
  public void setAdminNote(String adminNote) { this.adminNote = adminNote; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
  public Instant getUpdatedAt() { return updatedAt; }
  public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

