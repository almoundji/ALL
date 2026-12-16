import tempfile
import unittest

from agents.devops import AgentDevOps, lire_iso
from agents.journal import JournalMemoire
from agents.sms import LONGUEUR_MAX, PasserelleSms, formater
from agents.stockage import Stockage


def alerte(statut="firing", fin="0001-01-01T00:00:00Z"):
    return {"status": statut, "fingerprint": "abc123",
            "labels": {"alertname": "ServiceIndisponible", "service": "portail", "gravite": "critique"},
            "annotations": {"resume": "Le portail ne répond plus depuis une minute."},
            "startsAt": "2026-12-16T11:45:30.123456789Z", "endsAt": fin}


class SmsTest(unittest.TestCase):
    def test_format(self):
        t = formater(alerte())
        self.assertTrue(t.startswith("[CRITIQUE] ServiceIndisponible · portail · 11:45 UTC."))
        self.assertLessEqual(len(t), LONGUEUR_MAX)

    def test_resolu(self):
        self.assertTrue(formater(alerte("resolved", "2026-12-16T11:52:00Z"), resolue=True).startswith("[RÉSOLU]"))

    def test_resolu_rapide(self):
        self.assertTrue(formater(alerte("resolved", "2026-12-16T11:45:50Z"), True, 0)
                        .endswith("Retour à la normale en moins d'une minute."))

    def test_message_trop_long_coupe(self):
        a = alerte()
        a["annotations"]["resume"] = "x" * 400
        self.assertEqual(len(formater(a)), LONGUEUR_MAX)

    def test_nanosecondes(self):
        self.assertEqual(lire_iso("2026-12-16T11:45:30.123456789Z").microsecond, 123456)


class AgentDevOpsTest(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.stockage = Stockage(self.dossier.name)
        self.journal = JournalMemoire()
        self.agent = AgentDevOps(self.stockage, PasserelleSms(self.stockage), self.journal,
                                 ("+221770000000", "+221780000000"))

    def tearDown(self):
        self.dossier.cleanup()

    def test_alerte_ouvre_un_incident_et_previent_l_astreinte(self):
        touches = self.agent.recevoir({"alerts": [alerte()]})
        self.assertEqual(len(touches), 1)
        i = self.stockage.lire("incidents")[0]
        self.assertEqual((i["id"], i["statut"]), ("INC-20261216-1145-portail", "OUVERT"))
        self.assertIn("ne peuvent plus se connecter", i["compte_rendu"])
        self.assertIn("SMS envoyé à l'astreinte (+221780000000)", i["compte_rendu"])
        sms = self.stockage.lire("sms")
        self.assertEqual(len(sms), 2)
        self.assertEqual(sms[0]["statut"], "SIMULE")
        self.assertEqual(self.journal.entrees[0][1], "INCIDENT_OUVERT")

    def test_alerte_repetee_ignoree(self):
        self.agent.recevoir({"alerts": [alerte()]})
        self.agent.recevoir({"alerts": [alerte()]})
        self.assertEqual(len(self.stockage.lire("sms")), 2)
        self.assertEqual(len(self.stockage.lire("incidents")), 1)

    def test_resolution(self):
        self.agent.recevoir({"alerts": [alerte()]})
        self.agent.recevoir({"alerts": [alerte("resolved", "2026-12-16T11:52:40Z")]})
        i = self.stockage.lire("incidents")[0]
        self.assertEqual((i["statut"], i["duree_minutes"]), ("RESOLU", 7))
        self.assertIn("Durée de l'interruption : 7 min.", i["compte_rendu"])
        self.assertEqual(self.stockage.lire("sms")[0]["message"],
                         "[RÉSOLU] ServiceIndisponible · portail · 11:52 UTC. Retour à la normale après 7 min.")
        self.assertEqual(self.agent.etat["incidents_ouverts"], 0)

    def test_resolution_sans_incident_ignoree(self):
        self.assertEqual(self.agent.recevoir({"alerts": [alerte("resolved", "2026-12-16T11:52:40Z")]}), [])


if __name__ == "__main__":
    unittest.main()
