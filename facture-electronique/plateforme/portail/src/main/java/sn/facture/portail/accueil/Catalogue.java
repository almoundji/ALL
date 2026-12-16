package sn.facture.portail.accueil;

import static sn.facture.portail.securite.Role.AGENT_DGID;
import static sn.facture.portail.securite.Role.CHEF_BRIGADE_DGID;
import static sn.facture.portail.securite.Role.ENTREPRISE_ADMIN;
import static sn.facture.portail.securite.Role.ENTREPRISE_COMPTABLE;
import static sn.facture.portail.securite.Role.ENTREPRISE_LECTEUR;
import static sn.facture.portail.securite.Role.EXPLOITANT;
import static sn.facture.portail.securite.Role.SUPERVISEUR;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;
import sn.facture.portail.contribuable.Contribuable;
import sn.facture.portail.securite.Espace;
import sn.facture.portail.securite.Role;
import sn.facture.portail.securite.UtilisateurConnecte;

/**
 * Quelles tuiles voit chaque rôle. Les sprints suivent le planning Scrum v2 :
 * une tuile apparaît dès le Sprint 1 pour que chacun voie ce qui arrive, et s'active au sprint qui livre l'écran.
 */
@Component
public class Catalogue {

    /** Dernier sprint livré. */
    public static final int SPRINT_LIVRE = 1;

    private record Entree(Espace espace, Set<Role> roles, Tuile tuile) {
    }

    private static final Set<Role> TOUTE_ENTREPRISE = EnumSet.of(ENTREPRISE_ADMIN, ENTREPRISE_COMPTABLE, ENTREPRISE_LECTEUR);
    private static final Set<Role> GESTION_ENTREPRISE = EnumSet.of(ENTREPRISE_ADMIN, ENTREPRISE_COMPTABLE);
    private static final Set<Role> TOUTE_DGID = EnumSet.of(AGENT_DGID, CHEF_BRIGADE_DGID);
    private static final Set<Role> TOUTE_SUPERVISION = EnumSet.of(SUPERVISEUR, EXPLOITANT);

    private static final List<Entree> ENTREES = List.of(
        // Interface entreprise
        new Entree(Espace.ENTREPRISE, GESTION_ENTREPRISE,
            new Tuile("emettre", "Émettre une facture", "Saisir une facture, la TVA se calcule seule", "emettre",
                "/entreprise/emettre", 2, false, null)),
        new Entree(Espace.ENTREPRISE, TOUTE_ENTREPRISE,
            new Tuile("mes-factures", "Mes factures", "Factures émises et reçues", "liste",
                "/entreprise/factures", 4, false, null)),
        new Entree(Espace.ENTREPRISE, GESTION_ENTREPRISE,
            new Tuile("a-valider", "À valider", "Factures reçues à accepter ou contester", "valider",
                "/entreprise/a-valider", 4, false, null)),
        new Entree(Espace.ENTREPRISE, GESTION_ENTREPRISE,
            new Tuile("declaration", "Déclaration de TVA", "Déclaration du mois pré-remplie, déposée dans SENTAX",
                "declaration", "/entreprise/declaration", 5, false, null)),
        new Entree(Espace.ENTREPRISE, EnumSet.of(ENTREPRISE_ADMIN),
            new Tuile("credit-tva", "Crédit de TVA", "Demander et suivre un remboursement", "credit",
                "/entreprise/credit-tva", 7, false, null)),
        new Entree(Espace.ENTREPRISE, TOUTE_ENTREPRISE,
            new Tuile("aide-entreprise", "Aide", "Guides pas à pas", "aide", "/aide", 1, false, null)),

        // Interface DGID
        new Entree(Espace.DGID, TOUTE_DGID,
            new Tuile("tableau-de-bord", "Tableau de bord", "TVA facturée en temps réel, rejets, remboursements",
                "tableau", "/dgid/tableau-de-bord", 6, false, null)),
        new Entree(Espace.DGID, TOUTE_DGID,
            new Tuile("factures-dgid", "Factures", "Toutes les factures par secteur, montant, statut", "liste",
                "/dgid/factures", 4, false, null)),
        new Entree(Espace.DGID, TOUTE_DGID,
            new Tuile("contribuables", "Contribuables", "TVA facturée et déclarée, écart, alertes", "contribuable",
                "/dgid/contribuables", 5, false, null)),
        new Entree(Espace.DGID, TOUTE_DGID,
            new Tuile("alertes", "Alertes", "Alertes de fraude à traiter", "alerte", "/dgid/alertes", 8, false, null)),
        new Entree(Espace.DGID, EnumSet.of(CHEF_BRIGADE_DGID),
            new Tuile("remboursements", "Remboursements", "Demandes de crédit de TVA à décider", "credit",
                "/dgid/remboursements", 7, false, null)),
        new Entree(Espace.DGID, TOUTE_DGID,
            new Tuile("aide-dgid", "Aide", "Guides pour les agents", "aide", "/aide", 1, false, null)),

        // Console de supervision
        new Entree(Espace.SUPERVISION, TOUTE_SUPERVISION,
            new Tuile("sante", "Santé", "Disponibilité et temps de réponse", "sante", "/supervision/sante", 1, false, null)),
        new Entree(Espace.SUPERVISION, TOUTE_SUPERVISION,
            new Tuile("securite", "Sécurité", "Propositions de l'agent Cyber, journal d'audit", "securite",
                "/supervision/securite", 1, false, null)),
        new Entree(Espace.SUPERVISION, TOUTE_SUPERVISION,
            new Tuile("incidents", "Incidents", "Alertes, SMS d'astreinte, comptes rendus", "incident",
                "/supervision/incidents", 1, false, null)),
        new Entree(Espace.SUPERVISION, TOUTE_SUPERVISION,
            new Tuile("agents", "Agents IA", "État des agents Cyber et DevOps", "agent", "/supervision/agents", 1,
                false, null)),
        new Entree(Espace.SUPERVISION, TOUTE_SUPERVISION,
            new Tuile("echanges-sentax", "Échanges SENTAX", "File d'attente vers SENTAX", "echange",
                "/supervision/sentax", 6, false, null))
    );

    /** Les groupes de tuiles d'une personne, dans l'ordre entreprise, DGID, supervision. */
    public List<Groupe> pour(UtilisateurConnecte u, Contribuable entreprise) {
        List<Groupe> groupes = new ArrayList<>();
        for (Espace espace : Espace.values()) {
            List<Tuile> tuiles = new ArrayList<>();
            for (Entree e : ENTREES) {
                if (e.espace() == espace && e.roles().stream().anyMatch(u::a)) {
                    Tuile t = e.tuile();
                    if (espace == Espace.ENTREPRISE && entreprise != null && entreprise.suspendu()
                            && t.id().equals("emettre")) {
                        t = t.bloquer("Compte suspendu par la DGID : émission impossible");
                    }
                    tuiles.add(t);
                }
            }
            if (!tuiles.isEmpty()) {
                String titre = espace == Espace.ENTREPRISE && entreprise != null
                        ? entreprise.raisonSociale() : espace.libelle();
                groupes.add(new Groupe(espace, titre, tuiles));
            }
        }
        return groupes;
    }
}
