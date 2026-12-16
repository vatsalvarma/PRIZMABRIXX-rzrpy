package com.plotguard;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class PlotGuardIntegrationTest {

  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private ObjectMapper objectMapper;

  private String loginAndGetToken(String username, String password) throws Exception {
    MvcResult res = mockMvc.perform(post("/api/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "username", username,
                "password", password))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.token").isNotEmpty())
        .andReturn();
    return objectMapper.readTree(res.getResponse().getContentAsString()).path("token").asText();
  }

  @Test
  void healthAuthLicenseGuardAndRazorpayBillingEndpoints() throws Exception {
    mockMvc.perform(get("/api/health"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("UP"))
        .andExpect(jsonPath("$.database").value("UP"));

    // Unauthenticated access returns clean 401; XSS characters stripped in guard.js
    mockMvc.perform(get("/api/portal/projects"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.error").value("Authentication required"));

    mockMvc.perform(get("/api/license/guard.js").param("key", "PRJ\";alert(1);//"))
        .andExpect(status().isOk())
        .andExpect(content().string(not(containsString("\";alert(1)"))))
        .andExpect(content().string(containsString("escHtml")));

    // Guard script endpoint for <head> integration
    mockMvc.perform(get("/api/license/guard.js").param("key", "PRJ-GREEN-102"))
        .andExpect(status().isOk())
        .andExpect(content().contentTypeCompatibleWith("application/javascript"))
        .andExpect(content().string(containsString("PRJ-GREEN-102")))
        .andExpect(content().string(containsString("/api/license/verify")));

    // Verify expired project returns active=false and /project-data returns 402
    mockMvc.perform(get("/api/license/verify").param("key", "PRJ-GREEN-102"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.active").value(false));

    mockMvc.perform(get("/api/license/project-data").param("key", "PRJ-GREEN-102"))
        .andExpect(status().isPaymentRequired())
        .andExpect(jsonPath("$.active").value(false))
        .andExpect(jsonPath("$.plots").doesNotExist());

    String clientToken = loginAndGetToken("sunrise_builder", "Builder@123");
    mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value("sunrise_builder"));

    MvcResult projectsRes = mockMvc.perform(get("/api/portal/projects")
            .header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andReturn();
    JsonNode projects = objectMapper.readTree(projectsRes.getResponse().getContentAsString());
    long greenId = -1;
    for (JsonNode p : projects) {
      if ("PRJ-GREEN-102".equals(p.path("licenseKey").asText())) {
        greenId = p.path("id").asLong();
      }
    }

    // Create order & verify Razorpay payment
    MvcResult orderRes = mockMvc.perform(post("/api/billing/create-order")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of("projectId", greenId))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.orderId").isNotEmpty())
        .andReturn();
    String orderId = objectMapper.readTree(orderRes.getResponse().getContentAsString())
        .path("orderId").asText();

    mockMvc.perform(post("/api/billing/verify-payment")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "razorpayOrderId", orderId,
                "razorpayPaymentId", "pay_demo_123456",
                "razorpaySignature", "demo_sig_123456"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CAPTURED"))
        .andExpect(jsonPath("$.subscriptionStatus").value("ACTIVE"));

    // Idempotent webhook after already captured
    mockMvc.perform(post("/api/billing/razorpay-webhook")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "event", "order.paid",
                "payload", Map.of("payment", Map.of("entity", Map.of(
                    "id", "pay_demo_123456",
                    "order_id", orderId)))))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("already_processed"));

    // Now site returns 200 with plots + portal payments/reminders/plots patch work
    mockMvc.perform(get("/api/license/project-data").param("key", "PRJ-GREEN-102"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.active").value(true))
        .andExpect(jsonPath("$.plots", hasSize(greaterThan(0))));

    mockMvc.perform(get("/api/portal/payments").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))));

    mockMvc.perform(get("/api/portal/reminders").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk());

    mockMvc.perform(patch("/api/portal/projects/" + greenId + "/plots")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "plotsJson", "[{\"plotNo\":\"Plot 9\",\"sizeSqFt\":1400,\"facing\":\"North\",\"priceInr\":2900000,\"status\":\"AVAILABLE\"}]"))))
        .andExpect(status().isOk());

    // Invalid plots JSON rejected + Client cannot access Admin endpoints (403)
    mockMvc.perform(patch("/api/portal/projects/" + greenId + "/plots")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of("plotsJson", "{not-an-array}"))))
        .andExpect(status().isBadRequest());

    mockMvc.perform(get("/api/admin/overview").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isForbidden());
  }

  @Test
  void adminCreatesInlineNewClientAndExistingClientProjectsLeadsCampaignsAndDeletesCleanly() throws Exception {
    String mgrToken = loginAndGetToken("manager", "Manager@123");

    mockMvc.perform(get("/api/admin/overview").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalProjects", greaterThanOrEqualTo(3)));

    mockMvc.perform(get("/api/admin/clients").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());

    // 1. Admin creates project WITH inline new client credentials
    MvcResult inlineRes = mockMvc.perform(post("/api/admin/projects")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "newClient", Map.of(
                    "username", "horizon_dev",
                    "password", "Horizon@123",
                    "fullName", "Aarav Mehta",
                    "companyName", "Horizon Infra",
                    "email", "aarav@horizon.in",
                    "phone", "+919911223344"),
                "projectName", "Horizon Enclave",
                "city", "Jaipur",
                "reraNumber", "RAJ/P/2026/01",
                "monthlyPriceInr", 4499,
                "initialValidDays", 30))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.licenseKey").value(startsWith("PRJ-")))
        .andExpect(jsonPath("$.ownerName").value("Aarav Mehta"))
        .andReturn();

    JsonNode inlineProj = objectMapper.readTree(inlineRes.getResponse().getContentAsString());
    long proj1Id = inlineProj.path("id").asLong();
    long newClientId = inlineProj.path("ownerId").asLong();
    String proj1Key = inlineProj.path("licenseKey").asText();

    // 2. New client logs in with assigned credentials and sees their project!
    String newClientToken = loginAndGetToken("horizon_dev", "Horizon@123");
    mockMvc.perform(get("/api/portal/projects").header("Authorization", "Bearer " + newClientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)))
        .andExpect(jsonPath("$[0].licenseKey").value(proj1Key));

    // 3. Admin adds a second project to the SAME existing client
    MvcResult secondProjRes = mockMvc.perform(post("/api/admin/projects")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "ownerId", newClientId,
                "projectName", "Horizon Phase 2",
                "city", "Jaipur",
                "monthlyPriceInr", 4999,
                "initialValidDays", 15))))
        .andExpect(status().isCreated())
        .andReturn();
    long proj2Id = objectMapper.readTree(secondProjRes.getResponse().getContentAsString()).path("id").asLong();

    mockMvc.perform(get("/api/portal/projects").header("Authorization", "Bearer " + newClientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(2)));

    // 4. Admin updates client info & resets password; client logs in with new password
    mockMvc.perform(put("/api/admin/clients/" + newClientId)
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "fullName", "Aarav Mehta Updated",
                "companyName", "Horizon Group",
                "email", "aarav@horizon.in",
                "phone", "+919911223344",
                "newPassword", "Horizon@456"))))
        .andExpect(status().isOk());

    String resetClientToken = loginAndGetToken("horizon_dev", "Horizon@456");

    // 5. Client generates tracked ad campaign, captures lead (direct + webhook + dedup), updates status
    mockMvc.perform(post("/api/portal/campaigns")
            .header("Authorization", "Bearer " + resetClientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "projectId", proj1Id,
                "platform", "OLX India",
                "campaignName", "Jaipur Plots Launch"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.trackedUrl", containsString(proj1Key)));

    mockMvc.perform(get("/api/portal/campaigns").header("Authorization", "Bearer " + resetClientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)));

    MvcResult leadRes = mockMvc.perform(post("/api/leads/capture")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "licenseKey", proj1Key,
                "buyerName", "Neha Joshi",
                "buyerPhone", "+919988776655",
                "source", "OLX_INDIA",
                "plotInterest", "Plot 1"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.deduplicated").value(false))
        .andReturn();
    long leadId = objectMapper.readTree(leadRes.getResponse().getContentAsString()).path("leadId").asLong();

    mockMvc.perform(post("/api/webhooks/leads/meta")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "licenseKey", proj1Key,
                "name", "Neha Joshi",
                "phone", "+919988776655",
                "message", "Followup from Meta"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.deduplicated").value(true));

    mockMvc.perform(patch("/api/portal/leads/" + leadId + "/status")
            .header("Authorization", "Bearer " + resetClientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of("status", "SITE_VISIT"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("SITE_VISIT"));

    mockMvc.perform(get("/api/portal/leads").header("Authorization", "Bearer " + resetClientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(1)));

    // 6. Admin updates project, expires/extends subscription, triggers reminders, then cleans up
    mockMvc.perform(put("/api/admin/projects/" + proj2Id)
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "ownerId", newClientId,
                "projectName", "Horizon Phase 2 Updated",
                "city", "Jaipur",
                "monthlyPriceInr", 5499))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.monthlyPriceInr").value(5499));

    mockMvc.perform(post("/api/admin/projects/" + proj2Id + "/expire-now")
            .header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("EXPIRED"));

    mockMvc.perform(patch("/api/admin/projects/" + proj2Id + "/subscription")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of("action", "EXTEND", "days", 30))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("ACTIVE"));

    mockMvc.perform(post("/api/admin/reminders/run-now")
            .header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.checkedSubscriptions", greaterThanOrEqualTo(4)));

    mockMvc.perform(delete("/api/admin/projects/" + proj2Id).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
    mockMvc.perform(delete("/api/admin/clients/" + newClientId).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
  }

  @Test
  void clientSignupPlansCouponsAndWhatsAppWarnEndToEnd() throws Exception {
    String mgrToken = loginAndGetToken("manager", "Manager@123");

    // 1. Verify Admin Coupons endpoint has 4 default coupons (5%, 10%, 15%, 20% off)
    mockMvc.perform(get("/api/admin/coupons").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(4))))
        .andExpect(jsonPath("$[?(@.code=='PLOT5')].discountPercent", contains(5)))
        .andExpect(jsonPath("$[?(@.code=='PLOT10')].discountPercent", contains(10)))
        .andExpect(jsonPath("$[?(@.code=='PLOT15')].discountPercent", contains(15)))
        .andExpect(jsonPath("$[?(@.code=='PLOT20')].discountPercent", contains(20)));

    // Admin creates a custom coupon, toggles it paused/active, and cleans it up later
    MvcResult couponRes = mockMvc.perform(post("/api/admin/coupons")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "code", "FESTIVE25",
                "discountPercent", 25,
                "title", "Festive 25% Off"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.code").value("FESTIVE25"))
        .andReturn();
    long customCouponId = objectMapper.readTree(couponRes.getResponse().getContentAsString()).path("id").asLong();

    mockMvc.perform(patch("/api/admin/coupons/" + customCouponId + "/toggle")
            .header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.active").value(false));

    // 2. Client self-signup validation & success with WhatsApp phone number
    mockMvc.perform(post("/api/auth/signup")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "username", "badphone_user",
                "password", "Pass@123",
                "fullName", "Bad Phone",
                "email", "bad@example.com",
                "phone", "123"))))
        .andExpect(status().isBadRequest());

    MvcResult signupRes = mockMvc.perform(post("/api/auth/signup")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "username", "self_builder",
                "password", "SelfPass@123",
                "fullName", "Kiran Desai",
                "companyName", "Desai Plots",
                "email", "kiran@desaiplots.in",
                "phone", "9876501234"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.token").isNotEmpty())
        .andExpect(jsonPath("$.user.role").value("CLIENT"))
        .andExpect(jsonPath("$.user.phone").value("+919876501234"))
        .andReturn();

    JsonNode signupJson = objectMapper.readTree(signupRes.getResponse().getContentAsString());
    String selfToken = signupJson.path("token").asText();
    long selfUserId = signupJson.path("user").path("id").asLong();

    // Paused coupon rejected on validate-coupon
    mockMvc.perform(get("/api/billing/validate-coupon")
            .header("Authorization", "Bearer " + selfToken)
            .param("code", "FESTIVE25")
            .param("amountInr", "7499"))
        .andExpect(status().isBadRequest());

    // 3. Client fetches 3 pricing plans (1, 3, 5 projects)
    mockMvc.perform(get("/api/portal/plans").header("Authorization", "Bearer " + selfToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(3)))
        .andExpect(jsonPath("$[0].projectCount").value(1))
        .andExpect(jsonPath("$[0].priceInr").value(2999))
        .andExpect(jsonPath("$[1].projectCount").value(3))
        .andExpect(jsonPath("$[1].priceInr").value(7499))
        .andExpect(jsonPath("$[2].projectCount").value(5))
        .andExpect(jsonPath("$[2].priceInr").value(10999));

    // Validate 20% off coupon PLOT20 on BUNDLE_3 (7499 -> 5999)
    mockMvc.perform(get("/api/billing/validate-coupon")
            .header("Authorization", "Bearer " + selfToken)
            .param("code", "PLOT20")
            .param("amountInr", "7499"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.discountPercent").value(20))
        .andExpect(jsonPath("$.discountInr").value(1500))
        .andExpect(jsonPath("$.finalAmountInr").value(5999));

    // 4. Client creates project with 3-project plan + PLOT20 coupon via Razorpay
    MvcResult planOrderRes = mockMvc.perform(post("/api/billing/create-plan-order")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "planCode", "BUNDLE_3",
                "projectName", "Desai Valley Phase 1",
                "city", "Nagpur",
                "reraNumber", "P50500011223",
                "couponCode", "PLOT20"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.amountInr").value(5999))
        .andExpect(jsonPath("$.couponCode").value("PLOT20"))
        .andExpect(jsonPath("$.discountPercent").value(20))
        .andReturn();
    String planOrderId = objectMapper.readTree(planOrderRes.getResponse().getContentAsString())
        .path("orderId").asText();

    MvcResult verifyPlanRes = mockMvc.perform(post("/api/billing/verify-payment")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "razorpayOrderId", planOrderId,
                "razorpayPaymentId", "pay_demo_bundle3",
                "razorpaySignature", "demo_sig_bundle3"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CAPTURED"))
        .andExpect(jsonPath("$.remainingProjectCredits").value(2))
        .andExpect(jsonPath("$.createdProject.projectName").value("Desai Valley Phase 1"))
        .andReturn();

    long createdProjId = objectMapper.readTree(verifyPlanRes.getResponse().getContentAsString())
        .path("createdProject").path("id").asLong();

    // Verify PLOT20 usage count incremented in Admin coupons
    mockMvc.perform(get("/api/admin/coupons").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.code=='PLOT20')].usageCount", contains(greaterThanOrEqualTo(1))));

    // 5. Client uses 1 prepaid bundle slot to create Project 2 immediately
    mockMvc.perform(post("/api/portal/projects/use-credit")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "projectName", "Desai Valley Phase 2",
                "city", "Nagpur"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.licenseKey").value(startsWith("PRJ-")))
        .andExpect(jsonPath("$.remainingProjectCredits").value(1));

    // 6. Client renews existing project with 10% coupon (PLOT10: 2999 -> 2699)
    MvcResult renewOrderRes = mockMvc.perform(post("/api/billing/create-order")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "projectId", createdProjId,
                "couponCode", "PLOT10"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.discountPercent").value(10))
        .andExpect(jsonPath("$.amountInr").value(2699))
        .andReturn();
    String renewOrderId = objectMapper.readTree(renewOrderRes.getResponse().getContentAsString())
        .path("orderId").asText();

    mockMvc.perform(post("/api/billing/verify-payment")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "razorpayOrderId", renewOrderId,
                "razorpayPaymentId", "pay_demo_renew10",
                "razorpaySignature", "demo_sig_renew10"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CAPTURED"));

    // 7. Admin triggers Warn on project -> sets EXPIRING_SOON + logs WHATSAPP warning to client's phone
    mockMvc.perform(patch("/api/admin/projects/" + createdProjId + "/subscription")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of("action", "WARN_SOON"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("EXPIRING_SOON"))
        .andExpect(jsonPath("$.whatsappWarning.logged").value(true))
        .andExpect(jsonPath("$.whatsappWarning.phone").value("+919876501234"))
        .andExpect(jsonPath("$.whatsappWarning.waMeUrl", startsWith("https://wa.me/919876501234")));

    mockMvc.perform(get("/api/portal/reminders").header("Authorization", "Bearer " + selfToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].channel").value("WHATSAPP"))
        .andExpect(jsonPath("$[0].recipient").value("+919876501234"));

    // Create an abandoned plan order (project = null) to verify client deletion cleans up user payments safely
    mockMvc.perform(post("/api/billing/create-plan-order")
            .header("Authorization", "Bearer " + selfToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "planCode", "SINGLE_1",
                "projectName", "Abandoned Order Plot"))))
        .andExpect(status().isOk());

    // Cleanup test coupon & client
    mockMvc.perform(delete("/api/admin/coupons/" + customCouponId).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
    mockMvc.perform(delete("/api/admin/clients/" + selfUserId).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
  }

  @Test
  void multiProjectBundleCreatesAll3And5ActiveProjectsAndSavesNotifications() throws Exception {
    String mgrToken = loginAndGetToken("manager", "Manager@123");

    MvcResult signupRes = mockMvc.perform(post("/api/auth/signup")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "username", "multi_bundle_user",
                "password", "Multi@1234",
                "fullName", "Meera Nair",
                "companyName", "Nair Estates",
                "email", "meera@nairestates.in",
                "phone", "9820011223"))))
        .andExpect(status().isCreated())
        .andReturn();
    JsonNode userNode = objectMapper.readTree(signupRes.getResponse().getContentAsString());
    String clientToken = userNode.path("token").asText();
    long clientId = userNode.path("user").path("id").asLong();

    // 1. Purchasing 3 Projects Bundle with 3 distinct project forms creates ALL 3 ACTIVE projects
    MvcResult b3OrderRes = mockMvc.perform(post("/api/billing/create-plan-order")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "planCode", "BUNDLE_3",
                "couponCode", "PLOT15",
                "projects", List.of(
                    Map.of("projectName", "Lotus Greens 1", "city", "Pune", "reraNumber", "R1", "siteDomain", "https://a.com"),
                    Map.of("projectName", "Lotus Greens 2", "city", "Nashik", "reraNumber", "R2", "siteDomain", "https://b.com"),
                    Map.of("projectName", "Lotus Greens 3", "city", "Thane", "reraNumber", "R3", "siteDomain", "https://c.com"))))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.discountPercent").value(15))
        .andExpect(jsonPath("$.amountInr").value(6374))
        .andReturn();
    String b3OrderId = objectMapper.readTree(b3OrderRes.getResponse().getContentAsString()).path("orderId").asText();

    mockMvc.perform(post("/api/billing/verify-payment")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "razorpayOrderId", b3OrderId,
                "razorpayPaymentId", "pay_demo_multi3",
                "razorpaySignature", "demo_sig_multi3"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CAPTURED"))
        .andExpect(jsonPath("$.createdProjects", hasSize(3)))
        .andExpect(jsonPath("$.createdProjects[0].status").value("ACTIVE"))
        .andExpect(jsonPath("$.createdProjects[1].status").value("ACTIVE"))
        .andExpect(jsonPath("$.createdProjects[2].status").value("ACTIVE"))
        .andExpect(jsonPath("$.remainingProjectCredits").value(0));

    // Verify all 3 projects appear in client portal
    mockMvc.perform(get("/api/portal/projects").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(3)))
        .andExpect(jsonPath("$[*].status", everyItem(is("ACTIVE"))));

    // 2. Purchasing 5 Projects Pro Pack with 5 project forms creates 5 more ACTIVE projects (8 total)
    MvcResult b5OrderRes = mockMvc.perform(post("/api/billing/create-plan-order")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "planCode", "BUNDLE_5",
                "projects", List.of(
                    Map.of("projectName", "Crown 1", "city", "BLR"),
                    Map.of("projectName", "Crown 2", "city", "BLR"),
                    Map.of("projectName", "Crown 3", "city", "BLR"),
                    Map.of("projectName", "Crown 4", "city", "BLR"),
                    Map.of("projectName", "Crown 5", "city", "BLR"))))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.amountInr").value(10999))
        .andReturn();
    String b5OrderId = objectMapper.readTree(b5OrderRes.getResponse().getContentAsString()).path("orderId").asText();

    mockMvc.perform(post("/api/billing/verify-payment")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "razorpayOrderId", b5OrderId,
                "razorpayPaymentId", "pay_demo_multi5",
                "razorpaySignature", "demo_sig_multi5"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.createdProjects", hasSize(5)))
        .andExpect(jsonPath("$.remainingProjectCredits").value(0));

    mockMvc.perform(get("/api/portal/projects").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$", hasSize(8)));

    // 3. Admin Notifications endpoint received payment + project creation alerts and marks read cleanly
    mockMvc.perform(get("/api/portal/notifications").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unreadCount", greaterThanOrEqualTo(2)))
        .andExpect(jsonPath("$.items[0].eventType").value("PAYMENT_PROJECTS_CREATED"))
        .andExpect(jsonPath("$.items[0].title", containsString("5 Active Project")));

    mockMvc.perform(post("/api/portal/notifications/read-all").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ok").value(true));

    mockMvc.perform(get("/api/portal/notifications").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unreadCount").value(0));

    mockMvc.perform(delete("/api/admin/clients/" + clientId).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
  }

  @Test
  void clientSubmitsProjectModificationWithImagesAndLinksNotifyingAdmin() throws Exception {
    String clientToken = loginAndGetToken("sunrise_builder", "Builder@123");
    String mgrToken = loginAndGetToken("manager", "Manager@123");

    // Pick client's first project via portal API
    MvcResult projRes = mockMvc.perform(get("/api/portal/projects")
            .header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andReturn();
    long projectId = objectMapper.readTree(projRes.getResponse().getContentAsString()).get(0).path("id").asLong();

    // Verify single-project details endpoint works for owner
    mockMvc.perform(get("/api/portal/projects/" + projectId)
            .header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(projectId));

    // Submit modification request with text + image + optional reference links
    Map<String, Object> modPayload = Map.of(
        "instructions", "Change hero banner text and update corner plot rate to Rs 1850/sqft.",
        "referenceLinks", List.of("example.com/design-ref", "https://figma.com/file/demo"),
        "images", List.of(
            Map.of(
                "name", "banner.png",
                "dataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
            Map.of(
                "name", "layout.jpg",
                "dataUrl", "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=")));

    MvcResult modRes = mockMvc.perform(post("/api/portal/projects/" + projectId + "/modifications")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(modPayload)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.status").value("PENDING"))
        .andExpect(jsonPath("$.instructions", containsString("hero banner")))
        .andExpect(jsonPath("$.referenceLinks", hasSize(2)))
        .andExpect(jsonPath("$.referenceLinks[0]").value("https://example.com/design-ref"))
        .andExpect(jsonPath("$.images", hasSize(2)))
        .andExpect(jsonPath("$.images[0].id").isNumber())
        .andExpect(jsonPath("$.images[0].name").value("banner.png"))
        .andExpect(jsonPath("$.images[1].name").value("layout.jpg"))
        .andReturn();
    long modId = objectMapper.readTree(modRes.getResponse().getContentAsString()).path("id").asLong();

    // Verify empty optional fields also work smoothly (text only)
    mockMvc.perform(post("/api/portal/projects/" + projectId + "/modifications")
            .header("Authorization", "Bearer " + clientToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "instructions", "Only change WhatsApp contact number in footer."))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.referenceLinks", hasSize(0)))
        .andExpect(jsonPath("$.images", hasSize(0)));

    // Verify Admin received notification & sees requests in /api/admin/modifications
    mockMvc.perform(get("/api/portal/notifications").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].eventType").value("PROJECT_MODIFICATION_REQUESTED"));

    mockMvc.perform(get("/api/admin/modifications").header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + modId + ")].instructions", hasSize(1)));

    // Admin updates modification status to COMPLETED
    mockMvc.perform(patch("/api/admin/modifications/" + modId + "/status")
            .header("Authorization", "Bearer " + mgrToken)
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "status", "COMPLETED",
                "adminNote", "Updated banner and corner plot rate live."))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("COMPLETED"))
        .andExpect(jsonPath("$.adminNote").value("Updated banner and corner plot rate live."));

    // Client notification receives update alert
    mockMvc.perform(get("/api/portal/notifications").header("Authorization", "Bearer " + clientToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].eventType").value("PROJECT_MODIFICATION_UPDATED"));

    // Cross-tenant security check: another client cannot access sunrise_builder's project details
    MvcResult signup2 = mockMvc.perform(post("/api/auth/signup")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(Map.of(
                "username", "other_builder_mod",
                "password", "Password@123",
                "fullName", "Other Builder",
                "email", "other@builder.in",
                "phone", "9111122222"))))
        .andExpect(status().isCreated())
        .andReturn();
    JsonNode otherJson = objectMapper.readTree(signup2.getResponse().getContentAsString());
    String otherToken = otherJson.path("token").asText();
    long otherId = otherJson.path("user").path("id").asLong();

    mockMvc.perform(get("/api/portal/projects/" + projectId + "/modifications")
            .header("Authorization", "Bearer " + otherToken))
        .andExpect(status().isForbidden());

    mockMvc.perform(delete("/api/admin/clients/" + otherId).header("Authorization", "Bearer " + mgrToken))
        .andExpect(status().isOk());
  }
}
