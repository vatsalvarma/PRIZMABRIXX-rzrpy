package com.plotguard.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.plotguard.service.LeadService;
import com.plotguard.service.LicenseService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class PublicLicenseController {
  private final LicenseService licenseService;
  private final LeadService leadService;

  public PublicLicenseController(LicenseService licenseService, LeadService leadService) {
    this.licenseService = licenseService;
    this.leadService = leadService;
  }

  public record CaptureLeadRequest(
      @NotBlank String licenseKey,
      @NotBlank String buyerName,
      @NotBlank String buyerPhone,
      String buyerEmail,
      String source,
      String utmCampaign,
      String plotInterest,
      String notes
  ) {}

  @GetMapping("/license/verify")
  public ResponseEntity<Map<String, Object>> verify(@RequestParam String key) {
    return ResponseEntity.ok(licenseService.verifyLicense(key.trim()));
  }

  @GetMapping("/license/project-data")
  public ResponseEntity<Map<String, Object>> getProjectData(@RequestParam String key) {
    Map<String, Object> data = licenseService.getProjectDataForSite(key.trim());
    if (Boolean.FALSE.equals(data.get("active"))) {
      return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED).body(data);
    }
    return ResponseEntity.ok(data);
  }

  @GetMapping(value = "/license/guard.js", produces = "application/javascript")
  public ResponseEntity<String> guardScript(
      @RequestParam(required = false) String key,
      HttpServletRequest request) {
    String baseUrl = request.getScheme() + "://" + request.getServerName()
        + ((request.getServerPort() == 80 || request.getServerPort() == 443)
            ? ""
            : ":" + request.getServerPort());
    String escapedKey = key != null ? key.trim().replaceAll("[^A-Za-z0-9_-]", "") : "";

    String js = """
        (function () {
          var meta = document.querySelector('meta[name="plotguard-license"]');
          var rawMeta = (meta && meta.getAttribute('content')) || "";
          var licenseKey = "%s" || rawMeta.replace(/[^A-Za-z0-9_-]/g, "");
          if (!licenseKey) return;

          var escHtml = function (v) {
            return String(v == null ? "" : v)
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#39;");
          };
          var safeUrl = function (u) {
            var s = String(u || "");
            return /^(https?:\\/\\/|\\/)/i.test(s) ? s : "#";
          };

          // Cloak page briefly so expired projects never flash before lock screen appears
          var cloak = document.createElement('style');
          cloak.id = 'plotguard-cloak';
          cloak.textContent = 'html{visibility:hidden !important;}';
          (document.head || document.documentElement).appendChild(cloak);
          var uncloak = function () {
            var el = document.getElementById('plotguard-cloak');
            if (el && el.parentNode) el.parentNode.removeChild(el);
            document.documentElement.style.visibility = 'visible';
          };
          var safetyTimer = setTimeout(uncloak, 2500);

          fetch("%s/api/license/verify?key=" + encodeURIComponent(licenseKey))
            .then(function (r) { return r.json(); })
            .then(function (data) {
              clearTimeout(safetyTimer);
              var applyState = function () {
                if (!data || data.active === false) {
                  var price = (data && data.monthlyPriceInr) ? Number(data.monthlyPriceInr) : 2999;
                  var name = escHtml((data && data.projectName) ? data.projectName : "This plotting project");
                  var keyText = escHtml(licenseKey);
                  var url = escHtml(safeUrl(data && data.rechargeUrl));
                  var hideRoot = document.createElement('style');
                  hideRoot.textContent = 'body{overflow:hidden !important;} #root{display:none !important;}';
                  document.head.appendChild(hideRoot);
                  var overlay = document.createElement('div');
                  overlay.id = 'plotguard-lock-overlay';
                  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#F5F6FA;color:#14132A;font-family:system-ui,sans-serif;padding:24px;text-align:center;';
                  overlay.innerHTML =
                    '<div style="max-width:440px;background:#ffffff;border:1px solid #fecdd3;border-radius:24px;padding:36px;box-shadow:0 20px 50px -15px rgba(20,19,42,0.18);">' +
                      '<div style="width:56px;height:56px;margin:0 auto 16px;border-radius:16px;background:#fff1f2;color:#e11d48;display:flex;align-items:center;justify-content:center;font-size:24px;">&#128274;</div>' +
                      '<h2 style="margin:0 0 10px;font-size:22px;">Service Paused — Plan Expired</h2>' +
                      '<p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.5;">' + name + ' (' + keyText + ') requires monthly renewal (₹' + price + '/mo).</p>' +
                      '<a href="' + url + '" style="display:inline-block;background:#5B4DF7;color:#ffffff;font-weight:700;padding:12px 24px;border-radius:9999px;text-decoration:none;font-size:14px;">Recharge Now via Razorpay &rarr;</a>' +
                    '</div>';
                  document.body.appendChild(overlay);
                } else if (data.warningMessage) {
                  var bar = document.createElement('div');
                  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483646;background:#fef3c7;border-bottom:1px solid #fcd34d;color:#78350f;padding:9px 14px;font:600 13px system-ui,sans-serif;text-align:center;';
                  bar.innerHTML = escHtml(data.warningMessage) + ' <a href="' + escHtml(safeUrl(data.rechargeUrl)) + '" style="color:#5B4DF7;text-decoration:underline;margin-left:8px;">Recharge Now &rarr;</a>';
                  document.body.prepend(bar);
                }
                uncloak();
              };
              if (document.body) applyState();
              else document.addEventListener('DOMContentLoaded', applyState);
            })
            .catch(function () {
              clearTimeout(safetyTimer);
              uncloak();
            });
        })();
        """.formatted(escapedKey, baseUrl);

    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType("application/javascript; charset=UTF-8"))
        .body(js);
  }

  @PostMapping("/leads/capture")
  public ResponseEntity<Map<String, Object>> captureLead(@Valid @RequestBody CaptureLeadRequest req) {
    return ResponseEntity.status(HttpStatus.CREATED).body(
        leadService.captureLead(
            req.licenseKey().trim(),
            req.buyerName(),
            req.buyerPhone(),
            req.buyerEmail(),
            req.source(),
            req.utmCampaign(),
            req.plotInterest(),
            req.notes()
        )
    );
  }

  @PostMapping("/webhooks/leads/{source}")
  public ResponseEntity<Map<String, Object>> receivePortalWebhook(
      @PathVariable String source,
      @RequestBody JsonNode payload) {
    return ResponseEntity.ok(leadService.handleExternalWebhook(source, payload));
  }
}
