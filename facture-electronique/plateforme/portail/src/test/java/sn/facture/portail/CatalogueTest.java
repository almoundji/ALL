package sn.facture.portail;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.EnumSet;
import java.util.List;
import org.junit.jupiter.api.Test;
import sn.facture.portail.accueil.Catalogue;
import sn.facture.portail.accueil.Groupe;
import sn.facture.portail.accueil.Tuile;
import sn.facture.portail.contribuable.Contribuable;
import sn.facture.portail.securite.Espace;
import sn.facture.portail.securite.Role;
import sn.facture.portail.securite.UtilisateurConnecte;

class CatalogueTest {

    private final Catalogue catalogue = new Catalogue();

    @Test
    void unePersonneADeuxRolesVoitDeuxGroupesDansLOrdre() {
        var u = new UtilisateurConnecte("s", "id", "Nom", null, null, EnumSet.of(Role.SUPERVISEUR, Role.AGENT_DGID));
        List<Groupe> g = catalogue.pour(u, null);
        assertThat(g).extracting(Groupe::espace).containsExactly(Espace.DGID, Espace.SUPERVISION);
    }

    @Test
    void auSprint1seulesLesTuilesLivreesSontActives() {
        var u = new UtilisateurConnecte("s", "id", "Nom", "005123456", null, EnumSet.of(Role.ENTREPRISE_ADMIN));
        var c = new Contribuable("005123456", "Bâtiments Ndiaye SARL", "DGE", "ACTIF");
        List<Tuile> t = catalogue.pour(u, c).get(0).tuiles();
        assertThat(t).filteredOn(Tuile::disponible).extracting(Tuile::id).containsExactly("aide-entreprise");
        assertThat(t).extracting(Tuile::sprint).containsExactly(2, 4, 4, 5, 7, 1);
    }

    @Test
    void rolesInconnusIgnores() {
        assertThat(Role.lire("offline_access")).isEmpty();
        assertThat(Role.lire("ROLE_EXPLOITANT")).contains(Role.EXPLOITANT);
        assertThat(Role.lire(null)).isEmpty();
    }
}
