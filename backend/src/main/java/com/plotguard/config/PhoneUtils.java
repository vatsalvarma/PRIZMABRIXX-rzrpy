package com.plotguard.config;

public final class PhoneUtils {
  private PhoneUtils() {}

  public static String normalize(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String stripped = raw.replaceAll("[^0-9+]", "");
    if (stripped.matches("\\d{10}")) {
      return "+91" + stripped;
    }
    return stripped.isBlank() ? raw.trim() : stripped;
  }

  public static String whatsappDigits(String raw) {
    if (raw == null || raw.isBlank()) {
      return "";
    }
    String digits = raw.replaceAll("[^0-9]", "");
    if (digits.length() == 10) {
      return "91" + digits;
    }
    return digits;
  }
}

