package sn.facture.portail.supervision;

import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import sn.facture.portail.audit.JournalAudit;
import sn.facture.portail.securite.Role;
import sn.facture.portail.securite.UtilisateurConnecte;

/** Console de supervision : santé, sécurité, incidents, agents IA. */
@Controller
@RequestMapping("/supervision")
public class SupervisionController {

    /** Objectif de disponibilité mensuelle du planning (indicateur suivi dès le Sprint 1). */
    public static final double OBJECTIF_DISPONIBILITE = 0.999;
    /** Objectif de temps de réponse des écrans, en secondes. */
    public static final double OBJECTIF_TEMPS_REPONSE = 1.0;

    public record LigneService(String service, Double etat, Double dispo24h, Double dispo30j) {
        public boolean enLigne() {
            return etat != null && etat >= 1;
        }

        public boolean sousObjectif() {
            return dispo30j != null && dispo30j < OBJECTIF_DISPONIBILITE;
        }
    }

    private final ClientPrometheus prometheus;
    private final ClientAlertmanager alertmanager;
    private final ClientAgents agents;
    private final JournalAudit journal;

    public SupervisionController(ClientPrometheus prometheus, ClientAlertmanager alertmanager, ClientAgents agents,
                                 JournalAudit journal) {
        this.prometheus = prometheus;
        this.alertmanager = alertmanager;
        this.agents = agents;
        this.journal = journal;
    }

    @GetMapping("/sante")
    public String sante(Authentication auth, Model model) {
        commun(auth, model, "sante");
        Optional<Map<String, Double>> etat = prometheus.parService("up");
        Map<String, Double> d24 = prometheus.parService("avg_over_time(up[24h])").orElse(Map.of());
        Map<String, Double> d30 = prometheus.parService("avg_over_time(up[30d])").orElse(Map.of());
        List<LigneService> lignes = etat.orElse(Map.of()).entrySet().stream()
                .map(e -> new LigneService(e.getKey(), e.getValue(), d24.get(e.getKey()), d30.get(e.getKey())))
                .toList();
        String filtre = "job=\"portail\",uri!~\"/actuator.*\"";
        Map<String, Optional<Double>> portail = new LinkedHashMap<>();
        portail.put("p95", prometheus.valeur("histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket{"
                + filtre + "}[5m])))"));
        portail.put("requetesParMinute", prometheus.valeur("sum(rate(http_server_requests_seconds_count{" + filtre
                + "}[5m])) * 60"));
        portail.put("partErreurs", prometheus.valeur("sum(rate(http_server_requests_seconds_count{" + filtre
                + ",status=~\"5..\"}[5m])) / sum(rate(http_server_requests_seconds_count{" + filtre + "}[5m]))"));
        model.addAttribute("prometheusJoignable", etat.isPresent());
        model.addAttribute("services", lignes);
        model.addAttribute("portail", portail);
        model.addAttribute("alertes", alertmanager.actives().orElse(null));
        model.addAttribute("objectifDisponibilite", OBJECTIF_DISPONIBILITE);
        model.addAttribute("objectifTempsReponse", OBJECTIF_TEMPS_REPONSE);
        return "supervision/sante";
    }

    @GetMapping("/securite")
    public String securite(Authentication auth, Model model) {
        commun(auth, model, "securite");
        model.addAttribute("propositions", agents.propositions().orElse(null));
        model.addAttribute("anomalies", journal.verifierChaine());
        model.addAttribute("nombreEntrees", journal.nombre());
        model.addAttribute("journal", journal.dernieres(15));
        return "supervision/securite";
    }

    /** Seul le responsable sécurité (rôle SUPERVISEUR) décide d'un blocage proposé par l'agent Cyber. */
    @PostMapping("/securite/propositions/{id}")
    public String decider(@PathVariable String id, @RequestParam String decision, Authentication auth,
                          HttpServletRequest requete, RedirectAttributes retour) {
        UtilisateurConnecte u = UtilisateurConnecte.depuis(auth);
        if (!u.a(Role.SUPERVISEUR)) {
            retour.addFlashAttribute("message", "Seul le responsable sécurité peut décider d'un blocage.");
            return "redirect:/supervision/securite";
        }
        boolean valider = "valider".equals(decision);
        ClientAgents.Issue issue = agents.decider(id, valider, u.identifiant());
        if (issue == ClientAgents.Issue.ENREGISTREE) {
            journal.enregistrer(u.identifiant(), "DECISION", "proposition_cyber", id, requete.getRemoteAddr(),
                    Map.of("decision", valider ? "VALIDEE" : "REFUSEE"));
        }
        retour.addFlashAttribute("message", switch (issue) {
            case ENREGISTREE -> valider ? "Blocage validé : l'agent Cyber désactive le compte." : "Proposition refusée.";
            case INCONNUE -> "Proposition introuvable.";
            case DEJA_DECIDEE -> "Cette proposition a déjà été décidée.";
            case INJOIGNABLE -> "Le service des agents ne répond pas. Réessayez dans un instant.";
        });
        return "redirect:/supervision/securite";
    }

    @GetMapping("/incidents")
    public String incidents(Authentication auth, Model model) {
        commun(auth, model, "incidents");
        model.addAttribute("alertes", alertmanager.actives().orElse(null));
        model.addAttribute("incidents", agents.incidents().orElse(null));
        model.addAttribute("sms", agents.sms().orElse(null));
        return "supervision/incidents";
    }

    @GetMapping("/agents")
    public String agents(Authentication auth, Model model) {
        commun(auth, model, "agents");
        model.addAttribute("agents", agents.etat().orElse(null));
        return "supervision/agents";
    }

    private void commun(Authentication auth, Model model, String page) {
        UtilisateurConnecte u = UtilisateurConnecte.depuis(auth);
        model.addAttribute("utilisateur", u);
        model.addAttribute("pageAide", page);
        model.addAttribute("responsableSecurite", u.a(Role.SUPERVISEUR));
    }
}
