package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static sn.facture.portail.Comptes.agent;
import static sn.facture.portail.Comptes.entreprise;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import sn.facture.portail.aide.AideController;
import sn.facture.portail.securite.Role;

/** User story du Sprint 1 : un lien « Aide » sur chaque écran, vers le guide de cet écran. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(BaseDeTest.class)
@ActiveProfiles({"dev", "test"})
class AideSurChaqueEcranTest {

    private static final Pattern LIEN_AIDE = Pattern.compile("<a id=\"lien-aide\" class=\"lien-aide\" href=\"([^\"]+)\">Aide</a>");

    @Autowired
    MockMvc mvc;

    static Stream<Arguments> ecrans() {
        RequestPostProcessor anonyme = r -> r;
        RequestPostProcessor admin = entreprise(Comptes.BATIMENTS_NDIAYE, Role.ENTREPRISE_ADMIN);
        RequestPostProcessor superviseur = agent(Role.SUPERVISEUR);
        return Stream.of(
                Arguments.of("/", anonyme, 200, "/aide/connexion"),
                Arguments.of("/accueil", admin, 200, "/aide/accueil"),
                Arguments.of("/accueil", agent(Role.AGENT_DGID), 200, "/aide/accueil"),
                Arguments.of("/accueil", entreprise(Comptes.NINEA_INCONNU, Role.ENTREPRISE_ADMIN), 403, "/aide/accueil"),
                Arguments.of("/supervision/sante", superviseur, 200, "/aide/sante"),
                Arguments.of("/supervision/securite", superviseur, 200, "/aide/securite"),
                Arguments.of("/supervision/incidents", superviseur, 200, "/aide/incidents"),
                Arguments.of("/supervision/agents", superviseur, 200, "/aide/agents"),
                Arguments.of("/aide", anonyme, 200, "/aide"),
                Arguments.of("/aide/connexion", anonyme, 200, "/aide/connexion"),
                Arguments.of("/aide/sante", admin, 200, "/aide/sante"),
                Arguments.of("/acces-refuse", admin, 403, "/aide/accueil"));
    }

    @ParameterizedTest(name = "{0} → {3}")
    @MethodSource("ecrans")
    void chaqueEcranALienAide(String ecran, RequestPostProcessor compte, int statut, String aideAttendue) throws Exception {
        String html = mvc.perform(get(ecran).with(compte)).andExpect(status().is(statut))
                .andReturn().getResponse().getContentAsString();
        Matcher m = LIEN_AIDE.matcher(html);
        assertThat(m.find()).as("lien Aide sur %s", ecran).isTrue();
        assertThat(m.group(1)).isEqualTo(aideAttendue);
    }

    @Test
    @DisplayName("Chaque sujet d'aide du sommaire s'ouvre, sans connexion")
    void tousLesSujetsSOuvrent() throws Exception {
        for (String sujet : AideController.SUJETS.keySet()) {
            mvc.perform(get("/aide/" + sujet)).andExpect(status().isOk());
        }
    }

    @Test
    @DisplayName("Un sujet inconnu répond 404")
    void sujetInconnu() throws Exception {
        mvc.perform(get("/aide/inconnu")).andExpect(status().isNotFound());
    }
}
