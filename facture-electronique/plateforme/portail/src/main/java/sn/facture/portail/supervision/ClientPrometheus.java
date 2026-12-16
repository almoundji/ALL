package sn.facture.portail.supervision;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import sn.facture.portail.PlateformeProprietes;

/** Lit les mesures dans Prometheus par son API de requête. */
@Component
public class ClientPrometheus {

    private static final Logger LOG = LoggerFactory.getLogger(ClientPrometheus.class);
    private final RestClient client;

    public ClientPrometheus(PlateformeProprietes p) {
        this.client = ClientsHttp.vers(p.prometheusUrl());
    }

    /** Une valeur par service (étiquette job), ou vide si Prometheus ne répond pas. */
    public Optional<Map<String, Double>> parService(String promql) {
        return requete(promql).map(resultats -> {
            Map<String, Double> m = new TreeMap<>();
            for (JsonNode r : resultats) {
                m.put(r.path("metric").path("job").asText("?"), nombre(r));
            }
            return m;
        });
    }

    /** La première valeur du résultat ; vide si Prometheus ne répond pas ou s'il n'y a pas de donnée. */
    public Optional<Double> valeur(String promql) {
        return requete(promql).flatMap(r -> r.isEmpty() ? Optional.empty() : Optional.of(nombre(r.get(0))))
                .filter(v -> !v.isNaN());
    }

    public boolean joignable() {
        return requete("vector(1)").isPresent();
    }

    private Optional<JsonNode> requete(String promql) {
        try {
            JsonNode corps = client.get().uri(u -> u.path("/api/v1/query").queryParam("query", "{q}").build(promql))
                    .retrieve().body(JsonNode.class);
            if (corps == null || !"success".equals(corps.path("status").asText())) {
                return Optional.empty();
            }
            return Optional.of(corps.path("data").path("result"));
        } catch (RuntimeException e) {
            LOG.debug("Prometheus injoignable : {}", e.toString());
            return Optional.empty();
        }
    }

    private static double nombre(JsonNode resultat) {
        String v = resultat.path("value").path(1).asText("NaN");
        try {
            return Double.parseDouble(v);
        } catch (NumberFormatException e) {
            return Double.NaN;
        }
    }
}
