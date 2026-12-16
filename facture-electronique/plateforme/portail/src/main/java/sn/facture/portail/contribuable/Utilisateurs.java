package sn.facture.portail.contribuable;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import sn.facture.portail.securite.Role;
import sn.facture.portail.securite.UtilisateurConnecte;

/** Fiches des personnes qui se connectent, liées à leur identifiant OpenID Connect. */
@Repository
public class Utilisateurs {

    private final JdbcTemplate jdbc;

    public Utilisateurs(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Crée la fiche à la première connexion ; ne change rien ensuite. */
    public void enregistrerPremiereConnexion(UtilisateurConnecte u) {
        Role role = u.rolePrincipal().orElse(null);
        if (role == null) {
            return;
        }
        String ninea = u.estEntreprise() ? u.ninea() : null;
        if (u.estEntreprise() && ninea == null) {
            return;
        }
        jdbc.update("""
                INSERT INTO ref.utilisateur (sujet_sentax, ninea, role, nom)
                SELECT ?, ?::text, ?::ref.role_utilisateur, ?
                WHERE ?::text IS NULL OR EXISTS (SELECT 1 FROM ref.contribuable WHERE ninea = ?::text)
                ON CONFLICT (sujet_sentax) DO NOTHING""",
                u.sujet(), ninea, role.name(), u.nom(), ninea, ninea);
    }

    public long nombre() {
        Long n = jdbc.queryForObject("SELECT count(*) FROM ref.utilisateur", Long.class);
        return n == null ? 0 : n;
    }
}
