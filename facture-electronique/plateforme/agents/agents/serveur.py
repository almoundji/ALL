"""Service HTTP des agents : webhook d'Alertmanager, API lue par le portail, mesures pour Prometheus."""
import hmac
import json
import logging
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .config import Config
from .cyber import AgentCyber
from .devops import AgentDevOps
from .journal import JournalAudit
from .keycloak import Keycloak
from .sms import PasserelleSms
from .stockage import Stockage

LOG = logging.getLogger("agents")

MISSIONS = {
    "agent-cyber": ("Analyse les connexions chaque minute, repère les comportements anormaux, propose des blocages",
                    "Responsable sécurité, pour tout blocage de compte"),
    "agent-devops": ("Reçoit les alertes, prévient l'astreinte par SMS, rédige les comptes rendus d'incident",
                     "Astreinte, pour tout déploiement en production"),
}


class Application:
    def __init__(self, config, stockage, cyber, devops, intervalle_cyber):
        self.config = config
        self.stockage = stockage
        self.cyber = cyber
        self.devops = devops
        self.intervalle_cyber = intervalle_cyber
        self.demarre = time.time()

    def etat(self):
        maintenant = time.time()
        derniere = self.cyber.etat["derniere_analyse"]
        cyber_actif = self.cyber.etat.get("_derniere_s", 0) > maintenant - 3 * self.intervalle_cyber
        props = self.stockage.lire("propositions")
        return {"agents": [
            {"nom": "agent-cyber", "mission": MISSIONS["agent-cyber"][0], "valide_par": MISSIONS["agent-cyber"][1],
             "statut": "actif" if cyber_actif else "en attente", "derniere_analyse": derniere,
             "compteurs": {"analyses": self.cyber.etat["analyses"], "evenements_lus": self.cyber.etat["evenements_lus"],
                           "propositions_a_valider": sum(1 for p in props if p["statut"] == "A_VALIDER"),
                           "erreurs_de_lecture": self.cyber.etat["erreurs"]}},
            {"nom": "agent-devops", "mission": MISSIONS["agent-devops"][0], "valide_par": MISSIONS["agent-devops"][1],
             "statut": "actif", "derniere_analyse": self.devops.etat["derniere_alerte"],
             "compteurs": {k: v for k, v in self.devops.etat.items() if k != "derniere_alerte"}},
        ]}

    def mesures(self):
        props = self.stockage.lire("propositions")
        lignes = [
            "# HELP agents_cyber_derniere_analyse_secondes Horodatage de la dernière analyse de l'agent Cyber",
            "# TYPE agents_cyber_derniere_analyse_secondes gauge",
            f"agents_cyber_derniere_analyse_secondes {self.cyber.etat.get('_derniere_s', 0)}",
            "# TYPE agents_cyber_evenements_lus_total counter",
            f"agents_cyber_evenements_lus_total {self.cyber.etat['evenements_lus']}",
            "# TYPE agents_cyber_erreurs_total counter",
            f"agents_cyber_erreurs_total {self.cyber.etat['erreurs']}",
            "# TYPE agents_propositions gauge",
        ]
        for statut in ("A_VALIDER", "VALIDEE", "REFUSEE"):
            lignes.append(f'agents_propositions{{statut="{statut}"}} {sum(1 for p in props if p["statut"] == statut)}')
        lignes += ["# TYPE agents_devops_alertes_recues_total counter",
                   f"agents_devops_alertes_recues_total {self.devops.etat['alertes_recues']}",
                   "# TYPE agents_devops_sms_envoyes_total counter",
                   f"agents_devops_sms_envoyes_total {self.devops.etat['sms_envoyes']}",
                   "# TYPE agents_devops_incidents_ouverts gauge",
                   f"agents_devops_incidents_ouverts {self.devops.etat['incidents_ouverts']}"]
        return "\n".join(lignes) + "\n"

    def boucle_cyber(self, arret):
        while not arret.is_set():
            self.cyber.tourner(int(time.time() * 1000))
            arret.wait(self.intervalle_cyber)


def _publique(p):
    return {k: v for k, v in p.items() if k not in ("cle", "cree_le_ms", "user_id")}


