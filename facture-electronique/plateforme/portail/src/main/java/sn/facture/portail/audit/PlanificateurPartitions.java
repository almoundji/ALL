package sn.facture.portail.audit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Crée les partitions mensuelles trois mois à l'avance, au démarrage puis chaque nuit. */
@Component
public class PlanificateurPartitions {

    private static final Logger LOG = LoggerFactory.getLogger(PlanificateurPartitions.class);
    private final JdbcTemplate jdbc;

    public PlanificateurPartitions(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 15 2 * * *", zone = "UTC")
    public void preparer() {
        jdbc.query("""
                SELECT fact.creer_partitions((date_trunc('month', now()) + make_interval(months => m))::date)
                FROM generate_series(0, 3) AS m""", r -> { });
        LOG.info("Partitions mensuelles prêtes jusqu'à trois mois");
    }
}
