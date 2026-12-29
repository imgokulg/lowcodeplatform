# Architecture

## System Shape

The platform is a modular monolith built with Spring Boot 3 and React. The backend exposes versioned REST APIs and owns authorization, validation, formula evaluation, and dynamic reporting. The frontend contains only presentation and local interaction state; it does not make authorization or formula decisions.

## Backend Structure

```text
backend/
  pom.xml
  src/main/java/com/platform/
    auth/
      controller/
      service/
      security/
      dto/
    user/
    workspace/
    application/
    form/
    formula/
    record/
    report/
    dashboard/
    permission/
    audit/
    common/
      exception/
      validation/
      dto/
    config/
  src/main/resources/
    application.yml
    db/migration/
  src/test/
```

Package-by-feature is preferred. Controllers translate HTTP requests, services enforce transactions and business rules, repositories perform persistence, and domain classes contain schema/formula/report invariants. JPA entities are not exposed as REST DTOs.

## Frontend Structure

```text
frontend/
  src/
    app/
      router/
      providers/
    components/
      ui/
      layout/
    features/
      auth/
      applications/
      forms/
      records/
      reports/
      dashboards/
      users/
    lib/
      api/
      auth/
      validation/
    types/
  public/
```

React feature modules own their routes and components. Shared API clients, Zod schemas, and reusable design components live in `lib` and `components`. TanStack Query owns server state and TanStack Table owns report table state.

## Authentication and Authorization

Local administrator bootstrap uses environment-configured `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`, and optional `BOOTSTRAP_ADMIN_EMAIL`. The password is hashed with BCrypt or Argon2 and the bootstrap account is created only if no matching local account exists. Google and Microsoft remain optional OAuth2 providers.

Browser authentication uses HTTP-only, secure, SameSite cookies with CSRF protection and server-side session management. OAuth provider accounts are linked by verified email where safe and otherwise create a distinct account requiring administrator review. Platform roles and application permissions are checked in services before every protected operation.

## Formula Engine

Formulas use a hand-written tokenizer and Pratt/parser-style AST or a restricted expression library with no reflection or arbitrary calls. The grammar is limited to arithmetic, comparisons, equality, logical operators, parentheses, field references, and an allowlist of functions.

The parser returns typed AST nodes and validates:

- expression syntax and complexity
- return type
- field identifier existence
- function argument and return types
- circular dependencies
- dependency order

Backend evaluation is authoritative. It resolves dependencies topologically, evaluates formula fields in dependency order, stores calculated values in the record payload, and rejects invalid expressions. `/NOW/` and `/TODAY/` values are evaluated at request time; formula result recalculation is explicit and batched when schemas change.

## Dynamic Forms

Published form definitions are immutable snapshots. `form_versions` stores the JSONB schema, and `form_fields` preserves relational field metadata for constraints and reporting. Existing records retain their original `form_version`; validation and report compatibility rules apply only to fields still present in that version. A schema change always creates a new published version.

The frontend builds a Zod schema and default values from the published JSON schema, while the backend independently reconstructs and validates it. Formula values are never accepted from clients as authoritative.

## Reporting

Report definitions contain field identifiers, columns, filters, sorting, aggregations, and pagination settings. The backend validates every field and operator against the published form schema and builds a PostgreSQL parameterized query. JSONB fields are extracted and cast only through allowlisted field types.

## Data and Transactions

PostgreSQL JSONB stores dynamic payloads and schema definitions. JPA transactions cover command operations. Optimistic locking is implemented with entity versions. Unique dynamic fields are enforced by application transaction checks plus database-backed generated unique constraints or, for concurrent arbitrary payload uniqueness, advisory locking plus a JSONB expression index strategy documented in database migrations.

## Audit and Observability

Audit records capture actor, action, resource type, resource ID, timestamp, and non-sensitive metadata. Spring Actuator health endpoints and structured application logs are enabled. Request IDs are propagated for debugging.

## Security Risks and Controls

- SQL injection: allowlisted operators, identifiers, JSONB casts, and named/positional parameters only.
- Formula execution: no eval, reflection, arbitrary object access, or method invocation.
- Authorization: deny-by-default service checks for application, form, record, and report resources.
- Session attacks: HTTP-only secure cookies, CSRF, session expiration, and rotation on login.
- Secrets: environment variables and `.env` excluded from source control.
- XSS: React escaping, strict CSP, validated URL fields, and no raw HTML rendering.
- Payload abuse: request limits, formula complexity limits, result limits, and report timeout limits.
- N+1 queries: explicit repository projections and fetch plans.

## Major Tradeoffs

The shared `records` table avoids a table per form. It is fast for metadata and flexible for payloads, but JSONB queries require careful indexes and field-type casting. A modular monolith is the default until load or team boundaries justify extraction. Session authentication is preferred for browser use, with OAuth2 kept extensible and JWT explicitly deferred.
