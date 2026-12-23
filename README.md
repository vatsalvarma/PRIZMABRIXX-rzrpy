# PlotGuard — Real Estate SaaS Billing, License & Lead Capture Platform  
---
<img width="1891" height="863" alt="image" src="https://github.com/user-attachments/assets/d4475a14-e8f1-4f5c-bdf2-93b1047bf471" />
---
<img width="1897" height="866" alt="image" src="https://github.com/user-attachments/assets/5a4859ef-c402-4f1c-a7d9-7323d29da24a" />

Full-stack platform built with **React + TypeScript + Tailwind CSS**, **Java 17 + Spring Boot 3.3**, and **MySQL 8.0**.
---
<img width="1917" height="862" alt="image" src="https://github.com/user-attachments/assets/b9e91367-a07c-4df4-94c8-d488bdece457" />
---
<img width="1892" height="865" alt="image" src="https://github.com/user-attachments/assets/bfeb37de-88da-4bfc-ba75-9fcf31a0af21" />
---
<img width="1917" height="863" alt="image" src="https://github.com/user-attachments/assets/bba3ef1d-be2a-4bec-97c3-b962d0b9cd36" />

## Folder Structure
- `database/schema.sql` — MySQL 8.0 database schema (`users`, `projects`, `subscriptions`, `payments`, `ad_campaigns`, `leads`, `reminder_logs`)
- `backend/` — Java 17 Spring Boot REST API, JWT Auth, License Verification (`402` lock), Razorpay Orders & Webhook HMAC verification, Daily 9 AM Reminder Scheduler, and Ad/Lead Capture CRM
- `frontend/` — React + TypeScript + Vite Client Portal, Manager Super-Admin Panel, and Delivered Plotting Site License Simulator (`#/site/:licenseKey`)

## 1. MySQL Setup
Ensure MySQL 8.0 is running (`MySQL80`), then either import `database/schema.sql` or let Spring Boot auto-create `plotguard_db`:
```sql
SOURCE C:/Users/Asus/Documents/p&s prbxx/database/schema.sql;
```
Set your MySQL credentials in environment variables (see `backend/.env.example`):
```powershell
$env:MYSQL_USER="root"
$env:MYSQL_PASSWORD="your_mysql_password"
```
*(Optional — leave Razorpay keys blank to use the built-in Razorpay Sandbox Simulator, or set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` from your manager's Razorpay Dashboard.)*

## 2. Run Java Backend (`http://localhost:8080`)
```powershell
cd backend
mvn spring-boot:run
```
Run backend integration tests:
```powershell
cd backend
mvn test
```

## 3. Run React + TypeScript Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```

## Demo Login Accounts (Auto-Seeded on First Run)
- **Builder Client:** `sunrise_builder` / `Builder@123` (owns Active `PRJ-SUNRISE-101`, Expired/Blocked `PRJ-GREEN-102`, Expiring Soon `PRJ-ROYAL-103`)
- **Manager Admin:** `manager` / `Manager@123` (manage clients, generate license keys, simulate expiry, trigger reminder cron)