def fabrique_gestionnaire(app):
    jeton = app.config.jeton_interne.encode()

    class Gestionnaire(BaseHTTPRequestHandler):
        server_version = "agents/0.1"

        def log_message(self, fmt, *args):
            LOG.debug("%s %s", self.address_string(), fmt % args)

        def _autorise(self):
            recu = self.headers.get("X-Jeton-Interne", "")
            auth = self.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                recu = auth[7:]
            return hmac.compare_digest(recu.encode(), jeton)

        def _repondre(self, code, corps=None, type_="application/json; charset=utf-8"):
            donnees = b"" if corps is None else (corps.encode() if isinstance(corps, str) else
                                                 json.dumps(corps, ensure_ascii=False).encode())
            self.send_response(code)
            self.send_header("Content-Type", type_)
            self.send_header("Content-Length", str(len(donnees)))
            self.end_headers()
            self.wfile.write(donnees)

        def _corps(self):
            if "chunked" in self.headers.get("Transfer-Encoding", "").lower():
                donnees = bytearray()
                while True:
                    taille = int(self.rfile.readline().split(b";")[0].strip() or b"0", 16)
                    if taille == 0:
                        self.rfile.readline()
                        break
                    donnees += self.rfile.read(taille)
                    self.rfile.readline()
                    if len(donnees) > 1_000_000:
                        raise ValueError("corps trop grand")
            else:
                n = int(self.headers.get("Content-Length", "0") or 0)
                if n > 1_000_000:
                    raise ValueError("corps trop grand")
                donnees = self.rfile.read(n)
            return json.loads(donnees or b"{}")

        def do_GET(self):
            if self.path == "/sante":
                return self._repondre(200, {"statut": "ok"})
            if self.path == "/metrics":
                return self._repondre(200, app.mesures(), "text/plain; version=0.0.4")
            if not self._autorise():
                return self._repondre(401, {"erreur": "jeton interne requis"})
            if self.path == "/etat":
                return self._repondre(200, app.etat())
            if self.path == "/propositions":
                return self._repondre(200, [_publique(p) for p in app.stockage.lire("propositions")])
            if self.path == "/incidents":
                return self._repondre(200, [{k: v for k, v in i.items() if k != "empreinte"}
                                            for i in app.stockage.lire("incidents")])
            if self.path == "/sms":
                return self._repondre(200, app.stockage.lire("sms"))
            return self._repondre(404, {"erreur": "inconnu"})

        def do_POST(self):
            if not self._autorise():
                return self._repondre(401, {"erreur": "jeton interne requis"})
            try:
                corps = self._corps()
            except ValueError:
                return self._repondre(400, {"erreur": "JSON illisible"})
            if self.path == "/alertmanager":
                touches = app.devops.recevoir(corps)
                return self._repondre(200, {"incidents": [i["id"] for i in touches]})
            m = re.fullmatch(r"/propositions/([A-Za-z0-9-]+)/decision", self.path)
            if m:
                code, p = app.cyber.decider(m.group(1), corps.get("decision"), corps.get("par"),
                                            int(time.time() * 1000))
                return self._repondre(code, _publique(p) if p else {"erreur": code})
            return self._repondre(404, {"erreur": "inconnu"})

    return Gestionnaire


def construire(config=None, keycloak=None, journal=None):
    config = config or Config()
    stockage = Stockage(config.donnees)
    journal = journal or JournalAudit(config.portail_url, config.jeton_interne)
    keycloak = keycloak or Keycloak(config.keycloak_url, config.royaume, config.client_cyber, config.secret_cyber)
    cyber = AgentCyber(stockage, keycloak, journal)
    devops = AgentDevOps(stockage, PasserelleSms(stockage, config.sms_api_url, config.sms_api_jeton), journal,
                         config.astreinte)
    return Application(config, stockage, cyber, devops, config.intervalle_cyber)


def lancer():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    app = construire()
    arret = threading.Event()
    threading.Thread(target=app.boucle_cyber, args=(arret,), daemon=True, name="agent-cyber").start()
    serveur = ThreadingHTTPServer(("0.0.0.0", app.config.port), fabrique_gestionnaire(app))
    LOG.info("Agents Cyber et DevOps en service sur le port %s", app.config.port)
    try:
        serveur.serve_forever()
    finally:
        arret.set()
