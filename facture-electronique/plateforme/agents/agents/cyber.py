"""Agent Cyber : lit les événements de connexion de Keycloak et propose des mesures.

Il ne bloque jamais seul : chaque blocage attend la décision du responsable sécurité.
"""
import datetime as dt
import hashlib
import logging
from collections import defaultdict

LOG = logging.getLogger("agents.cyber")
ACTEUR = "agent-cyber"

MINUTE = 60_000
FENETRE_ECHECS = 10 * MINUTE
SEUIL_ECHECS = 5
FENETRE_ADRESSES = 60 * MINUTE
SEUIL_ADRESSES = 3
NUIT_DEBUT, NUIT_FIN = 0, 5          # heure de Dakar = UTC
DELAI_SANS_DOUBLON = 60 * MINUTE


def _compte(e):
    return (e.get("details") or {}).get("username") or e.get("userId") or "inconnu"


def _iso(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def analyser(evenements, maintenant_ms):
    """Applique les trois règles du Sprint 1. Renvoie une liste de constats (dictionnaires)."""
    constats = []

    echecs = defaultdict(list)
    for e in evenements:
        if e.get("type") == "LOGIN_ERROR" and maintenant_ms - e.get("time", 0) <= FENETRE_ECHECS:
            echecs[_compte(e)].append(e)
    for compte, liste in echecs.items():
        if len(liste) >= SEUIL_ECHECS:
            ids = {e.get("userId") for e in liste if e.get("userId")}
            adresses = sorted({e.get("ipAddress", "?") for e in liste})
            constats.append({
                "regle": "echecs_repetes", "compte": compte, "user_id": next(iter(ids), None), "gravite": "haute",
                "constat": f"{len(liste)} échecs de connexion en 10 minutes, depuis {', '.join(adresses)}",
                "action_proposee": "Bloquer le compte" if ids else "Surveiller ces adresses réseau (compte inexistant)",
            })

    adresses = defaultdict(set)
    ids_par_compte = {}
    for e in evenements:
        if e.get("type") == "LOGIN" and maintenant_ms - e.get("time", 0) <= FENETRE_ADRESSES:
            adresses[_compte(e)].add(e.get("ipAddress", "?"))
            ids_par_compte[_compte(e)] = e.get("userId")
    for compte, ips in adresses.items():
        if len(ips) >= SEUIL_ADRESSES:
            constats.append({
                "regle": "adresses_multiples", "compte": compte, "user_id": ids_par_compte.get(compte),
                "gravite": "haute",
                "constat": f"Connexions réussies depuis {len(ips)} adresses en une heure : {', '.join(sorted(ips))}",
                "action_proposee": "Bloquer le compte et appeler son titulaire",
            })

    for e in evenements:
        if e.get("type") != "LOGIN" or (e.get("details") or {}).get("identity_provider"):
            continue  # les entreprises passent par SENTAX ; la règle vise les comptes DGID
        heure = dt.datetime.fromtimestamp(e.get("time", 0) / 1000, dt.timezone.utc).hour
        if NUIT_DEBUT <= heure < NUIT_FIN and maintenant_ms - e.get("time", 0) <= 24 * 60 * MINUTE:
            constats.append({
                "regle": "connexion_nocturne_dgid", "compte": _compte(e), "user_id": e.get("userId"),
                "gravite": "moyenne", "evenement": e.get("time"),
                "constat": f"Connexion d'un compte DGID à {_iso(e['time'])[11:16]} (heure de Dakar), depuis {e.get('ipAddress', '?')}",
                "action_proposee": "Vérifier auprès de l'agent ; aucun blocage proposé",
            })
    return constats


class AgentCyber:
    def __init__(self, stockage, keycloak, journal):
        self.stockage = stockage
        self.keycloak = keycloak
        self.journal = journal
        self.etat = {"derniere_analyse": None, "evenements_lus": 0, "analyses": 0, "erreurs": 0}

    def tourner(self, maintenant_ms):
        """Une analyse : lire les événements, appliquer les règles, enregistrer les nouvelles propositions."""
        try:
            evenements = self.keycloak.evenements(maintenant_ms - 24 * 60 * MINUTE)
        except Exception as e:
            self.etat["erreurs"] += 1
            LOG.warning("Événements Keycloak illisibles : %s", e)
            return []
        self.etat["evenements_lus"] += len(evenements)
        self.etat["analyses"] += 1
        self.etat["derniere_analyse"] = _iso(maintenant_ms)
        self.etat["_derniere_s"] = maintenant_ms // 1000
        nouvelles = [p for c in analyser(evenements, maintenant_ms) if (p := self._proposer(c, maintenant_ms))]
        for p in nouvelles:
            self.journal.inscrire(ACTEUR, "PROPOSITION", "compte", p["compte"],
                                  {"id": p["id"], "regle": p["regle"], "gravite": p["gravite"]})
        return nouvelles

    def _proposer(self, constat, maintenant_ms):
        cle = constat["regle"] + "|" + constat["compte"] + "|" + str(constat.get("evenement", ""))

        def ajouter(liste):
            for p in liste:
                if p["cle"] == cle and maintenant_ms - p["cree_le_ms"] < DELAI_SANS_DOUBLON:
                    return None
            p = dict(constat, cle=cle, id="P-" + hashlib.sha256(f"{cle}|{maintenant_ms}".encode()).hexdigest()[:10],
                     statut="A_VALIDER", cree_le=_iso(maintenant_ms), cree_le_ms=maintenant_ms,
                     decide_par=None, decide_le=None, execution=None)
            liste.insert(0, p)
            return p
        return self.stockage.modifier("propositions", ajouter)

    def decider(self, identifiant, decision, par, maintenant_ms):
        """Enregistre la décision humaine. Renvoie (code HTTP, proposition)."""
        if decision not in ("VALIDEE", "REFUSEE") or not par:
            return 400, None

        def appliquer(liste):
            for p in liste:
                if p["id"] == identifiant:
                    if p["statut"] != "A_VALIDER":
                        return 409, p
                    p.update(statut=decision, decide_par=par, decide_le=_iso(maintenant_ms))
                    return 200, p
            return 404, None
        code, p = self.stockage.modifier("propositions", appliquer)
        if code != 200:
            return code, p
        if decision == "VALIDEE" and "Bloquer" in p["action_proposee"] and p.get("user_id"):
            try:
                self.keycloak.desactiver(p["user_id"])
                execution = "COMPTE_DESACTIVE"
            except Exception as e:
                execution = f"ECHEC : {e}"
        else:
            execution = "AUCUNE_ACTION" if decision == "REFUSEE" else "A_FAIRE_MANUELLEMENT"

        def noter(liste):
            for q in liste:
                if q["id"] == identifiant:
                    q["execution"] = execution
                    return q
        p = self.stockage.modifier("propositions", noter)
        self.journal.inscrire(ACTEUR, "EXECUTION_DECISION", "compte", p["compte"],
                              {"id": identifiant, "decision": decision, "par": par, "execution": execution})
        return 200, p
