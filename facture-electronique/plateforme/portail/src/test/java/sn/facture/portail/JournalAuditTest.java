package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Instant;
import sn.facture.portail.audit.JournalAudit;
import sn.facture.portail.securite.GestionnaireConnexion;

/** Journal d'audit infalsifiable, première connexion, compteurs de connexion, entrée des agents. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(BaseDeTest.class)
@ActiveProfiles({"dev", "test"})
class JournalAuditTest {

    @Autowired
    JournalAudit journal;
    @Autowired
    GestionnaireConnexion gestionnaire;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TransactionTemplate transaction;
    @Autowired
    MeterRegistry mesures;
    @Autowired
    MockMvc mvc;

    @Test
    @DisplayName("Connexion réussie : journal, fiche utilisateur créée une seule fois, compteur, renvoi vers l'accueil")
    void connexionReussie() throws Exception {
        OidcIdToken jeton = new OidcIdToken("jeton", Instant.now(), Instant.now().plusSeconds(300), Map.of(
                "sub", "sentax-sujet-42", "preferred_username", "comptable.teranga", "name", "Fatou Sarr",
                "ninea", "004987321"));
        var personne = new DefaultOidcUser(List.of(new SimpleGrantedAuthority("ROLE_ENTREPRISE_COMPTABLE")), jeton);
        var auth = new OAuth2AuthenticationToken(personne, personne.getAuthorities(), "entreprise");

        for (int i = 0; i < 2; i++) {
            MockHttpServletResponse reponse = new MockHttpServletResponse();
            gestionnaire.onAuthenticationSuccess(requete(), reponse, auth);
            assertThat(reponse.getRedirectedUrl()).isEqualTo("/accueil");
        }

        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit.journal WHERE action = 'CONNEXION' AND acteur = ?",
                Long.class, "comptable.teranga")).isEqualTo(2);
        assertThat(jdbc.queryForMap("SELECT ninea, role::text AS role, nom FROM ref.utilisateur WHERE sujet_sentax = ?",
                "sentax-sujet-42")).containsEntry("ninea", "004987321").containsEntry("role", "ENTREPRISE_COMPTABLE")
                .containsEntry("nom", "Fatou Sarr");
        assertThat(mesures.get("portail.connexions").tags("porte", "entreprise", "resultat", "succes").counter().count())
                .isGreaterThanOrEqualTo(2.0);
    }

    @Test
    @DisplayName("Agent DGID : sa fiche est créée sans NINEA")
    void premiereConnexionAgentDgid() throws Exception {
        OidcIdToken jeton = new OidcIdToken("jeton", Instant.now(), Instant.now().plusSeconds(300), Map.of(
                "sub", "dgid-sujet-7", "preferred_username", "agent.controle", "name", "Mariama Sy"));
        var personne = new DefaultOidcUser(List.of(new SimpleGrantedAuthority("ROLE_AGENT_DGID")), jeton);
        gestionnaire.onAuthenticationSuccess(requete(), new MockHttpServletResponse(),
                new OAuth2AuthenticationToken(personne, personne.getAuthorities(), "dgid"));
        assertThat(jdbc.queryForMap("SELECT ninea, role::text AS role FROM ref.utilisateur WHERE sujet_sentax = ?",
                "dgid-sujet-7")).containsEntry("ninea", null).containsEntry("role", "AGENT_DGID");
    }

    @Test
    @DisplayName("Connexion échouée : inscrite au journal et comptée, renvoi vers la page publique avec un message")
    void connexionEchouee() throws Exception {
        MockHttpServletResponse reponse = new MockHttpServletResponse();
        gestionnaire.onAuthenticationFailure(requete(), reponse, new OAuth2AuthenticationException("access_denied"));
        assertThat(reponse.getRedirectedUrl()).isEqualTo("/?erreur=connexion");
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM audit.journal WHERE action = 'CONNEXION_ECHOUEE' AND details->>'motif' = 'access_denied'",
                Long.class)).isGreaterThanOrEqualTo(1);
    }

    @Test
    @DisplayName("La chaîne d'empreintes est intacte après plusieurs écritures, quel que soit le fuseau de la session")
    void chaineIntacte() {
        jdbc.execute("SET TIME ZONE 'Africa/Dakar'");
        journal.enregistrer("test", "CONSULTATION", "facture", "1", "10.0.0.1", Map.of("n", 1));
        jdbc.execute("SET TIME ZONE 'America/New_York'");
        journal.enregistrer("test", "CONSULTATION", "facture", "2", null, Map.of("n", 2));
        jdbc.execute("SET TIME ZONE 'UTC'");
        assertThat(journal.verifierChaine()).isEmpty();
    }

    @Test
    @DisplayName("Une ligne modifiée en contournant les protections est détectée")
    void falsificationDetectee() {
        journal.enregistrer("test", "DECISION", "remboursement", "R-1", null, Map.of("decision", "REJETEE"));
        transaction.executeWithoutResult(statut -> {
            jdbc.execute("SET LOCAL session_replication_role = replica");   // désactive les déclencheurs
            jdbc.update("UPDATE audit.journal SET details = '{\"decision\":\"APPROUVEE\"}' WHERE objet_id = 'R-1'");
            jdbc.execute("SET LOCAL session_replication_role = origin");
            List<JournalAudit.Anomalie> anomalies = journal.verifierChaine();
            assertThat(anomalies).extracting(JournalAudit.Anomalie::anomalie).contains("contenu modifié");
            statut.setRollbackOnly();
        });
        assertThat(journal.verifierChaine()).isEmpty();
    }

    @Test
    @DisplayName("Le journal refuse modification et suppression")
    void journalEnAjoutSeul() {
        journal.enregistrer("test", "CONSULTATION", "facture", "3", null, Map.of());
        assertThatThrownBy(() -> jdbc.update("UPDATE audit.journal SET acteur = 'autre' WHERE objet_id = '3'"))
                .hasMessageContaining("ajout seul");
        assertThatThrownBy(() -> jdbc.update("DELETE FROM audit.journal WHERE objet_id = '3'"))
                .hasMessageContaining("ajout seul");
    }

    @Test
    @DisplayName("Entrée des agents : jeton interne exigé, acteur « agent-… » exigé")
    void entreeDesAgents() throws Exception {
        String corps = "{\"acteur\":\"agent-cyber\",\"action\":\"PROPOSITION\",\"objet\":\"compte\",\"objetId\":\"x\",\"details\":{}}";
        mvc.perform(post("/interne/audit").contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/interne/audit").header("X-Jeton-Interne", "mauvais").contentType(MediaType.APPLICATION_JSON)
                .content(corps)).andExpect(status().isUnauthorized());
        mvc.perform(post("/interne/audit").header("X-Jeton-Interne", "jeton-de-test").contentType(MediaType.APPLICATION_JSON)
                .content(corps.replace("agent-cyber", "quelqu-un"))).andExpect(status().isBadRequest());
        mvc.perform(post("/interne/audit").header("X-Jeton-Interne", "jeton-de-test").contentType(MediaType.APPLICATION_JSON)
                .content(corps)).andExpect(status().isAccepted());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audit.journal WHERE acteur = 'agent-cyber'", Long.class))
                .isEqualTo(1);
    }

    @Test
    @DisplayName("Les partitions du mois en cours et des trois suivants existent")
    void partitionsPretes() {
        Set<String> tables = Set.copyOf(jdbc.queryForList(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'audit' AND tablename LIKE 'journal_%'", String.class));
        assertThat(tables).hasSizeGreaterThanOrEqualTo(4);
    }

    private static MockHttpServletRequest requete() {
        MockHttpServletRequest r = new MockHttpServletRequest();
        r.setRemoteAddr("192.0.2.10");
        return r;
    }
}
