# Le jar est construit avant (mvn package) : l'image ne contient que l'environnement d'exécution.
FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 portail
WORKDIR /app
COPY target/portail.jar /app/portail.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/portail.jar"]
