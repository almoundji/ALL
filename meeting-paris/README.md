# Tera Meeting Pastef France

Billetterie et boutique du meeting d'Ousmane Sonko à Paris, d'après le cahier des charges. L'habillage
reprend la charte de pastef.app : vert `#006725`, rouge `#9F1A16`, police Manrope.

| Page | Rôle |
| --- | --- |
| `/` | Accueil : photo et vidéo d'arrière-plan, teaser, réservation ou liste d'alerte |
| `/programme` | Rendez-vous publics, avec réservation gratuite ; brouillons gérés dans `/admin` |
| `/delegation` | Demande de groupe (section de France ou autre pays) : chef de délégation, places, hébergement Paris ou banlieue ; suivi et points focaux dans `/admin` |
| `/direct` | Live du meeting ; coller le lien YouTube ou Facebook dans `/admin` (réglages du meeting) |
| `/ventes` | Tableau de bord, réservé à l'administrateur : places, ventes par jour, tarif, pack, article et pays, délégations, lits, réservations |
| `/billetterie` | Place (réduit, normal, VIP) associée à un pack de goodies |
| `/boutique`, `/panier` | Catalogue, tailles, retrait ou livraison, paiement |
| `/commande` | Billets avec QR code, impression, agenda |
| `/controle` | Lecture des QR codes à l'entrée (caméra ou lecteur externe) |
| `/admin` | Phase de vente, date et salle, prix, stocks, commandes, exports |

## En local

`npm install && npm run dev`, puis <http://localhost:8888>. Paiement simulé et base embarquée ; codes :
`demo-admin` et `demo-entree`. Tests : `npm test`.

## Netlify

Site séparé, « Base directory » : `meeting-paris`. La base PostgreSQL est créée par Netlify et les fichiers de
`netlify/database/migrations/` sont appliqués au déploiement. Ne jamais modifier une migration déjà appliquée.

Variables : voir `.env.example`. Tant qu'il en manque une, les commandes sont refusées et `/admin` indique laquelle.
Au premier déploiement, le site est en phase « annonce » : la vente s'ouvre depuis `/admin`.

### Stripe

`STRIPE_SECRET_KEY` suffit. Avec `MODE_DEMO=1` et une clé `sk_test_…`, le panier ouvre la vraie page de paiement
Stripe en mode test (carte `4242 4242 4242 4242`, date future, code au choix). Une clé de production est ignorée en
démonstration, et une clé de test bloque la vente hors démonstration. Les moyens de paiement (Apple Pay, PayPal…) se
choisissent dans Stripe. Si une notification se perd, le paiement est retrouvé au retour de l'acheteur ou par le
ménage exécuté toutes les 15 minutes.

### Passer de la démonstration à la vente réelle

1. Repartir d'une base vide, ou supprimer les commandes de démonstration.
2. **Stripe** : remplacer `STRIPE_SECRET_KEY` par la clé de production, redéployer, puis cliquer sur « Activer les
   notifications » dans `/admin` une fois la protection par mot de passe levée.
3. **Turnstile** (captcha) et **Resend** (e-mails, domaine d'envoi vérifié) : renseigner les clés.
4. Régler `URL_SITE`, supprimer `MODE_DEMO`, faire tourner `SESSION_SECRET` et `BILLET_SECRET`.
5. Compléter les mentions surlignées des pages légales, puis retirer leurs avertissements.
6. Lever la protection par mot de passe du site et mettre `INDEXATION=1` avant de redéployer.

### Cloudflare et DDoS

Netlify absorbe les attaques réseau et le catalogue est mis en cache au bord. L'application limite en plus les
requêtes par adresse IP et exige le captcha. Si le domaine passe **en mode proxy** par Cloudflare, mettre
une longue valeur aléatoire dans `CLOUDFLARE_SECRET` et faire ajouter par Cloudflare (Rules > Transform Rules) l'en-tête
`x-secret-cloudflare` avec cette valeur. Sans cela, tous les visiteurs partagent quelques adresses IP et seront bloqués
par la limitation. L'en-tête d'adresse IP est ignoré si la valeur ne correspond pas : il ne peut pas être falsifié.

## Fonctionnement

- Pour ne pas bloquer le stock sans payer : 10 exemplaires par article, 30 articles de boutique par commande,
  3 commandes impayées à la fois par adresse e-mail.
- Rendez-vous gratuits : 4 places par adresse e-mail. L'adresse n'est pas vérifiée par un lien de confirmation.
- Litige bancaire : les billets sont suspendus et `/admin` le signale ; ils sont rétablis si le litige est gagné.
- Changer `ADMIN_MOT_DE_PASSE` ou `CONTROLE_CODE` puis redéployer ferme les sessions ouvertes avec l'ancien.
- Effacement à la demande : délégations et inscrits depuis `/admin`. **L'effacement automatique après le meeting reste à
  ajouter, une fois les durées de conservation décidées.**
- Le stock est réservé 35 minutes pendant le paiement, dans une transaction : pas de survente. Une commande payée
  après ce délai est honorée ; si elle dépasse le stock, `/admin` la signale.
- Prix et totaux sont recalculés par le serveur. Le paiement n'est validé que par Stripe.
- Les QR codes sont signés. Changer `BILLET_SECRET` invalide tous les billets émis.
- Un remboursement **intégral** dans Stripe annule les billets et remet le stock en vente ; un remboursement
  partiel ne change rien ici.
- Le contrôle des entrées nécessite une connexion internet : prévoir un export des billets en secours.

- Les agents choisissent dans `/controle` l'entrée contrôlée : le billet d'un rendez-vous n'ouvre pas les autres.

## Contenus provisoires

Prix, quantités et packs (`/admin`), dessins des goodies (`public/js/dessins.js`), teaser
(`node scripts/teaser.cjs`, ou remplacer `public/video/teaser.mp4` et `fond.mp4`).

### Son du teaser

`node scripts/voix.cjs discours.mp4 1:23 1:34` monte sur le teaser l'extrait compris entre ces deux minutages. Pour une chanson, ajouter `musique`.
Les photos de la salle (`/images/salle-1.jpg` et `salle-2.jpg`) suivent la même règle : accord de l'exploitant requis.
Le teaser diffusé (son et date) n'est pas dans ce dépôt public : il est seulement sur le site déployé, et doit être
récupéré à `/video/teaser.mp4` avant tout nouveau déploiement.
Son actuel : « Ousmane Sonko », Abdou Guité Seck, de 0:22.4 à 0:34.4. **Autorisation écrite à obtenir avant toute
diffusion publique.** Pour revenir à un teaser muet : `node scripts/teaser.cjs`. N'utiliser
qu'un enregistrement authentique, dont les droits sont acquis ; ni voix imitée, ni phrases recomposées.
