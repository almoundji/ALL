package sn.facture.portail.securite;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import sn.facture.portail.audit.JournalAudit;
import sn.facture.portail.contribuable.Utilisateurs;

/**
 * Chaque connexion, réussie ou non, est comptée pour la supervision et inscrite au journal d'audit.
 * La première connexion d'une personne crée sa fiche dans ref.utilisateur.
 */
@Component
public class GestionnaireConnexion implements AuthenticationSuccessHandler, AuthenticationFailureHandler {

    private static final Logger LOG = LoggerFactory.getLogger(GestionnaireConnexion.class);

    private final JournalAudit journal;
    private final Utilisateurs utilisateurs;
    private final MeterRegistry mesures;

    public GestionnaireConnexion(JournalAudit journal, Utilisateurs utilisateurs, MeterRegistry mesures) {
        this.journal = journal;
        this.utilisateurs = utilisateurs;
        this.mesures = mesures;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest requete, HttpServletResponse reponse, Authentication auth)
            throws IOException {
        UtilisateurConnecte u = UtilisateurConnecte.depuis(auth);
        String porte = auth instanceof OAuth2AuthenticationToken t ? t.getAuthorizedClientRegistrationId() : "inconnue";
        compter(porte, "succes");
        journal.enregistrer(u.identifiant(), "CONNEXION", "session", u.sujet(), requete.getRemoteAddr(),
                Map.of("porte", porte, "roles", u.roles().toString(), "ninea", u.ninea() == null ? "" : u.ninea()));
        try {
            utilisateurs.enregistrerPremiereConnexion(u);
        } catch (RuntimeException e) {
            // Un NINEA inconnu ne doit pas empêcher d'afficher le motif du refus à la personne.
            LOG.warn("Fiche utilisateur non créée pour {} : {}", u.identifiant(), e.getMessage());
        }
        reponse.sendRedirect(requete.getContextPath() + "/accueil");
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest requete, HttpServletResponse reponse,
                                        AuthenticationException e) throws IOException {
        String code = e instanceof OAuth2AuthenticationException o ? o.getError().getErrorCode() : e.getClass().getSimpleName();
        compter("inconnue", "echec");
        journal.enregistrer("inconnu", "CONNEXION_ECHOUEE", "session", null, requete.getRemoteAddr(),
                Map.of("motif", code));
        reponse.sendRedirect(requete.getContextPath() + "/?erreur=connexion");
    }

    public void deconnexion(Authentication auth, HttpServletRequest requete) {
        UtilisateurConnecte u = UtilisateurConnecte.depuis(auth);
        journal.enregistrer(u.identifiant(), "DECONNEXION", "session", u.sujet(), requete.getRemoteAddr(), Map.of());
    }

    private void compter(String porte, String resultat) {
        Counter.builder("portail.connexions")
                .description("Connexions au portail, par porte d'entrée et résultat")
                .tag("porte", porte).tag("resultat", resultat)
                .register(mesures).increment();
    }
}
