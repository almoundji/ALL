package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.flash;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static sn.facture.portail.Comptes.agent;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sn.facture.portail.securite.Role;
import sn.facture.portail.supervision.ClientAgents;

/** Console de supervision : écrans, décision sur une proposition de l'agent Cyber, mesures exposées. */
@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
@Import(BaseDeTest.class)
@ActiveProfiles({"dev", "test"})
class SupervisionTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;
    @MockitoBean
    ClientAgents agents;

    private final ClientAgents.Proposition proposition = new ClientAgents.Proposition("P-1", "echecs_repetes",
            "compte.005123456", "haute", "7 échecs de connexion en 10 minutes", "Bloquer le compte", "A_VALIDER",
            "2026-12-16T10:00:00Z", null, null);

    @BeforeEach
    void agentsRepondent() {
        when(agents.propositions()).thenReturn(Optional.of(List.of(proposition)));
        when(agents.etat()).thenReturn(Optional.of(List.of(new ClientAgents.EtatAgent("agent-cyber",
                "Analyse les connexions", "actif", "2026-12-16T10:00:00Z", "Responsable sécurité",
                Map.of("evenements_lus", 12)))));
        when(agents.incidents()).thenReturn(Optional.of(List.of(new ClientAgents.Incident("INC-1", "ServiceIndisponible",
                "portail", "critique", "2026-12-16T09:00:00Z", null, "OUVERT", "# Incident INC-1"))));
        when(agents.sms()).thenReturn(Optional.of(List.of(new ClientAgents.Sms("2026-12-16T09:01:00Z",
                "+221770000000", "[CRITIQUE] portail indisponible", "SIMULE"))));
    }

    @Test
    @DisplayName("Santé : si Prometheus ne répond pas, l'écran s'affiche et le dit")
    void santeSansPrometheus() throws Exception {
        mvc.perform(get("/supervision/sante").with(agent(Role.EXPLOITANT))).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("Prometheus ne répond pas"),
                        containsString("Alertmanager ne répond pas"))));
    }

    @Test
    @DisplayName("Sécurité : le responsable sécurité voit les boutons de décision, l'exploitant non")
    void boutonsReservesAuResponsable() throws Exception {
        mvc.perform(get("/supervision/securite").with(agent(Role.SUPERVISEUR))).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("7 échecs de connexion"),
                        containsString(">Valider</button>"), containsString("Chaîne intacte"))));
        mvc.perform(get("/supervision/securite").with(agent(Role.EXPLOITANT))).andExpect(status().isOk())
                .andExpect(content().string(allOf(not(containsString(">Valider</button>")),
                        containsString("À valider par le responsable sécurité"))));
    }

    @Test
    @DisplayName("Un exploitant qui force la décision est refusé, sans appel à l'agent")
    void exploitantNePeutPasDecider() throws Exception {
        mvc.perform(post("/supervision/securite/propositions/P-1").param("decision", "valider")
                        .with(agent(Role.EXPLOITANT)).with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute("message", "Seul le responsable sécurité peut décider d'un blocage."));
        verify(agents, never()).decider(anyString(), anyBoolean(), anyString());
    }

    @Test
    @DisplayName("Le responsable sécurité valide : l'agent est appelé et la décision entre au journal")
    void responsableValide() throws Exception {
        when(agents.decider("P-1", true, "superviseur")).thenReturn(ClientAgents.Issue.ENREGISTREE);
        mvc.perform(post("/supervision/securite/propositions/P-1").param("decision", "valider")
                        .with(agent(Role.SUPERVISEUR)).with(csrf()))
                .andExpect(status().is3xxRedirection())
                .andExpect(flash().attribute("message", "Blocage validé : l'agent Cyber désactive le compte."));
        verify(agents).decider("P-1", true, "superviseur");
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM audit.journal WHERE action = 'DECISION' AND objet_id = 'P-1' AND acteur = 'superviseur'",
                Long.class)).isEqualTo(1);
    }

    @Test
    @DisplayName("Sans jeton CSRF, la décision est refusée")
    void decisionSansCsrf() throws Exception {
        mvc.perform(post("/supervision/securite/propositions/P-1").param("decision", "valider")
                .with(agent(Role.SUPERVISEUR))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Incidents et agents : brouillon de compte rendu, SMS d'astreinte, état des agents")
    void incidentsEtAgents() throws Exception {
        mvc.perform(get("/supervision/incidents").with(agent(Role.EXPLOITANT))).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("INC-1"), containsString("[CRITIQUE] portail indisponible"))));
        mvc.perform(get("/supervision/agents").with(agent(Role.EXPLOITANT))).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("agent-cyber"), containsString("evenements_lus"))));
    }

    @Test
    @DisplayName("Les mesures sont exposées à Prometheus : temps de réponse en histogramme")
    void mesuresExposees() throws Exception {
        mvc.perform(get("/"));
        mvc.perform(get("/actuator/prometheus")).andExpect(status().isOk())
                .andExpect(content().string(allOf(containsString("http_server_requests_seconds_bucket"),
                        containsString("application=\"portail\""))));
        mvc.perform(get("/actuator/health/liveness")).andExpect(status().isOk());
    }
}
