package sn.facture.portail.supervision;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import sn.facture.portail.PlateformeProprietes;

/** Alertes en cours, lues dans Alertmanager. */
@Component
public class ClientAlertmanager {

    public record Alerte(String nom, String service, String gravite, String resume, String depuis) {
    }

    private final RestClient client;

    public ClientAlertmanager(PlateformeProprietes p) {
        this.client = ClientsHttp.vers(p.alertmanagerUrl());
    }

    public Optional<List<Alerte>> actives() {
        try {
            JsonNode liste = client.get().uri("/api/v2/alerts?active=true&silenced=false&inhibited=false")
                    .retrieve().body(JsonNode.class);
            List<Alerte> alertes = new ArrayList<>();
            if (liste != null) {
                for (JsonNode a : liste) {
                    alertes.add(new Alerte(a.path("labels").path("alertname").asText(),
                            a.path("labels").path("service").asText(a.path("labels").path("job").asText("")),
                            a.path("labels").path("gravite").asText(""),
                            a.path("annotations").path("resume").asText(""),
                            a.path("startsAt").asText("")));
                }
            }
            return Optional.of(alertes);
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }
}
