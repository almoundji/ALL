package sn.facture.portail;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Adresses des autres composants de la plateforme. */
@ConfigurationProperties("plateforme")
public record PlateformeProprietes(
        String keycloakPublic,
        String prometheusUrl,
        String alertmanagerUrl,
        String agentsUrl,
        String jetonInterne) {
}
