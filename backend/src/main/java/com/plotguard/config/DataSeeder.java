package com.plotguard.config;

import com.plotguard.entity.*;
import com.plotguard.repository.*;
import java.time.Duration;
import java.time.Instant;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {
  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final SubscriptionRepository subscriptionRepository;
  private final AdCampaignRepository adCampaignRepository;
  private final LeadRepository leadRepository;
  private final ReminderLogRepository reminderLogRepository;
  private final SubscriptionPlanRepository subscriptionPlanRepository;
  private final CouponRepository couponRepository;
  private final JdbcTemplate jdbcTemplate;
  private final PasswordEncoder passwordEncoder;

  public DataSeeder(
      UserRepository userRepository,
      ProjectRepository projectRepository,
      SubscriptionRepository subscriptionRepository,
      AdCampaignRepository adCampaignRepository,
      LeadRepository leadRepository,
      ReminderLogRepository reminderLogRepository,
      SubscriptionPlanRepository subscriptionPlanRepository,
      CouponRepository couponRepository,
      JdbcTemplate jdbcTemplate,
      PasswordEncoder passwordEncoder) {
    this.userRepository = userRepository;
    this.projectRepository = projectRepository;
    this.subscriptionRepository = subscriptionRepository;
    this.adCampaignRepository = adCampaignRepository;
    this.leadRepository = leadRepository;
    this.reminderLogRepository = reminderLogRepository;
    this.subscriptionPlanRepository = subscriptionPlanRepository;
    this.couponRepository = couponRepository;
    this.jdbcTemplate = jdbcTemplate;
    this.passwordEncoder = passwordEncoder;
  }

  @Override
  public void run(String... args) {
    ensureSchemaMigrations();
    seedDefaultPlans();
    seedDefaultCoupons();

    if (userRepository.count() > 0) {
      return;
    }

    User manager = new User();
    manager.setUsername("manager");
    manager.setPasswordHash(passwordEncoder.encode("Manager@123"));
    manager.setFullName("Rohan Verma (Manager)");
    manager.setCompanyName("PlotGuard SaaS HQ");
    manager.setEmail("manager@plotguard.in");
    manager.setPhone("+919800011122");
    manager.setRole(Role.ADMIN);
    userRepository.save(manager);

    User builder = new User();
    builder.setUsername("sunrise_builder");
    builder.setPasswordHash(passwordEncoder.encode("Builder@123"));
    builder.setFullName("Vikram Patel");
    builder.setCompanyName("ABC Realty & Developers");
    builder.setEmail("vikram@abcrealty.in");
    builder.setPhone("+919876543210");
    builder.setRole(Role.CLIENT);
    userRepository.save(builder);

    String samplePlots = """
        [
          {"plotNo":"Plot 101","sizeSqFt":1200,"facing":"East","priceInr":2400000,"status":"AVAILABLE"},
          {"plotNo":"Plot 102","sizeSqFt":1500,"facing":"North","priceInr":3100000,"status":"SOLD"},
          {"plotNo":"Plot 103","sizeSqFt":1200,"facing":"East","priceInr":2450000,"status":"AVAILABLE"},
          {"plotNo":"Plot 104","sizeSqFt":1800,"facing":"Corner","priceInr":3900000,"status":"BOOKED"},
          {"plotNo":"Plot 105","sizeSqFt":1350,"facing":"West","priceInr":2650000,"status":"AVAILABLE"},
          {"plotNo":"Plot 106","sizeSqFt":1600,"facing":"North-East","priceInr":3500000,"status":"AVAILABLE"}
        ]
        """;

    Instant now = Instant.now();

    Project p1 = createProject(
        builder, "Sunrise Valley Plots", "Pune", "P52100048112",
        "PRJ-SUNRISE-101", "http://localhost:5173/#/site/PRJ-SUNRISE-101", 2999, samplePlots);
    createSub(p1, SubscriptionStatus.ACTIVE, now.minus(Duration.ofDays(12)), now.plus(Duration.ofDays(18)), 2);

    Project p2 = createProject(
        builder, "Green Meadows Phase II", "Hyderabad", "P02400007319",
        "PRJ-GREEN-102", "http://localhost:5173/#/site/PRJ-GREEN-102", 3499, samplePlots);
    createSub(p2, SubscriptionStatus.EXPIRED, now.minus(Duration.ofDays(35)), now.minus(Duration.ofDays(5)), 2);

    Project p3 = createProject(
        builder, "Royal Palms Enclave", "Bengaluru", "PRM/KA/RERA/1251/310",
        "PRJ-ROYAL-103", "http://localhost:5173/#/site/PRJ-ROYAL-103", 2999, samplePlots);
    createSub(p3, SubscriptionStatus.EXPIRING_SOON, now.minus(Duration.ofDays(28)), now.plus(Duration.ofDays(2)), 2);

    AdCampaign ad1 = new AdCampaign();
    ad1.setProject(p1);
    ad1.setPlatform("OLX India");
    ad1.setCampaignName("Diwali Corner Plots Offer");
    ad1.setUtmSource("olx_india");
    ad1.setTrackedUrl("http://localhost:5173/#/site/PRJ-SUNRISE-101?utm_source=olx_india&utm_campaign=Diwali+Corner+Plots+Offer&project_key=PRJ-SUNRISE-101");
    ad1.setClicksCount(142);
    adCampaignRepository.save(ad1);

    AdCampaign ad2 = new AdCampaign();
    ad2.setProject(p1);
    ad2.setPlatform("Meta (FB/Insta)");
    ad2.setCampaignName("East Facing Villa Plots");
    ad2.setUtmSource("meta_fb_insta");
    ad2.setTrackedUrl("http://localhost:5173/#/site/PRJ-SUNRISE-101?utm_source=meta_fb_insta&utm_campaign=East+Facing+Villa+Plots&project_key=PRJ-SUNRISE-101");
    ad2.setClicksCount(289);
    adCampaignRepository.save(ad2);

    seedLead(p1, "Ananya Sharma", "+919811122233", "ananya@gmail.com", "OLX_INDIA", "Diwali Corner Plots Offer", "Plot 101", "Interested in Sunday site visit", LeadStatus.NEW);
    seedLead(p1, "Karthik Reddy", "+919822233344", "karthik@yahoo.com", "META_FB_INSTA", "East Facing Villa Plots", "Plot 106", "Requested RERA brochure on WhatsApp", LeadStatus.SITE_VISIT);
    seedLead(p3, "Priya Nair", "+919833344455", "priya.nair@outlook.com", "99ACRES", "Weekend Open Plot", "Plot 103", "Comparing loan options", LeadStatus.CONTACTED);

    ReminderLog r1 = new ReminderLog();
    r1.setProject(p2);
    r1.setChannel(ReminderChannel.WHATSAPP);
    r1.setReminderType("SERVICE_BLOCKED_NOTICE");
    r1.setRecipient(builder.getPhone());
    r1.setMessagePreview("Service Blocked: Green Meadows Phase II (PRJ-GREEN-102) expired. Recharge Rs 3499 at portal.");
    reminderLogRepository.save(r1);

    ReminderLog r2 = new ReminderLog();
    r2.setProject(p3);
    r2.setChannel(ReminderChannel.EMAIL);
    r2.setReminderType("EXPIRY_WARNING");
    r2.setRecipient(builder.getEmail());
    r2.setMessagePreview("Reminder: Royal Palms Enclave (PRJ-ROYAL-103) expires in 2 days. Recharge Rs 2999 to keep map live.");
    reminderLogRepository.save(r2);
  }

  private Project createProject(
      User owner, String name, String city, String rera,
      String licenseKey, String domain, int price, String plotsJson) {
    Project p = new Project();
    p.setOwner(owner);
    p.setProjectName(name);
    p.setCity(city);
    p.setReraNumber(rera);
    p.setLicenseKey(licenseKey);
    p.setSiteDomain(domain);
    p.setMonthlyPriceInr(price);
    p.setPlotsJson(plotsJson);
    return projectRepository.save(p);
  }

  private void createSub(Project p, SubscriptionStatus status, Instant start, Instant end, int graceDays) {
    Subscription s = new Subscription();
    s.setProject(p);
    s.setStatus(status);
    s.setStartsAt(start);
    s.setExpiresAt(end);
    s.setGraceDays(graceDays);
    subscriptionRepository.save(s);
  }

  private void seedLead(
      Project p, String name, String phone, String email,
      String source, String campaign, String plot, String notes, LeadStatus status) {
    Lead l = new Lead();
    l.setProject(p);
    l.setBuyerName(name);
    l.setBuyerPhone(phone);
    l.setBuyerEmail(email);
    l.setSource(source);
    l.setUtmCampaign(campaign);
    l.setPlotInterest(plot);
    l.setNotes(notes);
    l.setStatus(status);
    leadRepository.save(l);
  }

  private void ensureSchemaMigrations() {
    try {
      String product = jdbcTemplate.execute((java.sql.Connection conn) -> conn.getMetaData().getDatabaseProductName());
      if (product != null && product.toLowerCase().contains("mysql")) {
        jdbcTemplate.execute("ALTER TABLE payments MODIFY COLUMN project_id BIGINT NULL");
      }
    } catch (Exception ignored) {
      // Safe no-op if already nullable or running on H2
    }
  }

  private void seedDefaultPlans() {
    if (subscriptionPlanRepository.count() > 0) {
      subscriptionPlanRepository.findByCodeIgnoreCase("BUNDLE_3").ifPresent(p -> {
        p.setDescription("Create 3 active licensed plotting websites together & save Rs 1,498.");
        subscriptionPlanRepository.save(p);
      });
      subscriptionPlanRepository.findByCodeIgnoreCase("BUNDLE_5").ifPresent(p -> {
        p.setDescription("Create 5 active licensed plotting websites together & save Rs 3,996.");
        subscriptionPlanRepository.save(p);
      });
      return;
    }
    savePlan("SINGLE_1", "1 Project Plan", 1, 2999, 2999, 30,
        "Single Site", "Create 1 active licensed plotting website with full CRM & WhatsApp alerts.");
    savePlan("BUNDLE_3", "3 Projects Bundle", 3, 7499, 8997, 30,
        "Most Popular", "Create 3 active licensed plotting websites together & save Rs 1,498.");
    savePlan("BUNDLE_5", "5 Projects Pro Pack", 5, 10999, 14995, 30,
        "Best Value", "Create 5 active licensed plotting websites together & save Rs 3,996.");
  }

  private void savePlan(
      String code, String name, int count, int price, int originalPrice, int days, String badge, String desc) {
    SubscriptionPlan plan = new SubscriptionPlan();
    plan.setCode(code);
    plan.setName(name);
    plan.setProjectCount(count);
    plan.setPriceInr(price);
    plan.setOriginalPriceInr(originalPrice);
    plan.setValidityDays(days);
    plan.setBadge(badge);
    plan.setDescription(desc);
    plan.setActive(true);
    subscriptionPlanRepository.save(plan);
  }

  private void seedDefaultCoupons() {
    if (couponRepository.count() > 0) {
      return;
    }
    saveCoupon("PLOT5", 5, "5% Starter Off", "Flat 5% discount on any project plan or monthly renewal");
    saveCoupon("PLOT10", 10, "10% Builder Off", "Flat 10% discount on project bundles & license renewals");
    saveCoupon("PLOT15", 15, "15% Growth Off", "Save 15% on your project creation or subscription renewal");
    saveCoupon("PLOT20", 20, "20% VIP Off", "Maximum 20% off any PlotGuard Razorpay checkout");
  }

  private void saveCoupon(String code, int pct, String title, String desc) {
    Coupon c = new Coupon();
    c.setCode(code);
    c.setDiscountPercent(pct);
    c.setTitle(title);
    c.setDescription(desc);
    c.setActive(true);
    c.setUsageCount(0);
    couponRepository.save(c);
  }
}

