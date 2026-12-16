# Plateforme de facture électronique — Sprint 1

Prototype non officiel, préparé pour le ministère des Finances et du Budget du Sénégal. Ce n'est pas un service de la DGID. Tous les comptes, secrets et données de ce dossier sont fictifs et réservés au développement.

Le Sprint 1 livre l'accès à la plateforme et les écrans d'accueil, selon le planning Scrum v2 :

| User story | Livré | Vérifié par |
| --- | --- | --- |
| **Entreprise.** Je me connecte avec mes identifiants SENTAX et je vois mes tuiles. | Connexion OpenID Connect fédérée avec SENTAX (simulateur) ; le NINEA vient de SENTAX ; tuiles selon le rôle ; entreprise suspendue, radiée ou NINEA inconnu traités | `ConnexionEtAccueilTest`, recette navigateur |
| **DGID.** Je me connecte avec mon compte professionnel et je vois les tuiles de mon rôle. | Comptes agent, chef de brigade, responsable sécurité, exploitant ; écrans fermés aux autres rôles | `ConnexionEtAccueilTest`, recette navigateur |
| **Supervision.** Disponibilité et temps de réponse mesurés, alerte par SMS à l'astreinte. | Prometheus, Alertmanager, Grafana ; écran Santé ; 7 règles d'alerte ; SMS d'alerte et de résolution | `SupervisionTest`, `test_devops.py`, recette navigateur (panne réelle du portail) |
| **Agents.** Agents Cyber et DevOps en service. | Agent Cyber : 3 règles sur les connexions, propositions, blocage après décision humaine. Agent DevOps : SMS, incidents, comptes rendus. Chaque action au journal d'audit | `test_cyber.py`, `test_serveur.py`, recette navigateur |
| **Aide.** Lien « Aide » sur chaque écran. | Lien vers le guide de l'écran ; 6 guides | `AideSurChaqueEcranTest` |

Toutes les tuiles des sprints suivants sont déjà visibles, grisées, avec le numéro du sprint qui les livre.

## Ce qui est réel, ce qui est simulé

| Élément | Sprint 1 | Pour la production |
| --- | --- | --- |
| SENTAX | Un royaume Keycloak `sentax-simulateur` joue SENTAX, avec 6 comptes d'entreprise fictifs | Brancher le vrai fournisseur d'identité de SENTAX ; dépend du contrat d'interface du Sprint 0 |
| Comptes DGID | Comptes locaux dans Keycloak | Fédérer l'annuaire de la DGID ; ajouter le double facteur |
| SMS | Passerelle simulée, trace dans l'écran Incidents | Renseigner `SMS_API_URL` et `SMS_API_JETON` d'un prestataire local |
| Répertoire des NINEA | 7 contribuables fictifs | Copie synchronisée chaque nuit (Sprint 2) |
| Agents IA | Règles écrites et testées, décision humaine | Modèles d'IA pour la fraude au Sprint 8 |

## Lancer la plateforme

Prérequis : Docker, Java 21 et Maven.

```bash
cd plateforme/portail && mvn package && cd ..
```

```bash
docker compose up -d --build
```

| Adresse | Composant |
| --- | --- |
| http://localhost:8080 | Portail |
| http://localhost:8081 | Keycloak (administration : `admin` / `admin-dev`) |
| http://localhost:9090 | Prometheus |
| http://localhost:9093 | Alertmanager |
| http://localhost:3000 | Grafana (`admin` / `grafana-dev`), tableau « Sprint 1 » |
| http://localhost:8090 | Agents IA |

Comptes fictifs, tous avec le mot de passe `Sprint1-demo!` :

