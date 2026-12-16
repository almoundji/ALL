"""Accès de l'agent Cyber à l'API d'administration de Keycloak (compte de service, droits minimaux).

Droits du compte agent-cyber : view-events, view-users, manage-users (pour désactiver un compte
après validation humaine).
"""
import datetime as dt
import json
import time
import urllib.parse
import urllib.request


class Keycloak:
    def __init__(self, base, royaume, client_id, secret):
        self.base = base.rstrip("/")
        self.royaume = royaume
        self.client_id = client_id
        self.secret = secret
        self._jeton = None
        self._expire = 0

    def _jeton_acces(self):
        if self._jeton and time.time() < self._expire - 30:
            return self._jeton
        corps = urllib.parse.urlencode({"grant_type": "client_credentials", "client_id": self.client_id,
                                        "client_secret": self.secret}).encode()
        req = urllib.request.Request(f"{self.base}/realms/{self.royaume}/protocol/openid-connect/token", data=corps)
        with urllib.request.urlopen(req, timeout=5) as r:
            d = json.load(r)
        self._jeton, self._expire = d["access_token"], time.time() + d.get("expires_in", 60)
        return self._jeton

    def _appel(self, methode, chemin, corps=None):
        donnees = json.dumps(corps).encode() if corps is not None else None
        req = urllib.request.Request(f"{self.base}/admin/realms/{self.royaume}{chemin}", data=donnees, method=methode,
                                     headers={"Authorization": "Bearer " + self._jeton_acces(),
                                              "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=5) as r:
            contenu = r.read()
            return json.loads(contenu) if contenu else None

    def evenements(self, depuis_ms):
        jour = dt.datetime.fromtimestamp(depuis_ms / 1000, dt.timezone.utc).strftime("%Y-%m-%d")
        q = urllib.parse.urlencode([("type", "LOGIN"), ("type", "LOGIN_ERROR"), ("dateFrom", jour), ("max", "2000")])
        return [e for e in self._appel("GET", "/events?" + q) or [] if e.get("time", 0) >= depuis_ms]

    def desactiver(self, user_id):
        self._appel("PUT", f"/users/{urllib.parse.quote(user_id)}", {"enabled": False})
