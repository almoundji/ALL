package sn.facture.portail.accueil;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import sn.facture.portail.audit.JournalAudit;
import sn.facture.portail.contribuable.Contribuable;
import sn.facture.portail.contribuable.Contribuables;
import sn.facture.portail.securite.UtilisateurConnecte;

@Controller
public class AccueilController {

    private final Catalogue catalogue;
    private final Contribuables contribuables;
    private final JournalAudit journal;

    public AccueilController(Catalogue catalogue, Contribuables contribuables, JournalAudit journal) {
        this.catalogue = catalogue;
        this.contribuables = contribuables;
        this.journal = journal;
    }

    /** Page publique : choisir sa porte d'entrée. */
    @GetMapping("/")
    public String entree(Authentication auth, @RequestParam Optional<String> erreur, Model model) {
        if (auth != null && auth.isAuthenticated() && !(auth.getPrincipal() instanceof String)) {
            return "redirect:/accueil";
        }
        model.addAttribute("pageAide", "connexion");
        model.addAttribute("erreur", erreur.orElse(null));
        return "index";
    }

    /** Écran d'accueil à tuiles, selon les rôles de la personne. */
    @GetMapping("/accueil")
    public String accueil(Authentication auth, Model model, HttpServletRequest requete, HttpServletResponse reponse) {
        UtilisateurConnecte u = UtilisateurConnecte.depuis(auth);
        model.addAttribute("utilisateur", u);
        model.addAttribute("pageAide", "accueil");

        Contribuable entreprise = null;
        if (u.estEntreprise()) {
            Optional<Contribuable> c = contribuables.trouver(u.ninea());
            String motif = c.isEmpty() ? (u.ninea() == null ? "SENTAX n'a pas transmis de NINEA pour ce compte."
                    : "Le NINEA " + u.ninea() + " ne figure pas au répertoire de la DGID.")
                    : c.get().radie() ? "L'entreprise " + c.get().raisonSociale() + " est radiée du répertoire." : null;
            if (motif != null) {
                journal.enregistrer(u.identifiant(), "ACCES_REFUSE", "espace_entreprise", u.ninea(),
                        requete.getRemoteAddr(), Map.of("motif", motif));
                reponse.setStatus(HttpServletResponse.SC_FORBIDDEN);
                model.addAttribute("motif", motif);
                return "erreur/entreprise-refusee";
            }
            entreprise = c.get();
        }
        if (u.roles().isEmpty()) {
            reponse.setStatus(HttpServletResponse.SC_FORBIDDEN);
            model.addAttribute("motif", "Votre compte n'a encore aucun rôle sur la plateforme.");
            return "erreur/entreprise-refusee";
        }
        model.addAttribute("entreprise", entreprise);
        model.addAttribute("groupes", catalogue.pour(u, entreprise));
        model.addAttribute("sprint", Catalogue.SPRINT_LIVRE);
        return "accueil";
    }

    @GetMapping("/acces-refuse")
    public String accesRefuse(Model model, HttpServletResponse reponse) {
        reponse.setStatus(HttpServletResponse.SC_FORBIDDEN);
        model.addAttribute("pageAide", "accueil");
        model.addAttribute("motif", "Cet écran n'est pas ouvert à votre rôle.");
        return "erreur/entreprise-refusee";
    }
}
