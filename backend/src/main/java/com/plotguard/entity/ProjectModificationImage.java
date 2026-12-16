package com.plotguard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "project_modification_images")
public class ProjectModificationImage {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "modification_id", nullable = false)
  private ProjectModification modification;

  @Column(name = "file_name", nullable = false, length = 150)
  private String fileName;

  @Column(name = "mime_type", nullable = false, length = 60)
  private String mimeType;

  @Column(name = "size_bytes", nullable = false)
  private int sizeBytes;

  @Column(name = "data_url", nullable = false, columnDefinition = "LONGTEXT")
  private String dataUrl;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  public Long getId() { return id; }
  public void setId(Long id) { this.id = id; }
  public ProjectModification getModification() { return modification; }
  public void setModification(ProjectModification modification) { this.modification = modification; }
  public String getFileName() { return fileName; }
  public void setFileName(String fileName) { this.fileName = fileName; }
  public String getMimeType() { return mimeType; }
  public void setMimeType(String mimeType) { this.mimeType = mimeType; }
  public int getSizeBytes() { return sizeBytes; }
  public void setSizeBytes(int sizeBytes) { this.sizeBytes = sizeBytes; }
  public String getDataUrl() { return dataUrl; }
  public void setDataUrl(String dataUrl) { this.dataUrl = dataUrl; }
  public Instant getCreatedAt() { return createdAt; }
  public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

