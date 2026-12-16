"""Petit stockage en fichiers JSON, suffisant pour le Sprint 1 (une instance d'agents).

Au-delà du pilote, les propositions et incidents iront dans la base de la plateforme.
"""
import json
import os
import threading


class Stockage:
    def __init__(self, dossier):
        self.dossier = dossier
        os.makedirs(dossier, exist_ok=True)
        self._verrou = threading.RLock()

    def _chemin(self, nom):
        return os.path.join(self.dossier, nom + ".json")

    def lire(self, nom, defaut=None):
        with self._verrou:
            try:
                with open(self._chemin(nom), encoding="utf-8") as f:
                    return json.load(f)
            except FileNotFoundError:
                return [] if defaut is None else defaut

    def ecrire(self, nom, valeur):
        with self._verrou:
            tmp = self._chemin(nom) + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(valeur, f, ensure_ascii=False, indent=2)
            os.replace(tmp, self._chemin(nom))

    def modifier(self, nom, fonction, defaut=None):
        """Lit, applique la fonction, écrit ; renvoie ce que la fonction renvoie."""
        with self._verrou:
            valeur = self.lire(nom, defaut)
            resultat = fonction(valeur)
            self.ecrire(nom, valeur)
            return resultat
