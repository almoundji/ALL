"""SMS d'astreinte. Sprint 1 : passerelle simulée ; un prestataire local se branche par SMS_API_URL."""
import datetime as dt
import json
import logging
import urllib.request

LOG = logging.getLogger("agents.sms")
LONGUEUR_MAX = 160

GRAVITES = {"critique": "CRITIQUE", "majeure": "MAJEURE", "mineure": "MINEURE"}


def formater(alerte, resolue=False, duree_minutes=None):
    """Un SMS tient en 160 caractères : gravité, alerte, service, heure, résumé ou durée de l'interruption."""
    labels = alerte.get("labels", {})
    gravite = "RÉSOLU" if resolue else GRAVITES.get(labels.get("gravite", ""), "ALERTE")
    quand = alerte.get("endsAt" if resolue else "startsAt", "")
    heure = quand[11:16] + " UTC" if len(quand) >= 16 else ""
    service = labels.get("service") or labels.get("job") or "plateforme"
    if resolue:
        if duree_minutes is None:
            resume = "Retour à la normale."
        elif duree_minutes < 1:
            resume = "Retour à la normale en moins d'une minute."
        else:
            resume = f"Retour à la normale après {duree_minutes} min."
    else:
        resume = alerte.get("annotations", {}).get("resume", "")
    texte = f"[{gravite}] {labels.get('alertname', 'Alerte')} · {service} · {heure}. {resume}".strip()
    return texte if len(texte) <= LONGUEUR_MAX else texte[:LONGUEUR_MAX - 1] + "…"


def maintenant():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class PasserelleSms:
    """Envoie par l'API d'un prestataire si elle est configurée, sinon simule et garde une trace."""

    def __init__(self, stockage, api_url="", api_jeton=""):
        self.stockage = stockage
        self.api_url = api_url
        self.api_jeton = api_jeton

    def envoyer(self, destinataire, message):
        statut = "SIMULE"
        if self.api_url:
            statut = self._appeler_prestataire(destinataire, message)
        envoi = {"horodatage": maintenant(), "destinataire": destinataire, "message": message, "statut": statut}
        self.stockage.modifier("sms", lambda l: l.insert(0, envoi) or del_au_dela(l, 200))
        LOG.info("SMS %s à %s : %s", statut, destinataire, message)
        return envoi

    def _appeler_prestataire(self, destinataire, message):
        corps = json.dumps({"to": destinataire, "message": message}).encode("utf-8")
        req = urllib.request.Request(self.api_url, data=corps, method="POST", headers={
            "Content-Type": "application/json", "Authorization": "Bearer " + self.api_jeton})
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return "ENVOYE" if 200 <= r.status < 300 else f"ECHEC_{r.status}"
        except Exception as e:
            LOG.error("Prestataire SMS injoignable : %s", e)
            return "ECHEC"


def del_au_dela(liste, n):
    del liste[n:]
