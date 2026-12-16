package com.plotguard;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:plotguard_ws_test;MODE=MySQL;DB_CLOSE_DELAY=-1")
class PlotGuardWebSocketTest {

  @LocalServerPort
  private int port;

  @Autowired
  private TestRestTemplate restTemplate;

  @Autowired
  private ObjectMapper objectMapper;

  @Test
  void adminReceivesRealTimeWebSocketNotificationWhenClientPurchases3Projects() throws Exception {
    ResponseEntity<Map> mgrLogin = restTemplate.postForEntity(
        "/api/auth/login",
        Map.of("username", "manager", "password", "Manager@123"),
        Map.class);
    assertEquals(HttpStatus.OK, mgrLogin.getStatusCode());
    String mgrToken = (String) mgrLogin.getBody().get("token");

    ResponseEntity<Map> clientLogin = restTemplate.postForEntity(
        "/api/auth/login",
        Map.of("username", "sunrise_builder", "password", "Builder@123"),
        Map.class);
    assertEquals(HttpStatus.OK, clientLogin.getStatusCode());
    String clientToken = (String) clientLogin.getBody().get("token");

    BlockingQueue<String> receivedFrames = new LinkedBlockingQueue<>();
    StandardWebSocketClient wsClient = new StandardWebSocketClient();
    WebSocketSession adminWs = wsClient.execute(
        new TextWebSocketHandler() {
          @Override
          protected void handleTextMessage(WebSocketSession session, TextMessage message) {
            receivedFrames.add(message.getPayload());
          }
        },
        new WebSocketHttpHeaders(),
        URI.create("ws://localhost:" + port + "/ws?token=" + mgrToken)
    ).get(5, TimeUnit.SECONDS);

    assertTrue(adminWs.isOpen());
    String connectedFrame = receivedFrames.poll(5, TimeUnit.SECONDS);
    assertNotNull(connectedFrame);
    assertTrue(connectedFrame.contains("\"CONNECTED\""));

    HttpHeaders clientHeaders = new HttpHeaders();
    clientHeaders.setBearerAuth(clientToken);
    clientHeaders.setContentType(MediaType.APPLICATION_JSON);

    ResponseEntity<Map> orderRes = restTemplate.postForEntity(
        "/api/billing/create-plan-order",
        new HttpEntity<>(
            Map.of(
                "planCode", "BUNDLE_3",
                "couponCode", "PLOT10",
                "projects", List.of(
                    Map.of("projectName", "WS Green 1", "city", "Pune"),
                    Map.of("projectName", "WS Green 2", "city", "Pune"),
                    Map.of("projectName", "WS Green 3", "city", "Pune"))),
            clientHeaders),
        Map.class);
    assertEquals(HttpStatus.OK, orderRes.getStatusCode());
    String orderId = (String) orderRes.getBody().get("orderId");

    ResponseEntity<Map> verifyRes = restTemplate.postForEntity(
        "/api/billing/verify-payment",
        new HttpEntity<>(
            Map.of(
                "razorpayOrderId", orderId,
                "razorpayPaymentId", "pay_demo_ws3",
                "razorpaySignature", "demo_sig_ws3"),
            clientHeaders),
        Map.class);
    assertEquals(HttpStatus.OK, verifyRes.getStatusCode());

    boolean gotAdminNotif = false;
    boolean gotDataSync = false;
    long deadline = System.currentTimeMillis() + 5000;
    while (System.currentTimeMillis() < deadline && (!gotAdminNotif || !gotDataSync)) {
      String frame = receivedFrames.poll(1, TimeUnit.SECONDS);
      if (frame == null) continue;
      JsonNode node = objectMapper.readTree(frame);
      if ("NOTIFICATION".equals(node.path("type").asText())
          && "PAYMENT_PROJECTS_CREATED".equals(node.path("eventType").asText())) {
        assertTrue(node.path("notification").path("title").asText().contains("3 Active Project(s) Created"));
        gotAdminNotif = true;
      }
      if ("DATA_SYNC".equals(node.path("type").asText())
          && "PROJECTS_CREATED".equals(node.path("eventType").asText())) {
        gotDataSync = true;
      }
    }

    assertTrue(gotAdminNotif, "Admin WebSocket must receive PAYMENT_PROJECTS_CREATED push notification");
    assertTrue(gotDataSync, "Admin WebSocket must receive DATA_SYNC live refresh");
    adminWs.close();

    // Clean up created 3 projects
    HttpHeaders mgrHeaders = new HttpHeaders();
    mgrHeaders.setBearerAuth(mgrToken);
    List<Map<String, Object>> createdList = (List<Map<String, Object>>) verifyRes.getBody().get("createdProjects");
    for (Map<String, Object> cp : createdList) {
      restTemplate.exchange(
          "/api/admin/projects/" + cp.get("id"),
          HttpMethod.DELETE,
          new HttpEntity<>(mgrHeaders),
          Map.class);
    }
  }

