package sn.facture.portail.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Écrit dans audit.journal. La base chaîne chaque ligne à la précédente par empreinte SHA-256
 * et refuse toute modification ou suppression.
 */
@Repository
public class JournalAudit {

    public record Entree(long id, OffsetDateTime horodatage, String acteur, String action, String objet,
                         String objetId, String details) {
    }

    public record Anomalie(long id, OffsetDateTime horodatage, String anomalie) {
    }

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public JournalAudit(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void enregistrer(String acteur, String action, String objet, String objetId, String adresseIp,
                            Map<String, ?> details) {
        jdbc.update("""
                INSERT INTO audit.journal (acteur, action, objet, objet_id, adresse_ip, details)
                VALUES (?, ?, ?, ?, ?::inet, ?::jsonb)""",
                acteur, action, objet, objetId, ipValide(adresseIp), versJson(details));
    }

    public List<Entree> dernieres(int nombre) {
        return jdbc.query("""
                SELECT id, horodatage, acteur, action, objet, objet_id, details::text
                FROM audit.journal ORDER BY horodatage DESC, id DESC LIMIT ?""",
                (r, i) -> new Entree(r.getLong(1), r.getObject(2, OffsetDateTime.class), r.getString(3),
                        r.getString(4), r.getString(5), r.getString(6), r.getString(7)), nombre);
    }

    public long nombre() {
        Long n = jdbc.queryForObject("SELECT count(*) FROM audit.journal", Long.class);
        return n == null ? 0 : n;
    }

    /** Lignes dont l'empreinte ne correspond plus : vide si la chaîne est intacte. */
    public List<Anomalie> verifierChaine() {
        return jdbc.query("SELECT id, horodatage, anomalie FROM audit.verifier_chaine()",
                (r, i) -> new Anomalie(r.getLong(1), r.getObject(2, OffsetDateTime.class), r.getString(3)));
    }

    private String versJson(Map<String, ?> details) {
        try {
            return json.writeValueAsString(details == null ? Map.of() : details);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Détails d'audit illisibles", e);
        }
    }

    static String ipValide(String ip) {
        if (ip == null || ip.isBlank()) {
            return null;
        }
        return ip.matches("^[0-9a-fA-F:.]+$") ? ip : null;
    }
}
