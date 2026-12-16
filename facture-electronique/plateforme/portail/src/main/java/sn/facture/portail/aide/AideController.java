package sn.facture.portail.aide;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;

/** Aide en ligne. Chaque écran porte un lien « Aide » vers le sujet qui le concerne. */
@Controller
public class AideController {

    /** Sujets livrés au Sprint 1, dans l'ordre du sommaire. */
    public static final Map<String, String> SUJETS = new LinkedHashMap<>();

    static {
        SUJETS.put("connexion", "Se connecter");
        SUJETS.put("accueil", "L'écran d'accueil et ses tuiles");
        SUJETS.put("sante", "Lire l'écran Santé");
        SUJETS.put("securite", "Traiter une proposition de l'agent Cyber");
        SUJETS.put("incidents", "Alertes, SMS d'astreinte et comptes rendus");
        SUJETS.put("agents", "Ce que font les agents IA");
    }

    @GetMapping("/aide")
    public String sommaire(Model model) {
        model.addAttribute("sujets", SUJETS);
        model.addAttribute("pageAide", "sommaire");
        return "aide/sommaire";
    }

    @GetMapping("/aide/{sujet}")
    public String sujet(@PathVariable String sujet, Model model) {
        if ("sommaire".equals(sujet)) {
            return "redirect:/aide";
        }
        if (!SUJETS.containsKey(sujet)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Sujet d'aide inconnu");
        }
        model.addAttribute("sujets", SUJETS);
        model.addAttribute("sujet", sujet);
        model.addAttribute("titre", SUJETS.get(sujet));
        model.addAttribute("pageAide", sujet);
        return "aide/" + sujet;
    }
}
