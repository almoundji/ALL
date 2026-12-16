package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrlPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static sn.facture.portail.Comptes.agent;
import static sn.facture.portail.Comptes.entreprise;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import sn.facture.portail.securite.Role;

/** User stories du Sprint 1 : « je me connecte et je vois mes tuiles ». */
@SpringBootTest
@AutoConfigureMockMvc
@Import(BaseDeTest.class)
@ActiveProfiles({"dev", "test"})
class ConnexionEtAccueilTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate jdbc;

    @Test
    @DisplayName("La page publique propose les deux portes d'entrée et annonce le prototype non officiel")
    void pagePublique() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("/oauth2/authorization/entreprise"),
                        containsString("/oauth2/authorization/dgid"),
                        containsString("Prototype non officiel"),
                        containsString("noindex"))));
    }

    @Test
    @DisplayName("Sans session, l'écran d'accueil renvoie vers la page de connexion")
    void accueilSansSession() throws Exception {
        mvc.perform(get("/accueil")).andExpect(status().is3xxRedirection()).andExpect(redirectedUrlPattern("**/"));
    }

    @Test
    @DisplayName("Entreprise : la connexion part directement vers SENTAX (kc_idp_hint=sentax)")
    void entreeEntrepriseVersSentax() throws Exception {
        String lieu = mvc.perform(get("/oauth2/authorization/entreprise")).andExpect(status().is3xxRedirection())
                .andReturn().getResponse().getHeader("Location");
        assertThat(lieu).startsWith("http://localhost:8081/realms/facture/protocol/openid-connect/auth")
                .contains("kc_idp_hint=sentax").contains("client_id=portail").contains("scope=openid");
    }

    @Test
    @DisplayName("DGID : la connexion passe par le compte professionnel, sans renvoi vers SENTAX")
    void entreeDgid() throws Exception {
        String lieu = mvc.perform(get("/oauth2/authorization/dgid")).andExpect(status().is3xxRedirection())
                .andReturn().getResponse().getHeader("Location");
        assertThat(lieu).contains("/realms/facture/").doesNotContain("kc_idp_hint");
    }

    @Test
    @DisplayName("Administrateur d'entreprise : six tuiles, Aide active, les autres annoncées avec leur sprint")
    void tuilesAdministrateurEntreprise() throws Exception {
        mvc.perform(get("/accueil").with(entreprise(Comptes.BATIMENTS_NDIAYE, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("Bâtiments Ndiaye SARL"),
                        containsString("NINEA 005123456"),
                        containsString("id=\"tuile-emettre\""),
                        containsString("Sprint 2"),
                        containsString("id=\"tuile-credit-tva\""),
                        containsString("<a class=\"tuile\" id=\"tuile-aide-entreprise\" href=\"/aide\""),
                        not(containsString("tuile-tableau-de-bord")),
                        not(containsString("tuile-sante")))));
    }

    @Test
    @DisplayName("Lecteur d'entreprise : ni émission, ni validation, ni crédit de TVA")
    void tuilesLecteur() throws Exception {
        mvc.perform(get("/accueil").with(entreprise(Comptes.BATIMENTS_NDIAYE, Role.ENTREPRISE_LECTEUR)))
                .andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("tuile-mes-factures"),
                        not(containsString("tuile-emettre")),
                        not(containsString("tuile-a-valider")),
                        not(containsString("tuile-credit-tva")))));
    }

    @Test
    @DisplayName("Entreprise suspendue : bandeau d'avertissement et tuile Émettre bloquée")
    void entrepriseSuspendue() throws Exception {
        mvc.perform(get("/accueil").with(entreprise(Comptes.DIAMANT_SUSPENDU, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("Votre entreprise est suspendue"),
                        containsString("Compte suspendu par la DGID : émission impossible"))));
    }

    @Test
    @DisplayName("NINEA absent du répertoire : accès refusé, motif affiché, tentative au journal d'audit")
    void nineaInconnu() throws Exception {
        long avant = refus();
        mvc.perform(get("/accueil").with(entreprise(Comptes.NINEA_INCONNU, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("ne figure pas au répertoire")));
        assertThat(refus()).isEqualTo(avant + 1);
    }

    @Test
    @DisplayName("Entreprise radiée : accès refusé")
    void entrepriseRadiee() throws Exception {
        mvc.perform(get("/accueil").with(entreprise(Comptes.SOCIETE_RADIEE, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("est radiée")));
    }

    @Test
    @DisplayName("Agent DGID : tuiles DGID, sans remboursements ni supervision")
    void tuilesAgentDgid() throws Exception {
        mvc.perform(get("/accueil").with(agent(Role.AGENT_DGID)))
                .andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("tuile-tableau-de-bord"),
                        containsString("tuile-contribuables"),
                        containsString("tuile-alertes"),
                        not(containsString("tuile-remboursements")),
                        not(containsString("tuile-emettre")),
                        not(containsString("tuile-sante")))));
    }

    @Test
    @DisplayName("Chef de brigade : en plus, la tuile Remboursements")
    void tuilesChefBrigade() throws Exception {
        mvc.perform(get("/accueil").with(agent(Role.CHEF_BRIGADE_DGID)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("tuile-remboursements")));
    }

    @Test
    @DisplayName("Superviseur : console de supervision, quatre écrans actifs dès le Sprint 1")
    void tuilesSuperviseur() throws Exception {
        mvc.perform(get("/accueil").with(agent(Role.SUPERVISEUR)))
                .andExpect(status().isOk())
                .andExpect(content().string(allOf(
                        containsString("<a class=\"tuile\" id=\"tuile-sante\""),
                        containsString("<a class=\"tuile\" id=\"tuile-securite\""),
                        containsString("<a class=\"tuile\" id=\"tuile-incidents\""),
                        containsString("<a class=\"tuile\" id=\"tuile-agents\""),
                        containsString("id=\"tuile-echanges-sentax\""))));
    }

    @Test
    @DisplayName("Une entreprise ou un agent DGID ne peut pas ouvrir la console de supervision")
    void supervisionFermeeAuxAutres() throws Exception {
        mvc.perform(get("/supervision/sante").with(entreprise(Comptes.BATIMENTS_NDIAYE, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/supervision/securite").with(agent(Role.AGENT_DGID)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/dgid/tableau-de-bord").with(entreprise(Comptes.BATIMENTS_NDIAYE, Role.ENTREPRISE_ADMIN)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("En-têtes de sécurité : politique de contenu et interdiction d'intégrer le portail dans un cadre")
    void entetesSecurite() throws Exception {
        mvc.perform(get("/")).andExpect(header().string("Content-Security-Policy", containsString("frame-ancestors 'none'")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    private long refus() {
        return jdbc.queryForObject("SELECT count(*) FROM audit.journal WHERE action = 'ACCES_REFUSE'", Long.class);
    }
}
