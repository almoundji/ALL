import tempfile
import unittest

from agents.cyber import AgentCyber, analyser
from agents.journal import JournalMemoire
from agents.stockage import Stockage

MIN = 60_000
MAINTENANT = 1_797_400_000_000   # une date de 2026, en millisecondes
# 1_797_400_000_000 ms → 2026-12-15 ; on construit les heures de nuit à partir de minuit UTC du jour
MINUIT = MAINTENANT - (MAINTENANT % (24 * 60 * MIN))


def echec(t, user="agent.dgid", uid="u1", ip="196.1.1.1"):
    return {"type": "LOGIN_ERROR", "time": t, "userId": uid, "ipAddress": ip, "details": {"username": user}}


def succes(t, user="agent.dgid", uid="u1", ip="196.1.1.1", idp=None):
    d = {"username": user}
    if idp:
        d["identity_provider"] = idp
    return {"type": "LOGIN", "time": t, "userId": uid, "ipAddress": ip, "details": d}


class FauxKeycloak:
    def __init__(self, evenements=None):
        self.ev = evenements or []
        self.desactives = []

    def evenements(self, depuis):
        return [e for e in self.ev if e["time"] >= depuis]

    def desactiver(self, uid):
        self.desactives.append(uid)


class ReglesTest(unittest.TestCase):
    def test_cinq_echecs_en_dix_minutes(self):
        ev = [echec(MAINTENANT - i * MIN) for i in range(5)]
        c = analyser(ev, MAINTENANT)
        self.assertEqual([x["regle"] for x in c], ["echecs_repetes"])
        self.assertEqual(c[0]["action_proposee"], "Bloquer le compte")
        self.assertEqual(c[0]["user_id"], "u1")

    def test_quatre_echecs_ne_suffisent_pas(self):
        self.assertEqual(analyser([echec(MAINTENANT - i * MIN) for i in range(4)], MAINTENANT), [])

    def test_echecs_anciens_ignores(self):
        ev = [echec(MAINTENANT - 11 * MIN - i * MIN) for i in range(6)]
        self.assertEqual(analyser(ev, MAINTENANT), [])

    def test_compte_inexistant_pas_de_blocage(self):
        ev = [echec(MAINTENANT - i * MIN, user="admin", uid=None) for i in range(6)]
        c = analyser(ev, MAINTENANT)
        self.assertIn("Surveiller", c[0]["action_proposee"])

    def test_trois_adresses_en_une_heure(self):
        ev = [succes(MAINTENANT - 10 * MIN, ip="196.1.1.1", idp="sentax", user="compta.teranga"),
              succes(MAINTENANT - 20 * MIN, ip="41.82.0.1", idp="sentax", user="compta.teranga"),
              succes(MAINTENANT - 30 * MIN, ip="102.3.4.5", idp="sentax", user="compta.teranga")]
        c = analyser(ev, MAINTENANT)
        self.assertEqual([x["regle"] for x in c], ["adresses_multiples"])

    def test_connexion_nocturne_dgid_seulement(self):
        nuit = MINUIT + 2 * 60 * MIN
        if nuit > MAINTENANT:
            nuit -= 24 * 60 * MIN
        ev = [succes(nuit), succes(nuit + MIN, user="compta.teranga", uid="u2", idp="sentax")]
        c = analyser(ev, max(MAINTENANT, nuit + 2 * MIN))
        self.assertEqual([(x["regle"], x["compte"]) for x in c], [("connexion_nocturne_dgid", "agent.dgid")])
        self.assertNotIn("Bloquer", c[0]["action_proposee"])


class AgentCyberTest(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.stockage = Stockage(self.dossier.name)
        self.kc = FauxKeycloak([echec(MAINTENANT - i * MIN) for i in range(6)])
        self.journal = JournalMemoire()
        self.agent = AgentCyber(self.stockage, self.kc, self.journal)

    def tearDown(self):
        self.dossier.cleanup()

    def test_proposition_unique_et_inscrite_au_journal(self):
        self.assertEqual(len(self.agent.tourner(MAINTENANT)), 1)
        self.assertEqual(self.agent.tourner(MAINTENANT + MIN), [])  # pas de doublon
        self.assertEqual(len(self.stockage.lire("propositions")), 1)
        self.assertEqual(self.journal.entrees[0][:2], ("agent-cyber", "PROPOSITION"))

    def test_l_agent_ne_bloque_pas_seul(self):
        self.agent.tourner(MAINTENANT)
        self.assertEqual(self.kc.desactives, [])

    def test_validation_humaine_desactive_le_compte(self):
        p = self.agent.tourner(MAINTENANT)[0]
        code, q = self.agent.decider(p["id"], "VALIDEE", "resp.securite", MAINTENANT + MIN)
        self.assertEqual(code, 200)
        self.assertEqual(q["execution"], "COMPTE_DESACTIVE")
        self.assertEqual(self.kc.desactives, ["u1"])
        self.assertEqual(self.agent.decider(p["id"], "REFUSEE", "x", MAINTENANT)[0], 409)

    def test_refus_ne_fait_rien(self):
        p = self.agent.tourner(MAINTENANT)[0]
        code, q = self.agent.decider(p["id"], "REFUSEE", "resp.securite", MAINTENANT + MIN)
        self.assertEqual((code, q["execution"]), (200, "AUCUNE_ACTION"))
        self.assertEqual(self.kc.desactives, [])

    def test_decisions_invalides(self):
        self.assertEqual(self.agent.decider("P-inconnu", "VALIDEE", "x", MAINTENANT)[0], 404)
        self.assertEqual(self.agent.decider("P-x", "PEUT-ETRE", "x", MAINTENANT)[0], 400)

    def test_keycloak_injoignable_compte_comme_erreur(self):
        class Panne(FauxKeycloak):
            def evenements(self, depuis):
                raise OSError("connexion refusée")
        agent = AgentCyber(self.stockage, Panne(), self.journal)
        self.assertEqual(agent.tourner(MAINTENANT), [])
        self.assertEqual(agent.etat["erreurs"], 1)
        self.assertIsNone(agent.etat["derniere_analyse"])


if __name__ == "__main__":
    unittest.main()
