# Stage 1: build the React frontend
FROM docker.io/library/node:22-alpine AS frontend
WORKDIR /fe
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: build the Spring Boot jar with the frontend bundled in
FROM docker.io/library/maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /be
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=frontend /fe/dist ./src/main/resources/static
RUN mvn -q -B -DskipTests package && cp target/lowcode-platform-*.jar /app.jar

# Stage 3: runtime
FROM docker.io/library/eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /app.jar app.jar
RUN useradd -r -u 10001 app && mkdir -p /app/data && chown -R app /app
USER app
VOLUME /app/data
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
