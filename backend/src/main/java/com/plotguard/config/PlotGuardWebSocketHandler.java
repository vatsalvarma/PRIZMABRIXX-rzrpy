package com.plotguard.config;

import com.plotguard.entity.User;
import com.plotguard.repository.UserRepository;
import io.jsonwebtoken.Claims;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class PlotGuardWebSocketHandler extends TextWebSocketHandler {
  private final JwtService jwtService;
  private final UserRepository userRepository;
  private final Map<String, SessionMeta> sessions = new ConcurrentHashMap<>();

  public record SessionMeta(
      WebSocketSession session,
      Long userId,
      String username,
      String role,
      String publicLicenseKey
  ) {}

  public PlotGuardWebSocketHandler(JwtService jwtService, UserRepository userRepository) {
    this.jwtService = jwtService;
    this.userRepository = userRepository;
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession session) throws Exception {
    URI uri = session.getUri();
    String query = uri != null ? uri.getRawQuery() : null;
    String token = extractParam(query, "token");
    String licenseKey = extractParam(query, "licenseKey");

    if (token != null && !token.isBlank()) {
      try {
        Claims claims = jwtService.parseClaims(token.trim());
        String username = claims.getSubject();
        User user = username != null ? userRepository.findByUsername(username).orElse(null) : null;
        if (user != null) {
          SessionMeta meta = new SessionMeta(session, user.getId(), user.getUsername(), user.getRole().name(), null);
          sessions.put(session.getId(), meta);
          sendToSession(session, "{\"type\":\"CONNECTED\",\"username\":\"" + escapeJson(user.getUsername()) + "\",\"role\":\"" + user.getRole().name() + "\"}");
          return;
        }
      } catch (Exception ignored) {
        // Fall through to check public watcher or close
      }
    }

    if (licenseKey != null && !licenseKey.isBlank()) {
      String cleanKey = licenseKey.trim().replaceAll("[^A-Za-z0-9_-]", "");
      if (!cleanKey.isEmpty()) {
        SessionMeta meta = new SessionMeta(session, null, null, "PUBLIC_SITE", cleanKey);
        sessions.put(session.getId(), meta);
        sendToSession(session, "{\"type\":\"CONNECTED\",\"role\":\"PUBLIC_SITE\",\"licenseKey\":\"" + cleanKey + "\"}");
        return;
      }
    }

    session.close(CloseStatus.POLICY_VIOLATION);
  }

  @Override
  protected void handleTextMessage(WebSocketSession session, TextMessage message) {
    if (message.getPayload() != null && message.getPayload().contains("PING")) {
      sendToSession(session, "{\"type\":\"PONG\"}");
    }
  }

  @Override
  public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
    sessions.remove(session.getId());
  }

  public void sendToAdmins(String jsonPayload) {
    for (SessionMeta meta : sessions.values()) {
      if ("ADMIN".equals(meta.role())) {
        sendToSession(meta.session(), jsonPayload);
      }
    }
  }

  public void sendToUser(Long userId, String jsonPayload) {
    if (userId == null) return;
    for (SessionMeta meta : sessions.values()) {
      if (userId.equals(meta.userId()) && !"ADMIN".equals(meta.role())) {
        sendToSession(meta.session(), jsonPayload);
      }
    }
  }

  public void sendToPublicLicenseWatchers(String licenseKey, String jsonPayload) {
    if (licenseKey == null || licenseKey.isBlank()) return;
    for (SessionMeta meta : sessions.values()) {
      if ("PUBLIC_SITE".equals(meta.role()) && licenseKey.equalsIgnoreCase(meta.publicLicenseKey())) {
        sendToSession(meta.session(), jsonPayload);
      }
    }
  }

  public int activeConnectionCount() {
    return sessions.size();
  }

  private void sendToSession(WebSocketSession session, String jsonPayload) {
    if (session == null || !session.isOpen()) {
      if (session != null) sessions.remove(session.getId());
      return;
    }
    try {
      synchronized (session) {
        if (session.isOpen()) {
          session.sendMessage(new TextMessage(jsonPayload));
        }
      }
    } catch (IOException e) {
      sessions.remove(session.getId());
    }
  }

  private static String extractParam(String rawQuery, String key) {
    if (rawQuery == null || rawQuery.isBlank()) return null;
    for (String pair : rawQuery.split("&")) {
      int idx = pair.indexOf('=');
      if (idx > 0) {
        String k = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
        if (key.equals(k)) {
          return URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
        }
      }
    }
    return null;
  }

  private static String escapeJson(String val) {
    return val == null ? "" : val.replace("\\", "\\\\").replace("\"", "\\\"");
  }
}

