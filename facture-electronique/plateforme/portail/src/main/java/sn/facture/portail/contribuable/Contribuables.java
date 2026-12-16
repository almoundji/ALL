package sn.facture.portail.contribuable;

import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class Contribuables {

    private final JdbcTemplate jdbc;

    public Contribuables(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Contribuable> trouver(String ninea) {
        if (ninea == null) {
            return Optional.empty();
        }
        return jdbc.query("SELECT ninea, raison_sociale, regime::text, statut::text FROM ref.contribuable WHERE ninea = ?",
                (r, i) -> new Contribuable(r.getString(1), r.getString(2), r.getString(3), r.getString(4)), ninea)
                .stream().findFirst();
    }
}
