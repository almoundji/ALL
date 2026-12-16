package sn.facture.portail.audit;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import sn.facture.portail.PlateformeProprietes;

/**
 * Point d'entrée des agents IA vers le journal d'audit : chaque action d'agent y est inscrite.
 * Réservé au réseau interne et protégé par un jeton partagé.
 */
@RestController
public class AuditInterneController {

    public record ActionAgent(String acteur, String action, String objet, String objetId, Map<String, Object> details) {
    }

    private final JournalAudit journal;
    private final byte[] jeton;

    public AuditInterneController(JournalAudit journal, PlateformeProprietes p) {
        this.journal = journal;
        this.jeton = p.jetonInterne().getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping("/interne/audit")
    public ResponseEntity<Void> enregistrer(@RequestHeader(name = "X-Jeton-Interne", required = false) String recu,
                                            @RequestBody ActionAgent a) {
        if (recu == null || !MessageDigest.isEqual(jeton, recu.getBytes(StandardCharsets.UTF_8))) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        if (a.acteur() == null || !a.acteur().startsWith("agent-") || a.action() == null || a.objet() == null) {
            return ResponseEntity.badRequest().build();
        }
        journal.enregistrer(a.acteur(), a.action(), a.objet(), a.objetId(), null, a.details());
        return ResponseEntity.accepted().build();
    }
}
