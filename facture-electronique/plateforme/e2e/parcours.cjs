// Recette de bout en bout du Sprint 1, dans un vrai navigateur, sur la plateforme lancée par docker compose.
// Usage : node e2e/parcours.cjs [dossier-captures]
// Prérequis : docker compose up -d, Playwright installé (npm i playwright).
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORTAIL = 'http://localhost:8080';
const KEYCLOAK = 'http://localhost:8081';
const AGENTS = 'http://localhost:8090';
const MDP = 'Sprint1-demo!';
const JETON = 'jeton-interne-dev';
const captures = process.argv[2] || path.join(__dirname, 'captures');
fs.mkdirSync(captures, { recursive: true });

const resultats = [];
function verifier(nom, condition, detail = '') {
  resultats.push({ nom, ok: !!condition, detail });
  console.log(`${condition ? 'OK  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function attendre(nom, fonction, delaiMs, pasMs = 5000) {
  const fin = Date.now() + delaiMs;
  while (Date.now() < fin) {
    const v = await fonction().catch(() => null);
    if (v) return v;
    await pause(pasMs);
  }
  throw new Error(`Délai dépassé : ${nom}`);
}

async function agents(chemin) {
  const r = await fetch(AGENTS + chemin, { headers: { 'X-Jeton-Interne': JETON } });
  return r.json();
}

async function jetonAdmin() {
  const r = await fetch(`${KEYCLOAK}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: 'admin-dev' }),
  });
  return (await r.json()).access_token;
}

async function compteKeycloak(login) {
  const t = await jetonAdmin();
  const r = await fetch(`${KEYCLOAK}/admin/realms/facture/users?username=${login}&exact=true`, {
    headers: { Authorization: 'Bearer ' + t },
  });
  return (await r.json())[0];
}

async function nouvellePage(navigateur, largeur = 1280) {
  const contexte = await navigateur.newContext({ viewport: { width: largeur, height: 900 }, locale: 'fr-FR' });
  const page = await contexte.newPage();
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.erreurs.push(m.text()); });
  return { contexte, page };
}

async function connexionEntreprise(navigateur, login, capture) {
  const { contexte, page } = await nouvellePage(navigateur);
  await page.goto(PORTAIL + '/');
  await page.click('#connexion-entreprise');
  await page.waitForURL(/realms\/sentax-simulateur/);
  const surSentax = page.url().includes('/realms/sentax-simulateur/');
  if (capture) await page.screenshot({ path: path.join(captures, '02-simulateur-sentax.png') });
  await page.fill('#username', login);
  await page.fill('#password', MDP);
  await page.click('#kc-login');
  await page.waitForURL((u) => u.toString().startsWith(PORTAIL), { timeout: 20000 });
  return { contexte, page, surSentax };
}

async function connexionDgid(navigateur, login, mdp = MDP) {
  const { contexte, page } = await nouvellePage(navigateur);
  await page.goto(PORTAIL + '/');
  await page.click('#connexion-dgid');
  await page.waitForURL(/realms\/facture\/protocol/);
  await page.fill('#username', login);
  await page.fill('#password', mdp);
  await page.click('#kc-login');
  return { contexte, page };
}

