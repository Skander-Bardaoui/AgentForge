---
name: spring-boot-testing
description: Write focused Spring Boot unit, web, persistence, and integration tests with JUnit 5, MockMvc, and Testcontainers.
---

# Spring Boot testing

## When to use this skill

Use this skill when adding tests to a Spring Boot service, fixing flaky integration tests, or deciding which Spring test slice fits a change.

## Test pyramid

- Unit tests for domain rules and application services with mocked collaborators.
- Slice tests for controller contracts (`@WebMvcTest`) and persistence mappings (`@DataJpaTest`).
- Integration tests for wiring and external infrastructure with `@SpringBootTest` and Testcontainers.
- End-to-end tests only for critical user journeys that cross process boundaries.

## Commands

```bash
./mvnw test
./mvnw -Dtest=OrderServiceTest test
./mvnw verify
```

`verify` should run the full suite and any integration-test profile. Keep unit tests fast enough for watch mode.

## Unit test example

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock
    private OrderRepository orders;

    @InjectMocks
    private OrderService service;

    @Test
    void rejectsMissingOrder() {
        UUID id = UUID.randomUUID();
        when(orders.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.get(id))
            .isInstanceOf(OrderNotFoundException.class);
    }
}
```

## Controller contract example

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private OrderService orderService;

    @Test
    void returnsCreatedOrder() throws Exception {
        when(orderService.create(any())).thenReturn(
            new OrderResponse(UUID.randomUUID(), "OPEN")
        );

        mvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"customerId":"11111111-1111-1111-1111-111111111111"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("OPEN"));
    }
}
```

## Persistence example

```java
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers
class OrderRepositoryTest {
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired
    private OrderRepository orders;

    @Test
    void findsReservationsByStatus() {
        // Arrange rows through the repository, then assert the query result.
    }
}
```

## Rules

- Test behavior and contracts, not private methods.
- Use one reason to fail per test and name tests by behavior.
- Test validation, authorization, missing resources, conflicts, and empty collections.
- Use `@MockBean` or the current Spring Boot mock annotation only at slice boundaries.
- Prefer Testcontainers over H2 for queries that depend on PostgreSQL behavior.
- Reset database state between tests; never rely on test execution order.
- Keep test fixtures small and build them with helper methods.

## Avoid

- Mocking the class under test.
- Starting `@SpringBootTest` for pure business logic.
- `Thread.sleep` to wait for asynchronous work.
- Shared mutable databases or external services in tests.
- Assertions against unstable timestamps, generated IDs, or full log output unless the contract requires them.
