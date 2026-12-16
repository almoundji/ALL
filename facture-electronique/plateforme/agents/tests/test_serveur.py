import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from agents.config import Config
from agents.journal import JournalMemoire
from agents.serveur import construire, fabrique_gestionnaire
from tests.test_cyber import FauxKeycloak, echec
from tests.test_devops import alerte

import time


class ServeurTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dossier = tempfile.TemporaryDirectory()
        maintenant = int(time.time() * 1000)
        cls.kc = FauxKeycloak([echec(maintenant - i * 60_000) for i in range(5)])
        config = Config(donnees=cls.dossier.name, jeton_interne="secret", astreinte=("+221770000000",))
        cls.app = construire(config, keycloak=cls.kc, journal=JournalMemoire())
        cls.serveur = ThreadingHTTPServer(("127.0.0.1", 0), fabrique_gestionnaire(cls.app))
        cls.url = f"http://127.0.0.1:{cls.serveur.server_address[1]}"
        threading.Thread(target=cls.serveur.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.serveur.shutdown()
        cls.dossier.cleanup()

    def appel(self, chemin, corps=None, jeton="secret"):
        en_tetes = {"Content-Type": "application/json"}
        if jeton:
            en_tetes["X-Jeton-Interne"] = jeton
        req = urllib.request.Request(self.url + chemin, headers=en_tetes, method="POST" if corps is not None else "GET",
                                     data=json.dumps(corps).encode() if corps is not None else None)
        try:
            with urllib.request.urlopen(req, timeout=3) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()

    def test_jeton_exige(self):
        self.assertEqual(self.appel("/propositions", jeton=None)[0], 401)
        self.assertEqual(self.appel("/propositions", jeton="faux")[0], 401)
        self.assertEqual(self.appel("/alertmanager", {"alerts": []}, jeton=None)[0], 401)

    def test_sante_et_mesures_sans_jeton(self):
        self.assertEqual(self.appel("/sante", jeton=None)[0], 200)
        code, texte = self.appel("/metrics", jeton=None)
        self.assertEqual(code, 200)
        self.assertIn("agents_devops_sms_envoyes_total", texte)

    def test_corps_envoye_par_morceaux(self):
        import http.client
        c = http.client.HTTPConnection("127.0.0.1", self.serveur.server_address[1], timeout=3)
        corps = json.dumps({"alerts": []}).encode()
        c.putrequest("POST", "/alertmanager")
        c.putheader("X-Jeton-Interne", "secret")
        c.putheader("Transfer-Encoding", "chunked")
        c.putheader("Content-Type", "application/json")
        c.endheaders()
        c.send(b"%x\r\n%s\r\n0\r\n\r\n" % (len(corps), corps))
        r = c.getresponse()
        self.assertEqual((r.status, json.loads(r.read())), (200, {"incidents": []}))

    def test_parcours_complet(self):
        self.app.cyber.tourner(int(time.time() * 1000))
        code, corps = self.appel("/propositions")
        props = json.loads(corps)
        self.assertEqual(code, 200)
        self.assertEqual(len(props), 1)
        self.assertNotIn("user_id", props[0])  # identifiant interne de Keycloak non exposé
        code, corps = self.appel(f"/propositions/{props[0]['id']}/decision", {"decision": "VALIDEE", "par": "resp"})
        self.assertEqual((code, json.loads(corps)["execution"]), (200, "COMPTE_DESACTIVE"))

        code, corps = self.appel("/alertmanager", {"alerts": [alerte()]})
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(self.appel("/incidents")[1])[0]["statut"], "OUVERT")
        self.assertEqual(len(json.loads(self.appel("/sms")[1])), 1)
        etat = json.loads(self.appel("/etat")[1])["agents"]
        self.assertEqual([a["nom"] for a in etat], ["agent-cyber", "agent-devops"])
        self.assertEqual(etat[0]["statut"], "actif")


if __name__ == "__main__":
    unittest.main()
