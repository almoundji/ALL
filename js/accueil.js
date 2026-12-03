/* Plateforme usagers : page d'accueil publique « Sunu Allô Tracteur » */
(function () {
  'use strict';
  const D = window.COSIAS_DATA, F = App.fmt, esc = App.esc, I = App.icon;

  const tractorSvg = `<svg viewBox="0 0 640 420" class="lp-art" role="img" aria-label="Tracteur au travail dans un champ au lever du soleil">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd36b"/><stop offset="1" stop-color="#ffefc2"/></linearGradient>
    <linearGradient id="fld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa832"/><stop offset="1" stop-color="#2f7a1f"/></linearGradient>
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e31b23"/><stop offset="1" stop-color="#a50f15"/></linearGradient></defs>
    <rect width="640" height="420" rx="28" fill="url(#sky)"/>
    <circle cx="470" cy="120" r="62" fill="#fff6d8"/><circle cx="470" cy="120" r="44" fill="#ffc21a"/>
    <path d="M0 230 Q160 190 320 215 T640 200 V420 H0Z" fill="#8cc152" opacity=".55"/>
    <path d="M0 260 Q200 225 400 250 T640 240 V420 H0Z" fill="url(#fld)"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${-40 + i * 90} 420 Q${120 + i * 55} 300 ${300 + i * 25} 262" stroke="#245e18" stroke-width="3" fill="none" opacity=".45"/>`).join('')}
    <g transform="translate(330 150)">
      <path d="M-170 132 h150" stroke="#7a4b1f" stroke-width="10" stroke-linecap="round" opacity=".5"/>
      <rect x="-92" y="96" width="56" height="12" rx="3" fill="#4a4f55"/>${[0, 1, 2, 3].map((k) => `<path d="M${-88 + k * 14} 108 l-6 22" stroke="#4a4f55" stroke-width="5" stroke-linecap="round"/>`).join('')}
      <rect x="-36" y="98" width="40" height="8" fill="#4a4f55"/>
      <path d="M0 40 h120 l22 40 v34 H0Z" fill="url(#body)"/>
      <path d="M8 -8 h70 l10 48 H8Z" fill="#1d2d3e"/><path d="M16 0 h54 l7 34 H16Z" fill="#bfe3f5"/>
      <rect x="100" y="12" width="8" height="34" rx="3" fill="#4a4f55"/>
      <rect x="120" y="56" width="22" height="10" rx="3" fill="#fdef42"/>
      <circle cx="40" cy="118" r="44" fill="#1d2d3e"/><circle cx="40" cy="118" r="22" fill="#fdef42"/><circle cx="40" cy="118" r="8" fill="#1d2d3e"/>
      <circle cx="128" cy="128" r="26" fill="#1d2d3e"/><circle cx="128" cy="128" r="12" fill="#fdef42"/>
      <ellipse cx="80" cy="166" rx="110" ry="9" fill="#1d3d12" opacity=".35"/>
    </g>
    <g fill="#245e18">${[[60, 300], [110, 330], [540, 320], [590, 290]].map(([x, y]) => `<path d="M${x} ${y} c-4 -18 6 -26 0 -40 c10 12 12 26 0 40z"/>`).join('')}</g>
  </svg>`;

  const steps = [
    ['shield', 'Je demande mon agrément', 'Individuel, GIE ou coopérative : déposez votre demande en ligne. Le service départemental (SDDR) puis la DMER l’instruisent.'],
    ['clock', 'Je reçois mes heures', 'Une fois agréé, vous recevez un quota d’heures subventionnées pour la campagne, selon votre superficie.'],
    ['calendar', 'Je réserve', 'Choisissez l’opération (labour, semis, offsetage…), la surface et la date. Le coût s’affiche tout de suite.'],
    ['tractor', 'Le tracteur arrive', 'Un conducteur formé intervient sous 5 jours. Les heures sont relevées par GPS et vous payez votre part par mobile money.'],
  ];
  const perks = [
    ['money', 'La moitié payée par l’État', 'Chaque heure est prise en charge à 50 % par l’État dans le cadre du PPP. Vous ne payez que votre part.'],
    ['tractor', 'Des tracteurs neufs', '520 tracteurs de 75 à 105 CV et 350 motoculteurs, avec charrues, offsets, semoirs et remorques.'],
    ['wrench', 'Entretien assuré', 'Un centre principal à Thiès et 4 centres régionaux pour une flotte toujours disponible.'],
    ['phone', 'Simple depuis un téléphone', 'Réservation, suivi et paiement Wave, Orange Money ou Free Money, ou via votre coopérative.'],
    ['users', 'Pour tous les producteurs', 'Petits et moyens producteurs, GIE de femmes, jeunes, coopératives : la mécanisation devient accessible.'],
    ['gauge', 'Transparent', 'Heures mesurées par GPS, prix connus d’avance, réclamations traitées sous 5 jours.'],
  ];
  const faq = [
    ['Qui peut être agréé ?', 'Tout producteur individuel, GIE ou coopérative exploitant des terres dans les 5 zones de la Phase 1 : Thiès, Kaolack, Saint-Louis, Tambacounda et Ziguinchor.'],
    ['Combien d’heures subventionnées vais-je recevoir ?', 'Le quota dépend de votre superficie : environ 4 heures par hectare et par campagne, plus 20 heures de base. Au-delà, les heures sont facturées au tarif plein.'],
    ['Comment je paie ?', 'Par mobile money (Wave, Orange Money, Free Money) ou par l’intermédiaire de votre coopérative. Vous ne payez que la part usager, soit 50 % du tarif.'],
    ['Que se passe-t-il si le tracteur tombe en panne ?', 'COSIAS remplace l’engin depuis le centre régional le plus proche. Seules les heures réellement travaillées, mesurées par GPS, sont comptées.'],
    ['Quels documents fournir ?', 'Une pièce d’identité ou un NINEA, une attestation d’exploitation (mairie ou chef de village), et un plan de parcelle ou la liste des membres pour un GIE ou une coopérative.'],
  ];

  App.views.accueil = () => {
    const t75 = D.TARIFS[0];
    return `<div class="lp">
    <header class="lp-nav"><a class="lp-brand" href="#/accueil"><span class="logo-mark">CS</span><span><b>Sunu Allô Tracteur</b><small>Service de mécanisation COSIAS</small></span></a>
      <nav><a href="#comment" data-scroll>Comment ça marche</a><a href="#avantages" data-scroll>Avantages</a><a href="#tarifs" data-scroll>Tarifs</a><a href="#regions" data-scroll>Régions</a><a href="#faq" data-scroll>Questions</a></nav>
      <div class="lp-cta"><a class="btn" href="#/inscription">Demander l’agrément</a><a class="btn primary" href="#/login/agriculteur">Se connecter</a></div></header>

    <section class="lp-hero"><div class="lp-hero-in">
      <div class="lp-hero-txt"><span class="lp-pill">${I('leaf', 16)} Campagne d’hivernage 2027 · réservations ouvertes</span>
        <h1>Un tracteur quand vous en avez besoin, l’État paie la moitié.</h1>
        <p>Labour, offsetage, semis, billonnage, transport de récolte : réservez un tracteur avec conducteur près de chez vous. Grâce au partenariat entre le Ministère de l’Agriculture et COSIAS, chaque heure est subventionnée à 50 %.</p>
        <div class="lp-hero-cta"><a class="btn primary lg" href="#/inscription">Devenir agriculteur agréé</a><a class="btn lg ghost-w" href="#/login/agriculteur">J’ai déjà un compte</a></div>
        <div class="lp-mini"><div><b>${F.n(t75.tarif / 2)} FCFA</b><span>votre part / heure (75 CV)</span></div><div><b>5 jours</b><span>délai d’intervention cible</span></div><div><b>5 régions</b><span>couvertes en Phase 1</span></div></div></div>
      <div class="lp-hero-pic">${tractorSvg}</div></div></section>

    <section class="lp-band lp-stats"><div class="lp-in lp-stat-grid">
      <div><b>520</b><span>tracteurs de 75 à 105 CV</span></div><div><b>350</b><span>motoculteurs pour bas-fonds et maraîchage</span></div><div><b>5</b><span>centres de maintenance</span></div><div><b>50 %</b><span>du prix pris en charge par l’État</span></div></div></section>

    <section class="lp-band" id="comment"><div class="lp-in"><h2 class="lp-h2">Comment ça marche</h2><p class="lp-lead">Quatre étapes, depuis votre téléphone ou avec l’aide de votre coopérative.</p>
      <div class="lp-steps">${steps.map(([ic, t, d], i) => `<div class="lp-step"><span class="lp-num">${i + 1}</span><span class="lp-ic">${I(ic, 26)}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div></div></section>

    <section class="lp-band lp-alt" id="avantages"><div class="lp-in"><h2 class="lp-h2">Pourquoi passer par Sunu Allô Tracteur</h2>
      <div class="lp-perks">${perks.map(([ic, t, d]) => `<div class="lp-perk"><span class="lp-ic">${I(ic, 24)}</span><div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}</div></div></section>

    <section class="lp-band" id="tarifs"><div class="lp-in lp-two"><div><h2 class="lp-h2">Tarifs clairs, connus d’avance</h2><p class="lp-lead">Prix publics à l’heure et part restant à votre charge.</p>
      <table class="lp-table"><tr><th>Engin</th><th class="num">Prix public</th><th class="num">Votre part</th></tr>${D.TARIFS.map((t) => `<tr><td>${t.label}</td><td class="num">${F.n(t.tarif)} FCFA/h</td><td class="num"><b>${F.n(t.tarif / 2)} FCFA/h</b></td></tr>`).join('')}</table>
      <p class="small muted">Outils attelés en supplément : offset 15 000, charrue 7 500, semoir 5 000 FCFA/h (remorque incluse).</p></div>
      <div class="lp-sim"><h3>Estimez votre coût</h3><div class="field"><label>Opération</label><select data-sop>${D.OPERATIONS.map((o) => `<option value="${o.code}">${o.label}</option>`).join('')}</select></div>
        <div class="field"><label>Surface : <b data-sv>5</b> ha</label><input type="range" min="1" max="50" value="5" data-sha></div><div data-sout></div>
        <a class="btn primary" href="#/inscription" style="width:100%;justify-content:center;margin-top:12px">Je veux réserver</a></div></div></section>

    <section class="lp-band lp-alt" id="regions"><div class="lp-in"><h2 class="lp-h2">Près de chez vous</h2><p class="lp-lead">Phase 1 : un centre principal à Thiès et quatre centres régionaux.</p>
      <div class="lp-regions">${D.REGIONS.map((r) => `<div class="lp-reg" style="--c:${r.color}"><b>${r.name}</b><span>${esc(r.zone)}</span><em>${r.tractors} tracteurs · ${r.moto} motoculteurs</em><small>${esc(r.centre)}</small></div>`).join('')}</div></div></section>

    <section class="lp-band" id="faq"><div class="lp-in lp-narrow"><h2 class="lp-h2">Questions fréquentes</h2>
      ${faq.map(([q, a]) => `<details class="lp-faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>

    <section class="lp-final"><div class="lp-in"><h2>Prêt pour la prochaine campagne ?</h2><p>Déposez votre demande d’agrément en 3 minutes.</p><div class="lp-hero-cta" style="justify-content:center"><a class="btn primary lg" href="#/inscription">Demander l’agrément</a><a class="btn lg ghost-w" href="#/login/agriculteur">Se connecter</a></div></div></section>
    <footer class="lp-foot"><div class="lp-in"><span><b>Sunu Allô Tracteur</b> · service de mécanisation agricole opéré par COSIAS dans le cadre d’un PPP avec le Ministère de l’Agriculture.</span><span>Démonstration : ce site n’est pas un site officiel de l’État du Sénégal. Données fictives.</span></div></footer></div>`;
  };

  App.views.accueilAfter = (root) => {
    root.querySelectorAll('[data-scroll]').forEach((a) => a.onclick = (e) => { e.preventDefault(); const t = root.querySelector(a.getAttribute('href')); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - 70, behavior: 'smooth' }); });
    const op = root.querySelector('[data-sop]'), ha = root.querySelector('[data-sha]');
    const draw = () => {
      const o = D.OPERATIONS.find((x) => x.code === op.value), t = D.TARIFS.find((x) => x.code === o.engin), ou = D.OUTILS.find((x) => x.code === o.outil);
      const h = Math.max(2, Math.round(+ha.value * o.hHa)), tot = h * (t.tarif + (ou ? ou.tarif : 0));
      root.querySelector('[data-sv]').textContent = ha.value;
      root.querySelector('[data-sout]').innerHTML = `<div class="lp-res"><div><span>Durée estimée</span><b>${h} h</b></div><div><span>Prix total</span><b>${F.fcfa(tot)}</b></div><div><span>Pris en charge par l’État</span><b class="pos">− ${F.fcfa(tot / 2)}</b></div><div class="big"><span>Vous payez</span><b>${F.fcfa(tot / 2)}</b></div></div>`;
    };
    op.onchange = draw; ha.oninput = draw; draw();
  };
})();
