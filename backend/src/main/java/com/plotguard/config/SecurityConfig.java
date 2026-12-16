package com.plotguard.config;

import jakarta.servlet.http.HttpServletResponse;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
  private final JwtAuthFilter jwtAuthFilter;
  private final String corsOrigins;

  public SecurityConfig(
      JwtAuthFilter jwtAuthFilter,
      @Value("${app.cors-allowed-origins:*}") String corsOrigins) {
    this.jwtAuthFilter = jwtAuthFilter;
    this.corsOrigins = corsOrigins;
  }

  @Bean
  public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .csrf(csrf -> csrf.disable())
        .cors(cors -> cors.configurationSource(corsConfigurationSource()))
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(
                "/api/health",
                "/api/auth/login",
                "/api/auth/signup",
                "/api/license/**",
                "/api/leads/capture",
                "/api/webhooks/**",
                "/api/billing/razorpay-webhook",
                "/ws"
            ).permitAll()
            .requestMatchers("/api/admin/**").hasRole("ADMIN")
            .anyRequest().authenticated()
        )
        .exceptionHandling(ex -> ex
            .authenticationEntryPoint((req, res, authEx) -> {
              res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
              res.setContentType("application/json");
              res.getWriter().write("{\"error\":\"Authentication required\"}");
            })
            .accessDeniedHandler((req, res, accessEx) -> {
              res.setStatus(HttpServletResponse.SC_FORBIDDEN);
              res.setContentType("application/json");
              res.getWriter().write("{\"error\":\"Access denied\"}");
            })
        )
        .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
    return http.build();
  }

  @Bean
  public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration publicSiteCors = new CorsConfiguration();
    publicSiteCors.setAllowedOriginPatterns(List.of("*"));
    publicSiteCors.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
    publicSiteCors.setAllowedHeaders(List.of("*"));
    publicSiteCors.setAllowCredentials(false);

    CorsConfiguration config = new CorsConfiguration();
    List<String> origins = Arrays.stream(corsOrigins.split(","))
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .toList();
    config.setAllowedOriginPatterns(origins.isEmpty() ? List.of("*") : origins);
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("*"));
    config.setAllowCredentials(false);

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/license/**", publicSiteCors);
    source.registerCorsConfiguration("/api/leads/**", publicSiteCors);
    source.registerCorsConfiguration("/api/webhooks/**", publicSiteCors);
    source.registerCorsConfiguration("/**", config);
    return source;
  }

  @Bean
  public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }
}

