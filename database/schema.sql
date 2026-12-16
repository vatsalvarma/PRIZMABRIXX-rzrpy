-- PlotGuard Real Estate SaaS Portal & License Billing System
-- MySQL 8.0+ Schema

CREATE DATABASE IF NOT EXISTS plotguard_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE plotguard_db;

-- 1. Users (Manager Admin + Real Estate Builder Clients)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  company_name VARCHAR(150),
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  role ENUM('ADMIN', 'CLIENT') NOT NULL DEFAULT 'CLIENT',
  project_credits INT NOT NULL DEFAULT 0,
  plan_credits_expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Delivered Plotting Projects (each gets a unique License Key)
CREATE TABLE IF NOT EXISTS projects (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  owner_id BIGINT NOT NULL,
  project_name VARCHAR(150) NOT NULL,
  city VARCHAR(100),
  rera_number VARCHAR(100),
  license_key VARCHAR(80) NOT NULL UNIQUE,
  site_domain VARCHAR(255),
  monthly_price_inr INT NOT NULL DEFAULT 2999,
  plots_json TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_project_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Monthly Subscriptions & Grace Period State
CREATE TABLE IF NOT EXISTS subscriptions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL UNIQUE,
  status ENUM('ACTIVE', 'EXPIRING_SOON', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  starts_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  grace_days INT NOT NULL DEFAULT 2,
  last_reminder_sent_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 4. Razorpay Payment Transactions
CREATE TABLE IF NOT EXISTS payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NULL,
  user_id BIGINT NOT NULL,
  razorpay_order_id VARCHAR(100) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(100) NULL UNIQUE,
  razorpay_signature VARCHAR(255) NULL,
  original_amount_paise INT NULL,
  discount_percent INT NOT NULL DEFAULT 0,
  discount_paise INT NOT NULL DEFAULT 0,
  coupon_code VARCHAR(40) NULL,
  plan_code VARCHAR(40) NULL,
  pending_project_json TEXT NULL,
  amount_paise INT NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status ENUM('CREATED', 'CAPTURED', 'FAILED') NOT NULL DEFAULT 'CREATED',
  demo_mode BOOLEAN NOT NULL DEFAULT FALSE,
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 5. Real Estate Ad Campaigns (UTM links & Portal Integration tracking)
CREATE TABLE IF NOT EXISTS ad_campaigns (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  platform VARCHAR(60) NOT NULL,
  campaign_name VARCHAR(150) NOT NULL,
  utm_source VARCHAR(60) NOT NULL,
  tracked_url VARCHAR(500) NOT NULL,
  clicks_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ad_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 6. Buyer Leads Captured from OLX / 99acres / Meta / Google / Plotting Sites
CREATE TABLE IF NOT EXISTS leads (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  buyer_name VARCHAR(120) NOT NULL,
  buyer_phone VARCHAR(30) NOT NULL,
  buyer_email VARCHAR(150),
  source VARCHAR(60) NOT NULL DEFAULT 'DIRECT',
  utm_campaign VARCHAR(150),
  plot_interest VARCHAR(100),
  notes VARCHAR(500),
  status ENUM('NEW', 'CONTACTED', 'SITE_VISIT', 'CONVERTED') NOT NULL DEFAULT 'NEW',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lead_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  INDEX idx_lead_project_phone (project_id, buyer_phone)
);

-- 7. Automated Reminder Logs (Email / WhatsApp / SMS)
CREATE TABLE IF NOT EXISTS reminder_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  channel ENUM('EMAIL', 'WHATSAPP', 'SMS') NOT NULL,
  reminder_type VARCHAR(60) NOT NULL,
  recipient VARCHAR(150) NOT NULL,
  message_preview VARCHAR(500) NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rem_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 8. Multi-Project Pricing Plans (1, 3, 5 Projects)
CREATE TABLE IF NOT EXISTS subscription_plans (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  project_count INT NOT NULL DEFAULT 1,
  price_inr INT NOT NULL,
  original_price_inr INT NOT NULL,
  validity_days INT NOT NULL DEFAULT 30,
  badge VARCHAR(50),
  description VARCHAR(255),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 9. Discount Coupons (5%, 10%, 15%, 20% off & custom admin coupons)
CREATE TABLE IF NOT EXISTS coupons (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  discount_percent INT NOT NULL,
  title VARCHAR(120),
  description VARCHAR(255),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  usage_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. Real-Time WebSocket & Web Push Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  recipient_role VARCHAR(20) NOT NULL,
  recipient_user_id BIGINT NULL,
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message VARCHAR(500) NOT NULL,
  project_id BIGINT NULL,
  license_key VARCHAR(80) NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 11. Client Project Modification / Change Requests (Text + Images + Reference Links)
CREATE TABLE IF NOT EXISTS project_modifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  submitted_by_id BIGINT NOT NULL,
  instructions TEXT NOT NULL,
  reference_links_json TEXT NULL,
  images_json LONGTEXT NULL,
  status ENUM('PENDING', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'PENDING',
  admin_note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mod_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_mod_user FOREIGN KEY (submitted_by_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 12. Stored Reference Images Uploaded with Modification Requests
CREATE TABLE IF NOT EXISTS project_modification_images (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  modification_id BIGINT NOT NULL,
  file_name VARCHAR(150) NOT NULL,
  mime_type VARCHAR(60) NOT NULL,
  size_bytes INT NOT NULL DEFAULT 0,
  data_url LONGTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mod_img_mod FOREIGN KEY (modification_id) REFERENCES project_modifications(id) ON DELETE CASCADE
);