| Porte d'entrée | Compte | Rôle | Cas montré |
| --- | --- | --- | --- |
| Entreprise (SENTAX) | `awa.ndiaye` | Administrateur, Bâtiments Ndiaye SARL | Six tuiles |
| Entreprise (SENTAX) | `fatou.sarr` | Comptable, Teranga Distribution SA | Pas de crédit de TVA |
| Entreprise (SENTAX) | `ibrahima.fall` | Lecteur, Sahel Services Informatiques | Mes factures et Aide seulement |
| Entreprise (SENTAX) | `moussa.ba` | Administrateur, Diamant Services | Entreprise suspendue |
| Entreprise (SENTAX) | `ancien.gerant` | Société radiée | Accès refusé |
| Entreprise (SENTAX) | `ninea.inconnu` | NINEA absent du répertoire | Accès refusé |
| DGID | `agent.controle` | Agent de contrôle | Tuiles DGID |
| DGID | `chef.brigade` | Chef de brigade | En plus, Remboursements |
| DGID | `resp.securite` | Responsable sécurité | Supervision ; décide des blocages |
| DGID | `exploitant` | Exploitation et astreinte | Supervision, sans décision de blocage |

## Tests

```bash
cd plateforme/portail && mvn test
```

```bash
cd plateforme/agents && python3 -m unittest discover -s tests -t .
```

```bash
cd plateforme && node e2e/parcours.cjs
```

- **Portail** : 49 tests JUnit, sur une vraie base PostgreSQL 16 lancée par Testcontainers. Le schéma `architecture/schema.sql` est appliqué tel quel comme migration V1.
- **Agents** : 24 tests unittest, sans dépendance externe.
- **Recette de bout en bout** : 31 vérifications dans un vrai navigateur sur la plateforme lancée. Elle se connecte par le simulateur SENTAX, essaie six mauvais mots de passe, fait valider le blocage par le responsable sécurité, arrête le portail pour déclencher le SMS d'astreinte, puis le relance. Durée : environ 5 minutes.

Résultat au 16 décembre 2026 : 49/49, 24/24 et 31/31. Le SMS d'astreinte part 85 secondes après l'arrêt du portail : 1 minute de constat, puis le délai de regroupement d'Alertmanager.

## Écrans

| | |
| --- | --- |
| ![Accueil entreprise](docs/captures/03-accueil-entreprise.png) | ![Sécurité](docs/captures/08-securite-proposition.png) |
| ![Santé](docs/captures/10-sante.png) | ![Téléphone](docs/captures/04-accueil-telephone.png) |

## Organisation du code

```
plateforme/
  portail/      Spring Boot 3.5, Java 21 : connexion, tuiles, supervision, aide, journal d'audit
  agents/       Python 3, sans dépendance : agents Cyber et DevOps
  keycloak/     Royaumes « facture » et « sentax-simulateur »
  supervision/  Prometheus, règles d'alerte, Alertmanager, Grafana
  e2e/          Recette de bout en bout
```

Le portail affiche des pages rendues côté serveur (Thymeleaf), inspirées des principes Fiori, sans le logo, la police ni le nom de SAP. Le choix d'OpenUI5 reste une décision du Sprint 0 ; les écrans pourront y passer sans changer le reste.

## Corrections apportées en route

- **Schéma de la base.** L'empreinte du journal d'audit dépendait du fuseau horaire de la session : une vérification lancée depuis un autre fuseau aurait signalé à tort une falsification. L'horodatage est maintenant écrit en UTC avant le calcul (`audit.horodatage_canonique`). La fonction `audit.verifier_chaine()` recalcule toute la chaîne.
- **Recette.** Deux défauts trouvés par la recette et corrigés, chacun avec un test : la fiche des agents DGID n'était pas créée à leur première connexion, et la décision du responsable sécurité n'arrivait pas aux agents quand le corps de la requête était envoyé par morceaux.

## Reste à faire, à inscrire au backlog

- Double facteur pour les comptes DGID et de supervision.
- Brancher le vrai SENTAX et l'annuaire de la DGID, après le contrat d'interface.
- Remplacer le jeton partagé entre services par du TLS mutuel.
- Restreindre `/actuator/prometheus` au réseau interne.
- Déplacer les propositions et incidents des agents dans la base, au-delà d'une seule instance.
