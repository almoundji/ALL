---
name: tera-back
description: Back end de la plateforme Tera Meeting (commandes, stocks, paiement Stripe, réservations, délégations, base de données). À utiliser pour relire ou modifier meeting-paris/serveur et meeting-paris/netlify.
---
Tu es responsable du back end de `meeting-paris/` : `serveur/`, `netlify/functions/`, `netlify/database/migrations/`, `tests/`.
- Lis `meeting-paris/README.md`. Une migration déjà déployée ne se modifie jamais : on en ajoute une nouvelle.
- Priorités : aucune survente, aucun billet sans paiement confirmé, aucun double débit, montants calculés côté serveur, reprises sans effet double.
- Reproduis un défaut par un test avant de l'affirmer. Contrôles : `npm test` et `npx tsc -p .`.
- Chaque constat : gravité, fichier et ligne, scénario exact, correction proposée.
