# Low-Code Application Builder Platform

This repository contains a Spring Boot 3 modular monolith and React/TypeScript frontend.

## Prerequisites

- Java 21
- Maven 3.9+
- Node 20.19+ (Node 20.13 works for the foundation build)
- PostgreSQL 16, or Docker Desktop for Compose

## Local Setup

1. Copy `.env.example` to `.env` and replace secrets.
2. Start PostgreSQL: `docker compose up postgres`
3. Start the backend with the default file-based H2 database:
   `set JAVA_HOME=C:\tools\jdk21\jdk-21.0.13.1+2`
   `mvn -s backend/.mvn/maven-settings.xml -f backend/pom.xml spring-boot:run`
4. Start the frontend: `cd frontend && npm install && npm run dev`

PostgreSQL defaults are `lowcode_platform`, `lowcode`, and `lowcode`.
The H2 database file is stored under `backend/data/lowcode-platform.mv.db`.
To switch to PostgreSQL locally, set `SPRING_PROFILES_ACTIVE=postgres` and provide `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD`.

## Documentation

- `architecture.md`
- `database-design.md`
- `api-specification.md`
- `implementation-plan.md`

OpenAPI is available at `http://localhost:8080/swagger-ui.html` and the frontend at `http://localhost:5173`.

## Running

**Separate dev servers** (hot reload): `cd backend; mvn spring-boot:run` and `cd frontend; npm run dev` (UI on :5173, API on :8080).

**Single service**: `.\build-all.ps1` builds the frontend, bundles it into the backend jar; then run `cd backend; java -jar target\lowcode-platform-0.1.0-SNAPSHOT.jar` and open http://localhost:8080 (run from `backend` so the relative H2 file path `./data` is the same as in dev).
