---
name: symfony-doctrine
description: Model and query Symfony data with Doctrine mappings, migrations, and controlled flush behavior. Use when mapping entities, writing DQL, or evolving database schema.
---

# Symfony Doctrine

## When to use this skill

Use this skill when adding an entity, changing relationships, writing queries, or shipping a migration.

## Rules

- Map entities with attributes and explicit types. Collections are initialized (`new ArrayCollection()`), never nullable arrays.
- Own the relationship on the side with the foreign key. Update both sides in a helper method; Doctrine does not do it for you.
- Flush once per unit of work. Batch large operations with periodic `flush()` and `clear()`; `clear()` detaches entities, so keep ids, not objects.
- Write DQL or the query builder for domain queries. Raw SQL is acceptable only when DQL cannot express the query, and must stay in a repository.
- Avoid eager loading by default. Use explicit joins or batch fetching for lists; lazy loads inside loops become N+1.
- Generate migrations with `doctrine:migrations:diff`, review the SQL, and adjust destructive steps. Expand/contract for production schema changes.
- Keep transaction boundaries at the command handler or service level, not inside repositories.

## Entity

```php
#[ORM\Entity(repositoryClass: OrderRepository::class)]
#[ORM\Table(name: 'orders')]
class Order
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::GUID)]
    private string $id;

    #[ORM\OneToMany(targetEntity: OrderLine::class, mappedBy: 'order', cascade: ['persist', 'remove'])]
    private Collection $lines;

    public function __construct(string $id)
    {
        $this->id = $id;
        $this->lines = new ArrayCollection();
    }

    public function addLine(OrderLine $line): void
    {
        $line->attachTo($this);
        $this->lines->add($line);
    }
}
```

## Query with joins

```php
public function findOpenWithLines(string $tenantId): array
{
    return $this->createQueryBuilder('o')
        ->addSelect('l')
        ->leftJoin('o.lines', 'l')
        ->andWhere('o.tenant = :tenant')
        ->andWhere('o.status = :status')
        ->setParameter('tenant', $tenantId)
        ->setParameter('status', 'open')
        ->orderBy('o.createdAt', 'DESC')
        ->getQuery()
        ->getResult();
}
```

## Migration review

```bash
php bin/console doctrine:migrations:diff
php bin/console doctrine:migrations:migrate --dry-run
php bin/console doctrine:migrations:migrate
```

## Gotchas

- `$em->clear()` detaches every entity, including those held elsewhere. Only clear inside controlled batch loops.
- Lazy loading in serializers serializes the whole graph and triggers hidden queries. Select and map explicitly.
- A migration diff that drops a column defaults to data loss; split it into expand, backfill, contract.
- `flush()` inside a loop is slow and partially commits. Flush in batches with a transaction around the unit.
- Doctrine collections are not arrays; passing them to type-hinted array code fails at runtime.

## Review checklist

- Are mappings explicit and collections initialized?
- Are both sides of relationships updated?
- Are list queries join-fetched to avoid N+1?
- Are migrations reviewed for destructive changes?
- Are transactions at the service boundary?
