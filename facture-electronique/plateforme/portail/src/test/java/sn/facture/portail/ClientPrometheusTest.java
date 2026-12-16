package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sn.facture.portail.supervision.ClientPrometheus;

/** Lecture des réponses de l'API de Prometheus, avec un faux serveur. */
class ClientPrometheusTest {

    private HttpServer serveur;
    private ClientPrometheus client;
    private String derniereRequete;

    @BeforeEach
    void demarrer() throws Exception {
        serveur = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        serveur.createContext("/api/v1/query", ech -> {
            String q = URLDecoder.decode(ech.getRequestURI().getRawQuery().substring(6), StandardCharsets.UTF_8);
            derniereRequete = q;
            String corps = switch (q) {
                case "up" -> """
                        {"status":"success","data":{"resultType":"vector","result":[
                          {"metric":{"job":"portail"},"value":[1765880000,"1"]},
                          {"metric":{"job":"keycloak"},"value":[1765880000,"0"]}]}}""";
                case "vide" -> "{\"status\":\"success\",\"data\":{\"resultType\":\"vector\",\"result\":[]}}";
                case "nan" -> "{\"status\":\"success\",\"data\":{\"resultType\":\"vector\",\"result\":[{\"metric\":{},\"value\":[1,\"NaN\"]}]}}";
                default -> "{\"status\":\"success\",\"data\":{\"resultType\":\"vector\",\"result\":[{\"metric\":{},\"value\":[1,\"0.231\"]}]}}";
            };
            byte[] b = corps.getBytes(StandardCharsets.UTF_8);
            ech.getResponseHeaders().add("Content-Type", "application/json");
            ech.sendResponseHeaders(200, b.length);
            ech.getResponseBody().write(b);
            ech.close();
        });
        serveur.start();
        client = new ClientPrometheus(new PlateformeProprietes(null,
                "http://127.0.0.1:" + serveur.getAddress().getPort(), null, null, "x"));
    }

    @AfterEach
    void arreter() {
        serveur.stop(0);
    }

    @Test
    void valeursParService() {
        assertThat(client.parService("up")).hasValueSatisfying(m -> {
            assertThat(m).containsEntry("portail", 1.0).containsEntry("keycloak", 0.0);
        });
    }

    @Test
    void valeurSimpleEtCasLimites() {
        assertThat(client.valeur("histogram_quantile(0.95, x{job=\"portail\"})")).contains(0.231);
        assertThat(derniereRequete).isEqualTo("histogram_quantile(0.95, x{job=\"portail\"})");
        assertThat(client.valeur("vide")).isEmpty();
        assertThat(client.valeur("nan")).isEmpty();
        assertThat(client.joignable()).isTrue();
    }

    @Test
    void prometheusInjoignable() {
        ClientPrometheus absent = new ClientPrometheus(new PlateformeProprietes(null, "http://127.0.0.1:9", null, null, "x"));
        assertThat(absent.parService("up")).isEmpty();
        assertThat(absent.joignable()).isFalse();
    }
}
