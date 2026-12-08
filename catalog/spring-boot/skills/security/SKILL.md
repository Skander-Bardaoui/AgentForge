---
name: spring-boot-security
description: Secure Spring Boot services with Spring Security, validated tokens, method authorization, and safe configuration defaults.
---

# Spring Boot security

## When to use this skill

Use this skill when adding authentication, authorization, CORS, CSRF policy, password handling, or security headers to a Spring Boot service.

## Baseline decisions

1. Choose stateless bearer tokens or server-side sessions explicitly. Do not mix them accidentally.
2. Authenticate at the filter chain, authorize at method or route level, and keep authorization rules out of controllers.
3. Validate every token property you rely on: issuer, audience, expiry, signature, and scopes.
4. Return `401` for unauthenticated requests and `403` for authenticated requests without permission.
5. Keep secrets and signing keys outside the repository.

## Stateless API configuration

Only disable CSRF when the API is stateless and browser credentials are not used. If cookies authenticate requests, keep CSRF protection and configure the token repository.

```java
@Configuration
@EnableMethodSecurity
class SecurityConfiguration {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        return http
            .csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(session ->
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/catalog/**").hasAuthority("SCOPE_catalog:read")
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
            .build();
    }
}
```

Configure the resource server with an issuer URI and audience validation:

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: ${AUTH_ISSUER_URI}
```

## Method authorization

```java
@Service
class InvoiceService {
    @PreAuthorize("hasAuthority('SCOPE_invoice:write')")
    @Transactional
    Invoice create(CreateInvoice request, Authentication authentication) {
        String subject = authentication.getName();
        return createFor(subject, request);
    }
}
```

Use method security for business operations and route rules for coarse transport access. Test both layers.

## CORS

Allow only known application origins, methods, and headers. Do not combine wildcard origins with credentials.

```java
@Bean
CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOrigins(List.of("https://app.example.com"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Correlation-Id"));
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    return source;
}
```

## Data protection

- Use `PasswordEncoder` with a current adaptive algorithm for server-managed passwords.
- Never log authorization headers, tokens, passwords, or full request bodies that can contain them.
- Validate and limit uploads; store them outside the application classpath.
- Use parameterized queries through Spring Data; do not concatenate JPQL or SQL with request values.
- Keep Actuator endpoints closed except for health and explicitly exposed metrics.

## Review checklist

- Is CSRF disabled only for a genuinely stateless API?
- Are issuer and audience validated, not just the signature?
- Are authorization failures `403` and missing credentials `401`?
- Are CORS origins explicit?
- Are secrets injected from the environment?
- Do tests cover unauthenticated, forbidden, and allowed requests?

## Avoid

- `permitAll()` on management endpoints beyond health.
- Trusting a JWT claim without signature and audience validation.
- Authorization checks based only on client-supplied headers or request fields.
- Returning token validation errors to clients with internal details.
- Disabling TLS verification in production HTTP clients.
