package com.plotguard.controller;

import com.plotguard.config.JwtService;
import com.plotguard.config.PhoneUtils;
import com.plotguard.entity.Role;
import com.plotguard.entity.User;
import com.plotguard.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {
  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtService jwtService;
  private final DtoMapper dtoMapper;

  public AuthController(
      UserRepository userRepository,
      PasswordEncoder passwordEncoder,
      JwtService jwtService,
      DtoMapper dtoMapper) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;
    this.jwtService = jwtService;
    this.dtoMapper = dtoMapper;
  }

  public record LoginRequest(@NotBlank String username, @NotBlank String password) {}

  public record SignupRequest(
      @NotBlank String username,
      @NotBlank String password,
      @NotBlank String fullName,
      String companyName,
      @NotBlank @Email String email,
      @NotBlank String phone
  ) {}

  @GetMapping("/health")
  public ResponseEntity<Map<String, Object>> health() {
    try {
      userRepository.count();
      return ResponseEntity.ok(Map.of(
          "status", "UP",
          "database", "UP",
          "service", "PlotGuard Java Backend"
      ));
    } catch (Exception ex) {
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
          "status", "DOWN",
          "database", "DOWN",
          "service", "PlotGuard Java Backend"
      ));
    }
  }

  @PostMapping("/auth/login")
  public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest req) {
    User user = userRepository.findByUsername(req.username().trim())
        .orElseThrow(() -> new IllegalArgumentException("Invalid username or password"));
    if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
      throw new IllegalArgumentException("Invalid username or password");
    }
    return ResponseEntity.ok(buildAuthResponse(user));
  }

  @PostMapping("/auth/signup")
  public ResponseEntity<Map<String, Object>> signup(@Valid @RequestBody SignupRequest req) {
    String cleanUsername = req.username().trim();
    if (cleanUsername.length() < 3) {
      throw new IllegalArgumentException("Username must be at least 3 characters");
    }
    if (req.password().trim().length() < 6) {
      throw new IllegalArgumentException("Password must be at least 6 characters");
    }
    String cleanPhone = PhoneUtils.normalize(req.phone());
    if (cleanPhone == null || cleanPhone.replaceAll("[^0-9]", "").length() < 10) {
      throw new IllegalArgumentException("Please enter a valid 10-digit WhatsApp/mobile number");
    }
    if (userRepository.existsByUsername(cleanUsername)) {
      throw new IllegalArgumentException("Username already exists: " + cleanUsername);
    }

    User u = new User();
    u.setUsername(cleanUsername);
    u.setPasswordHash(passwordEncoder.encode(req.password()));
    u.setFullName(req.fullName().trim());
    u.setCompanyName(req.companyName() != null ? req.companyName().trim() : null);
    u.setEmail(req.email().trim());
    u.setPhone(cleanPhone);
    u.setRole(Role.CLIENT);
    u.setProjectCredits(0);

    User saved = userRepository.save(u);
    return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(saved));
  }

  @GetMapping("/auth/me")
  public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal User user) {
    return ResponseEntity.ok(dtoMapper.toUserDto(user));
  }

  private Map<String, Object> buildAuthResponse(User user) {
    String token = jwtService.generateToken(user.getId(), user.getUsername(), user.getRole().name());
    return Map.of(
        "token", token,
        "user", dtoMapper.toUserDto(user)
    );
  }
}