  @Test
  void adminReceivesWebSocketNotificationOnProjectModificationUpdate() throws Exception {
    ResponseEntity<Map> mgrLogin = restTemplate.postForEntity(
        "/api/auth/login",
        Map.of("username", "manager", "password", "Manager@123"),
        Map.class);
    String mgrToken = (String) mgrLogin.getBody().get("token");

    ResponseEntity<Map> clientLogin = restTemplate.postForEntity(
        "/api/auth/login",
        Map.of("username", "sunrise_builder", "password", "Builder@123"),
        Map.class);
    String clientToken = (String) clientLogin.getBody().get("token");

    HttpHeaders clientHeaders = new HttpHeaders();
    clientHeaders.setBearerAuth(clientToken);
    clientHeaders.setContentType(MediaType.APPLICATION_JSON);

    ResponseEntity<List> projRes = restTemplate.exchange(
        "/api/portal/projects",
        HttpMethod.GET,
        new HttpEntity<>(clientHeaders),
        List.class);
    long projectId = ((Number) ((Map<?, ?>) projRes.getBody().get(0)).get("id")).longValue();

    BlockingQueue<String> frames = new LinkedBlockingQueue<>();
    WebSocketSession adminWs = new StandardWebSocketClient().execute(
        new TextWebSocketHandler() {
          @Override
          protected void handleTextMessage(WebSocketSession session, TextMessage message) {
            frames.add(message.getPayload());
          }
        },
        new WebSocketHttpHeaders(),
        URI.create("ws://localhost:" + port + "/ws?token=" + mgrToken)
    ).get(5, TimeUnit.SECONDS);

    assertNotNull(frames.poll(5, TimeUnit.SECONDS));

    ResponseEntity<Map> submitRes = restTemplate.postForEntity(
        "/api/portal/projects/" + projectId + "/modifications",
        new HttpEntity<>(
            Map.of(
                "instructions", "Replace site map image and update RERA text.",
                "referenceLinks", List.of("https://example.com/layout"),
                "images", List.of(Map.of(
                    "name", "layout.png",
                    "dataUrl", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="))),
            clientHeaders),
        Map.class);
    assertEquals(HttpStatus.CREATED, submitRes.getStatusCode());

    boolean gotModNotif = false;
    long deadline = System.currentTimeMillis() + 5000;
    while (System.currentTimeMillis() < deadline && !gotModNotif) {
      String frame = frames.poll(1, TimeUnit.SECONDS);
      if (frame == null) continue;
      JsonNode node = objectMapper.readTree(frame);
      if ("NOTIFICATION".equals(node.path("type").asText())
          && "PROJECT_MODIFICATION_REQUESTED".equals(node.path("eventType").asText())) {
        assertTrue(node.path("notification").path("title").asText().contains("Project Update Request"));
        gotModNotif = true;
      }
    }
    assertTrue(gotModNotif, "Admin WebSocket must receive live PROJECT_MODIFICATION_REQUESTED alert");
    adminWs.close();
  }
}