(async () => {
  const navigateur = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    // 1. Page publique
    {
      const { contexte, page } = await nouvellePage(navigateur);
      await page.goto(PORTAIL + '/');
      verifier('Page publique : bandeau « Prototype non officiel »', await page.isVisible('text=Prototype non officiel'));
      await page.screenshot({ path: path.join(captures, '01-connexion.png') });
      await page.click('#lien-aide');
      verifier('Lien Aide de la page publique → guide de connexion', page.url() === PORTAIL + '/aide/connexion');
      await page.goto(PORTAIL + '/nimporte-quoi');
      verifier('Adresse inconnue sans session : renvoi vers la connexion', page.url() === PORTAIL + '/');
      await contexte.close();
    }

    // 2. Entreprise : identifiants SENTAX, tuiles, NINEA transmis par SENTAX
    {
      const { contexte, page, surSentax } = await connexionEntreprise(navigateur, 'awa.ndiaye', true);
      verifier('Entreprise : renvoi direct vers le simulateur SENTAX', surSentax);
      verifier('Entreprise : arrivée sur l’écran d’accueil', page.url() === PORTAIL + '/accueil', page.url());
      const texte = await page.textContent('main');
      verifier('Entreprise : raison sociale et NINEA venus de SENTAX',
        texte.includes('Bâtiments Ndiaye SARL') && (await page.textContent('header')).includes('NINEA 005123456'));
      verifier('Entreprise : six tuiles, dont Émettre annoncée au Sprint 2',
        (await page.locator('.tuile').count()) === 6 && (await page.textContent('#tuile-emettre')).includes('Sprint 2'));
      await page.screenshot({ path: path.join(captures, '03-accueil-entreprise.png'), fullPage: true });
      await page.goto(PORTAIL + '/nimporte-quoi');
      verifier('Page introuvable : message en français et lien Aide',
        (await page.isVisible('text=Page introuvable')) && (await page.isVisible('#lien-aide')));
      page.erreurs.length = 0;   // la page 404 visitée exprès n'est pas une erreur
      await page.goto(PORTAIL + '/accueil');
      await page.click('#tuile-aide-entreprise');
      verifier('Entreprise : la tuile Aide ouvre l’aide', page.url() === PORTAIL + '/aide');
      await page.goto(PORTAIL + '/accueil');
      await page.click('text=Se déconnecter');
      await page.waitForURL(PORTAIL + '/');
      await page.goto(PORTAIL + '/accueil');
      verifier('Déconnexion complète : l’accueil redemande la connexion', page.url() === PORTAIL + '/');
      verifier('Entreprise : aucune erreur JavaScript', page.erreurs.length === 0, page.erreurs.join(' | '));
      await contexte.close();
    }

    // 3. Entreprise sur téléphone
    {
      const { contexte, page } = await connexionEntreprise(navigateur, 'fatou.sarr');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
      verifier('Téléphone : pas de défilement horizontal', largeur <= 390, `largeur ${largeur}`);
      verifier('Comptable : pas de tuile Crédit de TVA', (await page.locator('#tuile-credit-tva').count()) === 0);
      await page.screenshot({ path: path.join(captures, '04-accueil-telephone.png'), fullPage: true });
      await contexte.close();
    }

    // 4. Entreprise suspendue, NINEA inconnu
    {
      const { contexte, page } = await connexionEntreprise(navigateur, 'moussa.ba');
      verifier('Entreprise suspendue : bandeau et émission bloquée',
        (await page.isVisible('text=Votre entreprise est suspendue')) &&
        (await page.textContent('#tuile-emettre')).includes('émission impossible'));
      await contexte.close();
      const r = await connexionEntreprise(navigateur, 'ninea.inconnu');
      verifier('NINEA absent du répertoire : accès refusé avec le motif',
        (await r.page.textContent('main')).includes('ne figure pas au répertoire'));
      await r.page.screenshot({ path: path.join(captures, '05-ninea-inconnu.png') });
      await r.contexte.close();
    }

    // 5. Agent DGID : compte professionnel
    {
      const { contexte, page } = await connexionDgid(navigateur, 'agent.controle');
      await page.waitForURL(PORTAIL + '/accueil');
      verifier('Agent DGID : tuiles DGID sans Remboursements',
        (await page.isVisible('#tuile-tableau-de-bord')) && (await page.locator('#tuile-remboursements').count()) === 0);
      await page.screenshot({ path: path.join(captures, '06-accueil-dgid.png'), fullPage: true });
      const r = await page.goto(PORTAIL + '/supervision/sante');
      verifier('Agent DGID : console de supervision refusée (403)', r.status() === 403);
      await contexte.close();
    }

    // 6. Attaque par mots de passe → proposition de l'agent Cyber → décision du responsable sécurité
    {
      for (let i = 0; i < 6; i++) {
        const { contexte, page } = await connexionDgid(navigateur, 'chef.brigade', 'mauvais-mot-de-passe');
        await page.waitForSelector('#input-error, .kc-feedback-text, [class*=alert]', { timeout: 10000 }).catch(() => {});
        await contexte.close();
      }
      const proposition = await attendre('proposition de l’agent Cyber', async () =>
        (await agents('/propositions')).find((p) => p.compte === 'chef.brigade' && p.regle === 'echecs_repetes'), 120000);
      verifier('Agent Cyber : proposition de blocage après 6 échecs', proposition.action_proposee === 'Bloquer le compte',
        proposition.constat);
      verifier('Agent Cyber : rien n’est bloqué sans décision humaine', (await compteKeycloak('chef.brigade')).enabled === true);

      const ex = await connexionDgid(navigateur, 'exploitant');
      await ex.page.waitForURL(PORTAIL + '/accueil');
      await ex.page.goto(PORTAIL + '/supervision/securite');
      verifier('Exploitant : pas de bouton de décision', (await ex.page.locator('button:has-text("Valider")').count()) === 0);
      await ex.contexte.close();

      const { contexte, page } = await connexionDgid(navigateur, 'resp.securite');
      await page.waitForURL(PORTAIL + '/accueil');
      await page.screenshot({ path: path.join(captures, '07-accueil-supervision.png'), fullPage: true });
      await page.click('#tuile-securite');
      verifier('Sécurité : chaîne du journal d’audit intacte', await page.isVisible('#chaine-intacte'));
      await page.screenshot({ path: path.join(captures, '08-securite-proposition.png'), fullPage: true });
      await page.click(`#proposition-${proposition.id} button:has-text("Valider")`);
      await page.waitForSelector('text=Blocage validé');
      verifier('Responsable sécurité : décision enregistrée', true);
      const compte = await attendre('désactivation', async () =>
        (await compteKeycloak('chef.brigade')).enabled === false, 15000, 1000);
      verifier('Après validation : l’agent Cyber a désactivé le compte', compte);
      await page.reload();
      verifier('Journal d’audit : décision inscrite, chaîne toujours intacte',
        (await page.textContent('main')).includes('DECISION') && (await page.isVisible('#chaine-intacte')));
      await contexte.close();
    }

    // 7. Panne du portail → alerte → SMS d'astreinte → retour → SMS de résolution
    {
      const avant = (await agents('/sms')).length;
      execSync('docker compose stop portail', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
      const t0 = Date.now();
      const sms = await attendre('SMS d’astreinte', async () => {
        const l = await agents('/sms');
        return l.length > avant && l[0].message.includes('ServiceIndisponible') ? l[0] : null;
      }, 180000);
      verifier('Panne : SMS envoyé à l’astreinte', true, `${Math.round((Date.now() - t0) / 1000)} s après l’arrêt : ${sms.message}`);
      execSync('docker compose start portail', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
      const resolu = await attendre('SMS de résolution', async () => {
        const l = await agents('/sms');
        return l[0].message.startsWith('[RÉSOLU]') && l[0].message.includes('Retour à la normale') ? l[0] : null;
      }, 240000);
      verifier('Retour : SMS de résolution', true, resolu.message);
      const inc = (await agents('/incidents'))[0];
      verifier('Compte rendu : incident résolu, chronologie et vérifications',
        inc.statut === 'RESOLU' && inc.compte_rendu.includes('SMS envoyé') && inc.compte_rendu.includes('docker compose ps'));

      const { contexte, page } = await connexionDgid(navigateur, 'exploitant');
      await page.waitForURL(PORTAIL + '/accueil');
      await page.click('#tuile-incidents');
      await page.click(`#incident-${inc.id} summary`);
      verifier('Écran Incidents : incident et SMS affichés',
        (await page.isVisible(`#incident-${inc.id}`)) && (await page.isVisible('#tableau-sms')));
      await page.screenshot({ path: path.join(captures, '09-incidents.png'), fullPage: true });
      // Laisser passer quelques requêtes pour mesurer le temps de réponse
      for (let i = 0; i < 15; i++) await page.goto(PORTAIL + '/accueil');
      await pause(35000);
      await page.goto(PORTAIL + '/supervision/sante');
      const p95 = await page.textContent('#indicateur-p95 .valeur');
      verifier('Écran Santé : services mesurés et temps de réponse affiché',
        (await page.locator('#tableau-services tbody tr').count()) >= 4 && p95.includes('ms'), `p95 ${p95}`);
      await page.screenshot({ path: path.join(captures, '10-sante.png'), fullPage: true });
      await page.click('#tuile-agents').catch(() => page.goto(PORTAIL + '/supervision/agents'));
      await page.goto(PORTAIL + '/supervision/agents');
      verifier('Écran Agents IA : Cyber et DevOps actifs',
        (await page.locator('.badge.ok').count()) >= 2);
      await page.screenshot({ path: path.join(captures, '11-agents.png'), fullPage: true });
      await page.click('#lien-aide');
      verifier('Lien Aide de l’écran Agents → guide des agents', page.url() === PORTAIL + '/aide/agents');
      await page.screenshot({ path: path.join(captures, '12-aide-agents.png'), fullPage: true });
      await contexte.close();
    }
  } catch (e) {
    verifier('Déroulé sans erreur', false, e.message);
  } finally {
    await navigateur.close();
  }
  const echecs = resultats.filter((r) => !r.ok);
  console.log(`\n${resultats.length - echecs.length}/${resultats.length} vérifications réussies`);
  fs.writeFileSync(path.join(captures, 'resultats.json'), JSON.stringify(resultats, null, 2));
  process.exit(echecs.length ? 1 : 0);
})();
