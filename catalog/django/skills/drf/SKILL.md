---
name: django-drf
description: Design Django REST Framework endpoints with serializers as validation, scoped querysets, explicit permissions, and stable pagination. Use when building an API with DRF or reviewing serializer and viewset behavior.
---

# Django REST Framework API design

## When to use this skill

Use this skill when adding DRF endpoints, shaping serializers, wiring permissions, or documenting an API.

## Rules

- `ModelSerializer` is the validation boundary. Keep business workflows in services, not serializers.
- Scope querysets per request in `get_queryset()`, with `select_related`/`prefetch_related` for list actions. Never return `Model.objects.all()`.
- Set permissions per action with `get_permissions()`; defaults stay locked down. Object permissions belong in `has_object_permission` or a queryset filter.
- Nested writes need explicit `create`/`update` in the serializer or a service call. `depth` is for reads only.
- Use one pagination class with a stable ordering; add filtering and ordering through `django-filter` with an allowlist of fields.
- Version the API by URL or accept-header strategy chosen once. Deprecate additively.
- Use throttling for anonymous and authenticated classes; keep scopes named.
- Generate an OpenAPI schema with drf-spectacular and test that it builds.

## Viewset with scoped queryset

```python
class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_class = OrderFilter
    ordering_fields = ["created_at", "total"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return (
            Order.objects.filter(tenant=self.request.user.tenant)
            .select_related("customer")
            .prefetch_related("lines")
        )

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [IsAuthenticated()]
        return [IsAuthenticated(), CanManageOrders()]

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.user.tenant)
```

## Serializer

```python
class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    lines = OrderLineSerializer(many=True)

    class Meta:
        model = Order
        fields = ["id", "customer", "customer_name", "lines", "total", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]

    def create(self, validated_data):
        lines = validated_data.pop("lines")
        return orders_service.place(self.context["request"].user, lines=lines, **validated_data)
```

## Pagination and filtering

```python
class StandardPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class OrderFilter(django_filters.FilterSet):
    status = django_filters.ChoiceFilter(choices=Order.Status.choices)

    class Meta:
        model = Order
        fields = ["status"]
```

## Gotchas

- `depth = 1` on a serializer loads every relation for reads and cannot be written back. Prefer explicit nested read serializers.
- A viewset without a scoped queryset lets any authenticated user read every tenant's rows.
- `many=True` writes with nested serializers fail unless `create` is overridden or a service handles them.
- DRF returns 200 for not-found objects filtered out by permissions unless you raise. Decide between 403 and 404 deliberately.
- Schema generation fails on untyped `SerializerMethodField`; annotate return types or use `extend_schema_field`.

## Review checklist

- Is every queryset tenant- and permission-scoped?
- Do serializers validate and delegate writes?
- Is pagination bounded with a stable order?
- Are filters allowlisted?
- Does the schema build and match the endpoints?
