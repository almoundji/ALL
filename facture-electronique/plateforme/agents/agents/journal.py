"""Inscription des actions d'agents au journal d'audit du portail."""
import json
import logging
import urllib.request

LOG = logging.getLogger("agents.journal")


class JournalAudit:
    def __init__(self, portail_url, jeton):
        self.url = portail_url.rstrip("/") + "/interne/audit"
        self.jeton = jeton
        self.echecs = 0

    def inscrire(self, acteur, action, objet, objet_id=None, details=None):
        corps = json.dumps({"acteur": acteur, "action": action, "objet": objet, "objetId": objet_id,
                            "details": details or {}}).encode("utf-8")
        req = urllib.request.Request(self.url, data=corps, method="POST", headers={
            "Content-Type": "application/json", "X-Jeton-Interne": self.jeton})
        try:
            with urllib.request.urlopen(req, timeout=3) as r:
                return r.status == 202
        except Exception as e:  # le portail peut être l'objet même de l'incident
            self.echecs += 1
            LOG.warning("Journal d'audit injoignable (%s) : %s %s", e, action, objet)
            return False


class JournalMemoire:
    """Pour les tests."""

    def __init__(self):
        self.entrees = []
        self.echecs = 0

    def inscrire(self, acteur, action, objet, objet_id=None, details=None):
        self.entrees.append((acteur, action, objet, objet_id, details or {}))
        return True
