# Facture électronique nationale : prototype et documents

Prototype non officiel, préparé pour une présentation au ministère des Finances et du Budget du Sénégal.

| Fichier | Contenu |
| --- | --- |
| `index.html` | Prototype interactif. Il s'ouvre dans un navigateur et contient le compte entreprise, le compte DGID, la supervision et l'aide. |
| `docs/Planning Scrum v2 - facture electronique.docx` et `.pdf` | Planning à jour : voie PPP, 13 sprints du 25 octobre 2027 au 5 mai 2028, quatre interfaces, lutte contre la fraude, crédit de TVA, agents IA, indicateurs |
| `docs/Modele financier PPP - facture electronique.xlsx` | Modèle financier du PPP à paiement public : hypothèses, volumes, compte du partenaire, bilan pour l'État, comparaison avec un marché classique, matrice des risques, calendrier de la procédure |
| `docs/Plan d'architecture - facture electronique.docx` et `.pdf` | Plan d'architecture : services, parcours d'une facture, base de données, volumes, intégration SENTAX, sécurité, hébergement, supervision |
| `architecture/schema.sql` | Schéma PostgreSQL 16 de la base (19 tables, une vue, registre en ajout seul), testé |
| `docs/Donnees de demo - facture electronique.xlsx` | Jeu de données fictif pour une démonstration de 10 minutes : 23 entreprises, 293 factures, rejets, déclarations, remboursements et alertes de fraude, avec un tableau de bord |
| `plateforme/` | **Sprint 1 développé** : connexion par SENTAX (simulé), écrans d'accueil à tuiles, supervision, agents IA Cyber et DevOps, aide. Voir `plateforme/README.md` |
| `site/` | Page d'accueil et script `build.sh` qui assemble tout dans `site/dist` pour une mise en ligne sur Netlify |
| `docs/Planning Scrum - facture electronique.docx` et `.pdf` | Première version du planning |
| `docs/Dossier de synthese - facture electronique.docx` et `.pdf` | Note pour le Ministre : cadre légal, recettes de TVA, fraude, crédit de TVA, gains attendus, modèles étrangers, sources |

Versions en ligne :
- Prototype : https://claude.ai/artifact/JfZhT7DP4SMM9UmK6R8kdi
- Planning Scrum v2 : https://claude.ai/artifact/UWMAgPTcHnHzWjWhaAJj2K
- Plan d'architecture : https://claude.ai/artifact/RagybhduhDGhxyCsBqWsgQ
- Schéma du parcours d'une facture : https://claude.ai/artifact/VosjBDDQ5UthD58D5RJ5ab
