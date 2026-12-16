package sn.facture.portail.supervision;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import sn.facture.portail.PlateformeProprietes;

/** Dialogue avec le service des agents IA (Cyber et DevOps). */
@Component
public class ClientAgents {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record EtatAgent(String nom, String mission, String statut,
                            @JsonProperty("derniere_analyse") String derniereAnalyse,
                            @JsonProperty("valide_par") String validePar,
                            Map<String, Object> compteurs) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Proposition(String id, String regle, String compte, String gravite, String constat,
                              @JsonProperty("action_proposee") String actionProposee, String statut,
                              @JsonProperty("cree_le") String creeLe,
                              @JsonProperty("decide_par") String decidePar,
                              @JsonProperty("decide_le") String decideLe) {
        public boolean aValider() {
            return "A_VALIDER".equals(statut);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Incident(String id, String alerte, String service, String gravite, String debut, String fin,
                           String statut, @JsonProperty("compte_rendu") String compteRendu) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Sms(String horodatage, String destinataire, String message, String statut) {
    }

    /** Réponse à une décision : acceptée, inconnue ou déjà prise. */
    public enum Issue { ENREGISTREE, INCONNUE, DEJA_DECIDEE, INJOIGNABLE }

    private final RestClient client;
    private final String jeton;

    public ClientAgents(PlateformeProprietes p) {
        this.client = ClientsHttp.vers(p.agentsUrl());
        this.jeton = p.jetonInterne();
    }

    public Optional<List<EtatAgent>> etat() {
        return lire("/etat", new ParameterizedTypeReference<Map<String, List<EtatAgent>>>() { })
                .map(m -> m.getOrDefault("agents", List.of()));
    }

    public Optional<List<Proposition>> propositions() {
        return lire("/propositions", new ParameterizedTypeReference<List<Proposition>>() { });
    }

    public Optional<List<Incident>> incidents() {
        return lire("/incidents", new ParameterizedTypeReference<List<Incident>>() { });
    }

    public Optional<List<Sms>> sms() {
        return lire("/sms", new ParameterizedTypeReference<List<Sms>>() { });
    }

    public Issue decider(String id, boolean valider, String par) {
        try {
            client.post().uri("/propositions/{id}/decision", id)
                    .header("X-Jeton-Interne", jeton)
                    .body(Map.of("decision", valider ? "VALIDEE" : "REFUSEE", "par", par))
                    .retrieve().toBodilessEntity();
            return Issue.ENREGISTREE;
        } catch (HttpClientErrorException.NotFound e) {
            return Issue.INCONNUE;
        } catch (HttpClientErrorException.Conflict e) {
            return Issue.DEJA_DECIDEE;
        } catch (RuntimeException e) {
            return Issue.INJOIGNABLE;
        }
    }

    private <T> Optional<T> lire(String chemin, ParameterizedTypeReference<T> type) {
        try {
            return Optional.ofNullable(client.get().uri(chemin).header("X-Jeton-Interne", jeton).retrieve().body(type));
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }
}
