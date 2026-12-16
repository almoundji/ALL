"""Agent DevOps : reçoit les alertes d'Alertmanager, prévient l'astreinte par SMS, rédige les comptes rendus."""
import datetime as dt
import logging
import re

from . import sms as sms_mod

LOG = logging.getLogger("agents.devops")
ACTEUR = "agent-devops"

IMPACTS = {
    "portail": "Les entreprises et les agents de la DGID ne peuvent plus se connecter ni ouvrir leurs écrans.",
    "keycloak": "Aucune nouvelle connexion possible ; les sessions déjà ouvertes continuent.",
    "agents": "Les agents Cyber et DevOps ne surveillent plus ; les alertes ne partent plus par SMS.",
    "prometheus": "Plus aucune mesure ni alerte : la plateforme fonctionne à l'aveugle.",
}

VERIFICATIONS = {
    "ServiceIndisponible": [
        "Vérifier que le conteneur tourne : docker compose ps",
        "Lire les derniers journaux du service : docker compose logs --tail=200 <service>",
        "Vérifier la base de données et l'espace disque",
        "Redémarrer le service si la cause est identifiée, puis confirmer le retour sur l'écran Santé",
    ],
    "TempsDeReponseEleve": [
        "Repérer les écrans lents dans Grafana (tableau « Sprint 1 »)",
        "Vérifier la charge du processeur et de la mémoire",
        "Vérifier les requêtes lentes de la base",
    ],
    "EchecsDeConnexionEnSerie": [
        "Ouvrir l'écran Sécurité : l'agent Cyber a-t-il fait une proposition ?",
        "Vérifier si les échecs viennent d'une même adresse réseau",
    ],
}


def lire_iso(texte):
    """Alertmanager donne des nanosecondes ; Python s'arrête aux microsecondes."""
    texte = re.sub(r"(\.\d{6})\d+", r"\1", texte.replace("Z", "+00:00"))
    return dt.datetime.fromisoformat(texte)


def _heure(iso):
    return iso[11:19] if iso and len(iso) >= 19 else "?"


def compte_rendu(incident):
    lignes = [
        f"# {incident['id']} — brouillon",
        "",
        f"Statut : {'résolu' if incident['statut'] == 'RESOLU' else 'ouvert'} · rédigé par {ACTEUR} · à valider par l'astreinte",
        "",
        "## Résumé",
        incident.get("resume") or incident["alerte"],
        "",
        "## Chronologie (UTC)",
        *[f"- {_heure(h)} {texte}" for h, texte in incident["chronologie"]],
        "",
        "## Impact",
        f"Service : {incident['service']}. Gravité : {incident['gravite']}.",
        IMPACTS.get(incident["service"], "À préciser par l'astreinte."),
    ]
    if incident.get("duree_minutes") is not None:
        lignes.append(f"Durée de l'interruption : {incident['duree_minutes']} min.")
    lignes += ["", "## Premières vérifications proposées",
               *[f"- {v}" for v in VERIFICATIONS.get(incident["alerte"], ["Suivre la fiche réflexe du service"])],
               "", "## Cause et actions correctives", "À compléter par l'astreinte."]
    return "\n".join(lignes)


class AgentDevOps:
    def __init__(self, stockage, passerelle, journal, astreinte):
        self.stockage = stockage
        self.passerelle = passerelle
        self.journal = journal
        self.astreinte = astreinte
        self.etat = {"alertes_recues": 0, "sms_envoyes": 0, "incidents_ouverts": 0, "derniere_alerte": None}

    def recevoir(self, charge):
        """Traite une notification d'Alertmanager. Renvoie les incidents créés ou mis à jour."""
        touches = []
        for alerte in charge.get("alerts", []):
            self.etat["alertes_recues"] += 1
            self.etat["derniere_alerte"] = sms_mod.maintenant()
            resolue = alerte.get("status") == "resolved"
            incident = self._mettre_a_jour(alerte, resolue)
            if incident is None:
                continue
            for numero in self.astreinte:
                envoi = self.passerelle.envoyer(numero, sms_mod.formater(alerte, resolue, incident.get("duree_minutes")))
                self.etat["sms_envoyes"] += 1
                self._chronologie(incident["id"], envoi["horodatage"], f"SMS envoyé à l'astreinte ({numero})")
            self.journal.inscrire(ACTEUR, "INCIDENT_RESOLU" if resolue else "INCIDENT_OUVERT", "incident",
                                  incident["id"], {"alerte": incident["alerte"], "service": incident["service"]})
            touches.append(incident)
        self.etat["incidents_ouverts"] = sum(1 for i in self.stockage.lire("incidents") if i["statut"] == "OUVERT")
        return touches

    def _mettre_a_jour(self, alerte, resolue):
        empreinte = alerte.get("fingerprint") or alerte.get("labels", {}).get("alertname", "?")
        labels = alerte.get("labels", {})

        def appliquer(liste):
            ouvert = next((i for i in liste if i["empreinte"] == empreinte and i["statut"] == "OUVERT"), None)
            if not resolue:
                if ouvert:
                    return None  # Alertmanager répète l'alerte : l'astreinte est déjà prévenue
                debut = alerte.get("startsAt") or sms_mod.maintenant()
                service = labels.get("service") or labels.get("job") or "plateforme"
                i = {"id": f"INC-{debut[:10].replace('-', '')}-{debut[11:16].replace(':', '')}-{service}",
                     "empreinte": empreinte, "alerte": labels.get("alertname", "Alerte"), "service": service,
                     "gravite": labels.get("gravite", "majeure"), "debut": debut, "fin": None, "statut": "OUVERT",
                     "resume": alerte.get("annotations", {}).get("resume", ""),
                     "chronologie": [[debut, f"Début constaté par Prometheus (alerte {labels.get('alertname')})"]],
                     "duree_minutes": None}
                i["compte_rendu"] = compte_rendu(i)
                liste.insert(0, i)
                return i
            if not ouvert:
                return None
            fin = alerte.get("endsAt") or sms_mod.maintenant()
            ouvert.update(statut="RESOLU", fin=fin)
            ouvert["chronologie"].append([fin, "Retour à la normale constaté par Prometheus"])
            try:
                d = lire_iso(fin) - lire_iso(ouvert["debut"])
                ouvert["duree_minutes"] = max(0, round(d.total_seconds() / 60))
            except ValueError:
                pass
            ouvert["compte_rendu"] = compte_rendu(ouvert)
            return ouvert
        return self.stockage.modifier("incidents", appliquer)

    def _chronologie(self, identifiant, horodatage, texte):
        def ajouter(liste):
            for i in liste:
                if i["id"] == identifiant:
                    i["chronologie"].append([horodatage, texte])
                    i["compte_rendu"] = compte_rendu(i)
        self.stockage.modifier("incidents", ajouter)
