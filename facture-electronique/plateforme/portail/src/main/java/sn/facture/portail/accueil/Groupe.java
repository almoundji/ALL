package sn.facture.portail.accueil;

import java.util.List;
import sn.facture.portail.securite.Espace;

/** Un groupe de tuiles : un espace de la plateforme. */
public record Groupe(Espace espace, String titre, List<Tuile> tuiles) {
}
