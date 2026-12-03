/* Espace Ministère de l'Agriculture (MASAE) – autorité contractante */
(function () {
  'use strict';
  const D = window.COSIAS_DATA, F = App.fmt, esc = App.esc, I = App.icon;
  const B = '#/ministere';
  const crumb = (l) => [{ l: 'Accueil', go: B }, { l }];

  function stats() {
    const db = App.db;
    const fl = db.fleet, tr = fl.filter((e) => e.type === 'Tracteur');
    const ok = fl.filter((e) => e.statut === 'En mission' || e.statut === 'Disponible').length;
    const hrsAtt = db.attestations.filter((a) => a.heures).reduce((s, a) => s + a.heures, 0);
    const paid = db.attestations.filter((a) => a.statut === 'Payée').reduce((s, a) => s + a.forfait - a.penalite, 0);
    return {
      agrees: db.farmers.filter((f) => f.statut === 'Agréé').length,
      aInstruire: db.demandes.filter((d) => d.statut === 'Soumise' || d.statut === 'En instruction').length,
      dispo: 100 * ok / fl.length, tracteurs: tr.length, moto: fl.length - tr.length, hrsAtt, paid,
      attAValider: db.attestations.filter((a) => a.statut === 'Soumise au MASAE').length,
      aPayer: db.attestations.filter((a) => a.statut === 'Validée – à payer').length,
      recl: db.reclamations.filter((r) => r.statut !== 'Résolue').length,
      ha: db.resas.filter((r) => ['Réalisée', 'Attestée'].includes(r.statut)).reduce((s, r) => s + r.ha, 0),
      femmes: db.farmers.filter((f) => f.femmes).length,
      quotaA: db.quotas.reduce((s, q) => s + q.attribue, 0), quotaC: db.quotas.reduce((s, q) => s + q.consomme, 0),
    };
  }

  App.spaces.ministere = (p) => {
    const [app, id] = p;
    if (!app) return home();
    const v = { 'tableau-de-bord': dashboard, agrements: agrements, agriculteurs: agriculteurs, quotas: quotas, attestations: attestations, forfait: forfait, qualite: qualite, reclamations: reclamations, flotte: flotte, prestations: prestations, contrat: contrat }[app];
    return v ? v(id) : home();
  };

  function home() {
    const s = stats(); const a = App.account();
    return App.launchpad('Bonjour ' + esc(a.name.split(' ')[0]), [
      { title: 'Pilotage du contrat PPP', tiles: [
        { title: 'Tableau de bord PPP', sub: 'Vue consolidée', go: B + '/tableau-de-bord', spark: App.spark([6.2, 5.4, 7.9, 11.8, 16.5, 27.4, 31.8], '#0a6b3d'), icon: 'chart', foot: 'Heures attestées par mois (k)' },
        { title: 'Contrat & procédure OIPR', sub: 'Loi 2021-23 · Décret 2021-1443', go: B + '/contrat', kpi: '5', unit: 'ans', icon: 'doc', foot: 'Forfait 12 Mds FCFA / an' },
        { title: 'Qualité de service (SLA)', sub: 'Disponibilité de la flotte', go: B + '/qualite', kpi: F.n(s.dispo, 1), unit: '%', kc: s.dispo >= 90 ? 'pos' : 'crit', icon: 'gauge', foot: 'Seuil contractuel : 90 %' },
        { title: 'Flotte par région', sub: '5 zones agroécologiques', go: B + '/flotte', kpi: F.n(s.tracteurs), unit: 'tracteurs', icon: 'map', foot: F.n(s.moto) + ' motoculteurs' },
      ] },
      { title: 'Bénéficiaires', tiles: [
        { title: 'Demandes d’agrément', sub: 'À instruire', go: B + '/agrements', kpi: s.aInstruire, kc: s.aInstruire ? 'crit' : '', icon: 'users', foot: 'SDDR → DMER', badge: s.aInstruire ? 'Nouveau' : '' },
        { title: 'Agriculteurs agréés', sub: 'Producteurs, GIE, coopératives', go: B + '/agriculteurs', kpi: F.n(s.agrees), icon: 'leaf', foot: F.n(s.femmes) + ' structures féminines' },
        { title: 'Heures subventionnées', sub: 'Enveloppes régionales', go: B + '/quotas', kpi: F.n(100 * s.quotaC / s.quotaA), unit: '% consommé', icon: 'clock', foot: F.n(s.quotaC) + ' h / ' + F.n(s.quotaA) + ' h' },
        { title: 'Réclamations usagers', sub: 'Ouvertes ou en traitement', go: B + '/reclamations', kpi: s.recl, kc: s.recl > 10 ? 'neg' : 'crit', icon: 'msg', foot: 'Délai cible : 5 jours' },
      ] },
      { title: 'Service fait et paiement', tiles: [
        { title: 'Attestations de service fait', sub: 'Relevés mensuels COSIAS', go: B + '/attestations', kpi: s.attAValider, kc: s.attAValider ? 'crit' : 'pos', unit: 'à valider', icon: 'check', foot: s.aPayer + ' validée(s) à payer' },
        { title: 'Paiement du forfait', sub: 'Échéancier 2027', go: B + '/forfait', kpi: F.n(s.paid / 1e9, 2), unit: 'Mds payés', icon: 'money', foot: 'sur ' + F.n(12) + ' Mds FCFA' },
        { title: 'Prestations réalisées', sub: 'Toutes régions', go: B + '/prestations', kpi: F.n(s.ha), unit: 'ha', icon: 'tractor', foot: 'Surfaces mécanisées (échantillon)' },
      ] },
    ]);
  }

  function dashboard() {
    const s = stats(), db = App.db;
    const att = db.attestations.filter((a) => a.heures);
    const byReg = D.REGIONS.map((r) => ({ l: r.name, v: db.resas.filter((x) => x.region === r.name && ['Réalisée', 'Attestée'].includes(x.statut)).reduce((a, x) => a + x.ha, 0), c: r.color }));
    const types = ['Individuel', 'GIE', 'Coopérative'].map((t, i) => ({ l: t, v: db.farmers.filter((f) => f.type === t).length, c: ['#0070f2', '#30914c', '#e76500'][i] }));
    return App.head(crumb('Tableau de bord PPP'), 'Tableau de bord du PPP de mécanisation', 'Autorité contractante : MASAE · Opérateur : SPV COSIAS · Année 1 d’exploitation (2027)') +
      App.kpis([
        { l: 'Forfait 2027 payé', v: F.mds(s.paid), f: 'sur 12,00 Mds engagés' },
        { l: 'Heures attestées (cumul)', v: F.n(s.hrsAtt), f: 'janvier – juillet 2027' },
        { l: 'Agriculteurs agréés', v: F.n(s.agrees), f: s.aInstruire + ' demandes en instruction' },
        { l: 'Disponibilité flotte', v: F.pct(s.dispo, 1), f: 'SLA ≥ 90 %', c: s.dispo >= 90 ? '#256f3a' : '#aa5f00' },
      ]) +
      `<div class="grid g2"><div class="card"><h3>Heures de mécanisation attestées par mois</h3>${App.bars(att.map((a) => ({ l: a.mois.slice(0, 4), v: a.heures })), { color: '#0a6b3d', unit: 'h' })}</div>
       <div class="card"><h3>Surfaces mécanisées par région (ha, prestations réalisées)</h3>${App.bars(byReg, { unit: 'ha' })}</div>
       <div class="card"><h3>Typologie des bénéficiaires</h3>${App.donut(types, { label: F.n(db.farmers.length), sub: 'bénéficiaires' })}</div>
       <div class="card"><h3>Consommation des heures subventionnées</h3>${db.quotas.map((q) => `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between"><b>${esc(q.region)}</b><span class="muted small">${F.n(q.consomme)} / ${F.n(q.attribue)} h</span></div>${App.bar(q.consomme, q.attribue, q.consomme / q.attribue > .85 ? 'crit' : 'pos')}</div>`).join('')}</div></div>
       <div class="strip info">Indicateurs contractuels issus du modèle financier V4 (scénario Base) : taux d’utilisation 85 % en année 1, 98 % à partir de l’année 3, 120 jours travaillés par an.</div>`;
  }

  function agrements(id) {
    const db = App.db;
    if (id) return agrementDetail(db.demandes.find((d) => d.id === id));
    const a = App.account();
    const rows = a.region ? db.demandes.filter((d) => d.region === a.region) : db.demandes;
    const L = App.list({ key: 'm-agr', title: 'Demandes d’agrément', rows,
      search: (r) => r.id + r.nom + r.commune, go: (r) => App.go(B + '/agrements/' + r.id),
      filters: [{ id: 'st', label: 'Statut', opts: ['Soumise', 'En instruction', 'Approuvée', 'Rejetée'], get: (r) => r.statut }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }, { id: 'ty', label: 'Type', opts: ['Individuel', 'GIE', 'Coopérative'], get: (r) => r.type }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Demandeur', v: (r) => esc(r.nom) + `<div class="small muted">${r.type}</div>` }, { h: 'Région / commune', v: (r) => esc(r.region) + `<div class="small muted">${esc(r.commune)}</div>` },
        { h: 'Culture', v: (r) => esc(r.culture) }, { h: 'Superficie (ha)', num: 1, v: (r) => F.n(r.sup) }, { h: 'Déposée le', v: (r) => F.d(r.date) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Demandes d’agrément'), 'Demandes d’agrément', a.region ? 'Périmètre : SDDR ' + esc(a.region) : 'Instruction SDDR puis décision DMER') + L.html, after: L.after };
  }
  function agrementDetail(d) {
    if (!d) return '<div class="empty">Demande introuvable.</div>';
    const open = d.statut === 'Soumise' || d.statut === 'En instruction';
    const acc = App.account();
    const isSddr = !!acc.region;
    const actions = open ? (isSddr && d.statut === 'Soumise' ? `<button class="btn accept" data-a="avis">Émettre l’avis SDDR</button>` :
      `<button class="btn accept" data-a="ok">Approuver l’agrément</button><button class="btn reject" data-a="ko">Rejeter</button>${d.statut === 'Soumise' ? '<button class="btn" data-a="instr">Mettre en instruction</button>' : ''}`) : '';
    const tl = [{ t: 'Demande déposée', d: F.d(d.date), cls: 'done' }, { t: 'Avis SDDR ' + (d.avisSddr ? ': ' + d.avisSddr : '(en attente)'), d: d.avisSddr ? 'Service départemental' : '', cls: d.avisSddr ? 'done' : '' },
      { t: d.statut === 'Approuvée' ? 'Agrément accordé par la DMER' : d.statut === 'Rejetée' ? 'Demande rejetée : ' + d.motif : 'Décision DMER', d: '', cls: d.statut === 'Approuvée' ? 'done' : d.statut === 'Rejetée' ? 'late' : '' }];
    return { html: App.objectPage({ crumbs: [{ l: 'Accueil', go: B }, { l: 'Demandes d’agrément', go: B + '/agrements' }, { l: d.id }], title: esc(d.nom), sub: d.id + ' · ' + d.type, status: d.statut, actions,
      attrs: [['Région', esc(d.region)], ['Superficie', F.n(d.sup) + ' ha', 1], ['Quota d’heures proposé', F.n(d.quotaPropose) + ' h', 1], ['Avis SDDR', esc(d.avisSddr || '—')]],
      sections: [{ t: 'Demandeur', html: App.fields([['Type', d.type], ['Nom / raison sociale', esc(d.nom)], ['Téléphone', esc(d.tel)], ['Commune', esc(d.commune)], ['Culture principale', esc(d.culture)], ['Membres', F.n(d.membres)]]) },
        { t: 'Pièces justificatives', html: d.pieces.map((p) => `<div style="padding:6px 0">${I('doc', 16)} ${esc(p)} <span class="status s-pos" style="margin-left:8px">Reçue</span></div>`).join('') },
        { t: 'Circuit de décision', html: App.timeline(tl) },
        { t: 'Règles d’éligibilité (rappel)', html: `<ul class="small"><li>Exploitation située dans une des 5 zones de la Phase 1 (Thiès, Kaolack, Saint-Louis, Tambacounda, Ziguinchor).</li><li>Quota indicatif : environ 4 heures par hectare et par campagne, plus 20 heures de base.</li><li>Priorité aux petits producteurs, aux femmes et aux jeunes (objectif du projet).</li><li>Part État : 50 % du tarif horaire, imputée sur le forfait annuel ; le reste est payé par l’usager (mobile money, coopérative).</li></ul>` }] }),
      after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'instr') { d.statut = 'En instruction'; App.log('Demande mise en instruction', d.id); App.save(); App.toast('Demande mise en instruction'); App.render(); }
        if (a === 'avis') App.dialog({ title: 'Avis du SDDR', body: `<div class="field"><label>Avis</label><select data-v><option>Favorable</option><option>Favorable sous réserve de visite terrain</option><option>Défavorable</option></select></div>`, ok: 'Transmettre à la DMER', onOk: (dl) => { d.avisSddr = dl.querySelector('[data-v]').value; d.statut = 'En instruction'; App.log('Avis SDDR émis', d.id); App.save(); App.toast('Avis transmis à la DMER'); App.render(); } });
        if (a === 'ok') App.dialog({ title: 'Approuver l’agrément', body: `<p>Un numéro d’agrément sera attribué à <b>${esc(d.nom)}</b> et un SMS de confirmation lui sera envoyé.</p><div class="field"><label>Quota d’heures subventionnées pour la campagne</label><input class="input" type="number" data-q value="${d.quotaPropose}"></div>`, ok: 'Approuver', okClass: 'primary', onOk: (dl) => {
          const q = +dl.querySelector('[data-q]').value || d.quotaPropose; d.statut = 'Approuvée';
          const nid = 'AGR-27-' + String(App.db.farmers.length + 1).padStart(5, '0');
          App.db.farmers.push({ id: nid, nom: d.nom, type: d.type, region: d.region, commune: d.commune, culture: d.culture, sup: d.sup, membres: d.membres, tel: d.tel, quota: q, used: 0, femmes: /femme/i.test(d.nom), statut: 'Agréé', dateAgr: D.DEMO_DATE, cni: '—' });
          const qq = App.db.quotas.find((x) => x.region === d.region); if (qq) { qq.attribue += q; qq.agriculteurs++; }
          App.db.notifications.cosias.unshift({ t: 'Nouvel agriculteur agréé : ' + d.nom + ' (' + nid + ')', d: F.d(D.DEMO_DATE) });
          App.log('Agrément accordé ' + nid, d.id); App.save(); App.toast('Agrément ' + nid + ' accordé'); App.render(); } });
        if (a === 'ko') App.dialog({ title: 'Rejeter la demande', body: `<div class="field"><label>Motif du rejet</label><select data-m><option>Pièces justificatives incomplètes</option><option>Exploitation hors zone de couverture Phase 1</option><option>Doublon avec un agrément existant</option></select></div>`, ok: 'Rejeter', okClass: 'reject', onOk: (dl) => { d.statut = 'Rejetée'; d.motif = dl.querySelector('[data-m]').value; App.log('Demande rejetée', d.id); App.save(); App.toast('Demande rejetée'); App.render(); } });
      }) };
  }

  function agriculteurs(id) {
    const db = App.db;
    if (id) {
      const f = db.farmers.find((x) => x.id === id); if (!f) return '<div class="empty">Introuvable</div>';
      const rs = db.resas.filter((r) => r.farmerId === f.id);
      return { html: App.objectPage({ crumbs: [{ l: 'Accueil', go: B }, { l: 'Agriculteurs agréés', go: B + '/agriculteurs' }, { l: f.id }], title: esc(f.nom), sub: f.id + ' · ' + f.type + ' · agréé le ' + F.d(f.dateAgr), status: f.statut,
        actions: f.statut === 'Agréé' ? '<button class="btn reject" data-s>Suspendre l’agrément</button>' : '<button class="btn accept" data-s>Réactiver</button>',
        attrs: [['Région', esc(f.region)], ['Superficie', F.n(f.sup) + ' ha', 1], ['Quota', F.n(f.quota) + ' h', 1], ['Consommé', F.n(f.used) + ' h', 1]],
        sections: [{ t: 'Informations', html: App.fields([['Commune', esc(f.commune)], ['Culture principale', esc(f.culture)], ['Membres', F.n(f.membres)], ['Téléphone', esc(f.tel)], ['Structure féminine', f.femmes ? 'Oui' : 'Non']]) },
          { t: 'Heures subventionnées', html: App.bar(f.used, f.quota, 'pos') + `<p class="small muted">${F.n(f.quota - f.used)} heures restantes sur la campagne.</p>` },
          { t: 'Prestations (' + rs.length + ')', html: rs.length ? `<table><tr><th>Réf.</th><th>Opération</th><th>Date</th><th class="num">Heures</th><th>Statut</th></tr>${rs.map((r) => `<tr><td>${r.id}</td><td>${esc(r.operation)}</td><td>${F.d(r.date)}</td><td class="num">${r.heuresReelles || r.heures}</td><td>${App.status(r.statut)}</td></tr>`).join('')}</table>` : '<div class="muted">Aucune prestation.</div>' }] }),
        after: (root) => { const b = root.querySelector('[data-s]'); b.onclick = () => { f.statut = f.statut === 'Agréé' ? 'Suspendu' : 'Agréé'; App.log('Statut agrément : ' + f.statut, f.id); App.save(); App.toast('Statut mis à jour'); App.render(); }; } };
    }
    const L = App.list({ key: 'm-farm', title: 'Agriculteurs agréés', rows: db.farmers, search: (r) => r.id + r.nom + r.commune, go: (r) => App.go(B + '/agriculteurs/' + r.id),
      filters: [{ id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }, { id: 'ty', label: 'Type', opts: ['Individuel', 'GIE', 'Coopérative'], get: (r) => r.type }, { id: 'st', label: 'Statut', opts: ['Agréé', 'Suspendu'], get: (r) => r.statut }],
      cols: [{ h: 'N° agrément', v: (r) => `<b>${r.id}</b>` }, { h: 'Bénéficiaire', v: (r) => esc(r.nom) + `<div class="small muted">${r.type}${r.femmes ? ' · femmes' : ''}</div>` }, { h: 'Région', v: (r) => esc(r.region) + `<div class="small muted">${esc(r.commune)}</div>` }, { h: 'Culture', v: (r) => esc(r.culture) },
        { h: 'Sup. (ha)', num: 1, v: (r) => F.n(r.sup) }, { h: 'Heures (conso / quota)', v: (r) => `<div style="min-width:120px">${App.bar(r.used, r.quota)}<span class="small muted">${r.used} / ${r.quota} h</span></div>` }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Agriculteurs agréés'), 'Agriculteurs agréés', 'Registre des bénéficiaires des heures subventionnées') + L.html, after: L.after };
  }

  function quotas() {
    const db = App.db, can = App.can('quota');
    const tot = db.quotas.reduce((s, q) => s + q.enveloppe, 0);
    return { html: App.head(crumb('Heures subventionnées'), 'Enveloppes d’heures subventionnées – campagne 2027', 'Répartition régionale des heures acquises au titre du forfait') +
      App.kpis([{ l: 'Enveloppe nationale', v: F.n(tot) + ' h', f: 'heures tracteur-équivalent' }, { l: 'Attribuée aux agriculteurs', v: F.n(db.quotas.reduce((s, q) => s + q.attribue, 0)) + ' h' }, { l: 'Consommée', v: F.n(db.quotas.reduce((s, q) => s + q.consomme, 0)) + ' h' }, { l: 'Part État par heure', v: '50 %', f: 'modèle financier V4' }]) +
      `<div class="table-wrap"><div class="table-toolbar"><span class="tt">Enveloppes régionales</span></div><table><tr><th>Région</th><th>Zone</th><th class="num">Agriculteurs</th><th class="num">Enveloppe (h)</th><th class="num">Attribuée (h)</th><th class="num">Consommée (h)</th><th>Taux de consommation</th><th></th></tr>
      ${db.quotas.map((q, i) => `<tr><td><b>${esc(q.region)}</b></td><td class="muted">${esc(q.zone)}</td><td class="num">${F.n(q.agriculteurs)}</td><td class="num">${F.n(q.enveloppe)}</td><td class="num">${F.n(q.attribue)}</td><td class="num">${F.n(q.consomme)}</td><td style="min-width:140px">${App.bar(q.consomme, q.enveloppe, q.consomme / q.enveloppe > .8 ? 'crit' : 'pos')}<span class="small muted">${F.n(100 * q.consomme / q.enveloppe)} %</span></td><td>${can ? `<button class="btn" data-q="${i}">Ajuster</button>` : ''}</td></tr>`).join('')}</table></div>
      <div class="strip info">Hypothèse de démonstration : enveloppe = 340 heures par tracteur affecté à la région. Le contrat définitif fixera le volume d’heures correspondant au forfait de 12 Mds FCFA.</div>`,
      after: (root) => root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { const q = db.quotas[+b.dataset.q];
        App.dialog({ title: 'Ajuster l’enveloppe – ' + q.region, body: `<div class="field"><label>Nouvelle enveloppe (heures)</label><input class="input" type="number" data-v value="${q.enveloppe}"></div>`, ok: 'Enregistrer', onOk: (dl) => { q.enveloppe = +dl.querySelector('[data-v]').value || q.enveloppe; App.log('Enveloppe ajustée ' + q.region, F.n(q.enveloppe) + ' h'); App.save(); App.toast('Enveloppe mise à jour'); App.render(); } }); }) };
  }

  function attestations(id) {
    const db = App.db;
    if (id) {
      const a = db.attestations.find((x) => x.id === id); if (!a) return '<div class="empty">Introuvable</div>';
      const acts = (a.statut === 'Soumise au MASAE' && App.can('attestation') && App.account().login === 'masae.dmer') ? '<button class="btn accept" data-a="ok">Valider le service fait</button><button class="btn reject" data-a="ko">Retourner à COSIAS</button>'
        : (a.statut === 'Validée – à payer' && App.can('paiement')) ? '<button class="btn primary" data-a="pay">Ordonnancer le paiement</button>' : '';
      return { html: App.objectPage({ crumbs: [{ l: 'Accueil', go: B }, { l: 'Attestations de service fait', go: B + '/attestations' }, { l: a.id }], title: 'Attestation de service fait – ' + a.mois, sub: a.id + ' · émise par la SPV COSIAS', status: a.statut, actions: acts,
        attrs: [['Heures réalisées', F.n(a.heures) + ' h', 1], ['Prestations', F.n(a.prestations), 1], ['Disponibilité flotte', a.dispo ? a.dispo + ' %' : '—', 1], ['Montant net', F.fcfa(a.forfait - a.penalite)]],
        sections: [{ t: 'Décompte', html: `<table><tr><td>Quote-part mensuelle du forfait (12 Mds / 12)</td><td class="num">${F.fcfa(a.forfait)}</td></tr><tr><td>Pénalités de performance (SLA disponibilité / délais)</td><td class="num" style="color:var(--neg)">− ${F.fcfa(a.penalite)}</td></tr><tr><td><b>Net à payer</b></td><td class="num"><b>${F.fcfa(a.forfait - a.penalite)}</b></td></tr></table>` },
          { t: 'Indicateurs de performance', html: App.fields([['Agriculteurs servis', F.n(a.agriculteurs)], ['Heures GPS certifiées', F.n(Math.round(a.heures * .97))], ['Écart déclaratif / GPS', '3 %'], ['Disponibilité', a.dispo ? a.dispo + ' % (seuil 90 %)' : '—'], ['Réclamations reçues', String(Math.round(a.prestations / 300))]]) },
          { t: 'Circuit', html: App.timeline([{ t: 'Soumise par COSIAS', d: F.d(a.soumis), cls: a.soumis ? 'done' : '' }, { t: 'Validée par la DMER', d: F.d(a.valide), cls: a.valide ? 'done' : '' }, { t: 'Paiement ordonnancé par la DAF', d: F.d(a.paye), cls: a.paye ? 'done' : '' }]) }] }),
        after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
          if (b.dataset.a === 'ok') App.dialog({ title: 'Valider le service fait', body: `Confirmez-vous le service fait de <b>${a.mois}</b> pour un montant net de <b>${F.fcfa(a.forfait - a.penalite)}</b> ?`, ok: 'Valider', onOk: () => { a.statut = 'Validée – à payer'; a.valide = D.DEMO_DATE; App.db.notifications.cosias.unshift({ t: 'Attestation ' + a.mois + ' validée par le MASAE', d: F.d(D.DEMO_DATE) }); App.log('Service fait validé', a.id); App.save(); App.toast('Attestation validée, transmise à la DAF'); App.render(); } });
          if (b.dataset.a === 'ko') App.dialog({ title: 'Retourner l’attestation', body: '<div class="field"><label>Observation</label><textarea data-o>Justifier l’écart entre heures déclarées et heures GPS.</textarea></div>', ok: 'Retourner', okClass: 'reject', onOk: () => { a.statut = 'En cours de période'; a.soumis = null; App.log('Attestation retournée', a.id); App.save(); App.toast('Attestation retournée à COSIAS'); App.render(); } });
          if (b.dataset.a === 'pay') App.dialog({ title: 'Ordonnancer le paiement', body: `Paiement de <b>${F.fcfa(a.forfait - a.penalite)}</b> sur le compte séquestre de la SPV COSIAS.`, ok: 'Ordonnancer', onOk: () => { a.statut = 'Payée'; a.paye = D.DEMO_DATE; App.log('Paiement ordonnancé', a.id); App.save(); App.toast('Paiement ordonnancé'); App.render(); } });
        }) };
    }
    const L = App.list({ key: 'm-att', title: 'Attestations 2027', rows: db.attestations, search: (r) => r.id + r.mois, go: (r) => App.go(B + '/attestations/' + r.id),
      filters: [{ id: 'st', label: 'Statut', opts: ['Payée', 'Validée – à payer', 'Soumise au MASAE', 'En cours de période', 'À venir'], get: (r) => r.statut }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Période', v: (r) => r.mois }, { h: 'Heures', num: 1, v: (r) => r.heures ? F.n(r.heures) : '—' }, { h: 'Disponibilité', num: 1, v: (r) => r.dispo ? r.dispo + ' %' : '—' }, { h: 'Pénalités', num: 1, v: (r) => r.penalite ? F.m(r.penalite, 1) : '—' }, { h: 'Net (FCFA)', num: 1, v: (r) => F.n(r.forfait - r.penalite) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Attestations de service fait'), 'Attestations de service fait', 'Relevés mensuels soumis par COSIAS, validés par la DMER, payés par la DAF') + L.html, after: L.after };
  }

  function forfait() {
    const db = App.db; const paid = db.attestations.filter((a) => a.statut === 'Payée');
    const pTot = paid.reduce((s, a) => s + a.forfait - a.penalite, 0), pen = db.attestations.reduce((s, a) => s + a.penalite, 0);
    return App.head(crumb('Paiement du forfait'), 'Paiement du forfait annuel – 2027', 'Forfait non indexé de 12 Mds FCFA HT par an, soit 60 Mds FCFA sur 5 ans') +
      App.kpis([{ l: 'Forfait annuel', v: '12,00 Mds', f: '1,00 Md par mois' }, { l: 'Payé à date', v: F.mds(pTot), f: paid.length + ' mensualités' }, { l: 'Pénalités appliquées', v: F.m(pen, 1), f: 'FCFA' }, { l: 'Reste à payer 2027', v: F.mds(12e9 - pTot - pen) }]) +
      `<div class="grid g2"><div class="card"><h3>Échéancier mensuel (M FCFA)</h3>${App.bars(db.attestations.map((a) => ({ l: a.mois.slice(0, 3), v: (a.forfait - a.penalite) / 1e6, c: a.statut === 'Payée' ? '#30914c' : a.statut.startsWith('Validée') || a.statut.startsWith('Soumise') ? '#e76500' : '#bcc3ca' })), { fmt: (v) => F.n(v) })}
      <div class="chart-legend"><span><i style="background:#30914c"></i>Payée</span><span><i style="background:#e76500"></i>En validation</span><span><i style="background:#bcc3ca"></i>À venir</span></div></div>
      <div class="card"><h3>Engagement pluriannuel de l’État</h3><table><tr><th>Année</th><th class="num">Forfait (Mds)</th><th>Statut</th></tr>${D.MODEL.years.map((y, i) => `<tr><td>${y}</td><td class="num">12,00</td><td>${App.status(i === 0 ? 'En cours' : 'Planifiée')}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>60,00</b></td><td></td></tr></table>
      <div class="strip warn">Garanties prévues : cession des créances du contrat PPP aux prêteurs, compte séquestre et cascade des flux (waterfall).</div></div></div>`;
  }

  function qualite() {
    const db = App.db; const s = stats();
    const recl = db.reclamations; const res = recl.filter((r) => r.statut === 'Résolue');
    const notes = db.resas.filter((r) => r.note); const moy = notes.reduce((a, r) => a + r.note, 0) / (notes.length || 1);
    const rows = [
      ['Disponibilité de la flotte', '≥ 90 %', F.pct(s.dispo, 1), s.dispo >= 90 ? 'Conforme' : 'À surveiller'],
      ['Délai moyen d’intervention après réservation', '≤ 5 jours', '3,8 jours', 'Conforme'],
      ['Traitement des réclamations', '≤ 5 jours', F.n(res.reduce((a, r) => a + r.delai, 0) / (res.length || 1), 1) + ' jours', 'Conforme'],
      ['Satisfaction usagers (note /5)', '≥ 4,0', F.n(moy, 2), moy >= 4 ? 'Conforme' : 'À surveiller'],
      ['Tracteurs équipés d’un GPS actif', '100 %', F.pct(100 * db.fleet.filter((e) => e.gps === 'Actif').length / db.fleet.filter((e) => e.type === 'Tracteur').length, 1), 'À surveiller'],
      ['Révisions préventives à l’heure', '≥ 95 %', '96,4 %', 'Conforme'],
    ];
    const reg = D.REGIONS.map((r) => { const f = db.fleet.filter((e) => e.region === r.name); return { l: r.name, v: Math.round(1000 * f.filter((e) => e.statut === 'En mission' || e.statut === 'Disponible').length / f.length) / 10, c: r.color }; });
    return App.head(crumb('Qualité de service'), 'Qualité de service et indicateurs SLA', 'Supervision et contrôle de la qualité des services rendus par l’opérateur') +
      `<div class="table-wrap" style="margin-bottom:16px"><table><tr><th>Indicateur</th><th>Cible contractuelle</th><th>Réalisé</th><th>Évaluation</th></tr>${rows.map((r) => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${App.status(r[3])}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Disponibilité de la flotte par région (%)</h3>${App.bars(reg, { fmt: (v) => F.n(v, 1) })}</div>
      <div class="strip info">Les cibles affichées sont des propositions pour l’annexe de performance du contrat ; elles devront être arrêtées dans le rapport d’évaluation préalable.</div>`;
  }

  function reclamations() {
    const db = App.db;
    const L = App.list({ key: 'm-rec', title: 'Réclamations', rows: db.reclamations, search: (r) => r.id + r.farmer + r.objet,
      filters: [{ id: 'st', label: 'Statut', opts: ['Ouverte', 'En traitement', 'Résolue'], get: (r) => r.statut }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Agriculteur', v: (r) => esc(r.farmer) }, { h: 'Région', v: (r) => esc(r.region) }, { h: 'Objet', v: (r) => esc(r.objet) }, { h: 'Prestation', v: (r) => r.resa }, { h: 'Date', v: (r) => F.d(r.date) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Réclamations'), 'Réclamations des usagers', 'Suivi en lecture seule ; le traitement est assuré par COSIAS') + L.html, after: L.after };
  }

  function flotte() {
    const db = App.db;
    return App.head(crumb('Flotte par région'), 'Flotte par région', 'Déploiement Phase 1 : centre principal de Thiès et 4 centres régionaux de maintenance') +
      `<div class="region-grid">${D.REGIONS.map((r) => { const f = db.fleet.filter((e) => e.region === r.name); const t = f.filter((e) => e.type === 'Tracteur').length;
        const st = (s) => f.filter((e) => e.statut === s).length;
        return `<div class="region"><div class="n" style="color:${r.color}">${r.name}</div><div class="z">${esc(r.zone)}</div><div style="font-size:28px;font-weight:300;margin:10px 0 0">${t}</div><div class="small muted">tracteurs · ${f.length - t} motoculteurs</div>
          <div style="margin-top:10px" class="small">${App.status('En mission')} ${st('En mission')}<br>${App.status('Disponible')} ${st('Disponible')}<br>${App.status('En maintenance')} ${st('En maintenance')}<br>${App.status('Immobilisé')} ${st('Immobilisé')}</div><div class="small muted" style="margin-top:8px">${esc(r.centre)}</div></div>`; }).join('')}</div>
      <div class="card" style="margin-top:16px"><h3>Répartition par puissance</h3>${App.donut(D.TARIFS.map((t, i) => ({ l: t.label, v: db.fleet.filter((e) => e.code === t.code).length, c: ['#0070f2', '#30914c', '#e76500', '#7858ff', '#c0399f'][i] })), { label: F.n(db.fleet.length), sub: 'engins' })}</div>`;
  }

  function prestations() {
    const db = App.db;
    const L = App.list({ key: 'm-prs', title: 'Prestations', rows: db.resas, search: (r) => r.id + r.farmer + r.operation,
      filters: [{ id: 'st', label: 'Statut', opts: ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Attestée', 'Annulée'], get: (r) => r.statut }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Agriculteur', v: (r) => esc(r.farmer) }, { h: 'Région', v: (r) => esc(r.region) }, { h: 'Opération', v: (r) => esc(r.operation) + `<div class="small muted">${esc(r.engin)}</div>` }, { h: 'Date', v: (r) => F.d(r.date) }, { h: 'Ha', num: 1, v: (r) => r.ha }, { h: 'Part État (FCFA)', num: 1, v: (r) => F.n(r.partEtat) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Prestations'), 'Prestations de mécanisation', 'Toutes les prestations réalisées au profit des agriculteurs agréés') + L.html, after: L.after };
  }

  function contrat() {
    const m = D.MODEL;
    return App.head(crumb('Contrat & procédure'), 'Contrat PPP de mécanisation agricole', 'Offre d’initiative privée de réalisation (OIPR) – PPP à paiement mixte') +
      `<div class="grid g2"><div class="card"><h3>Caractéristiques</h3>${App.fields([['Autorité contractante', 'MASAE'], ['Opérateur', 'SPV COSIAS SA (capital 500 M FCFA, 5 × 20 %)'], ['Membres', 'EMG-SA (chef de file), CCBM, DIASS INDUSTRIES, OUMOU GROUP, SISMAR'], ['Cadre juridique', 'Loi n°2021-23 du 02/03/2021, Décret n°2021-1443'], ['Durée', '5 ans renouvelable'], ['Forfait État', '12 Mds FCFA HT / an, non indexé'], ['Paiement usager', 'Tarif horaire, part État 50 %'], ['Fournisseur', 'ALBAYRAK (Turquie)']])}</div>
      <div class="card"><h3>Investissement Phase 1 – ${F.mds(m.capex)}</h3><table>${m.capexDetail.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="num">${F.n(v, 2)} Mds</td></tr>`).join('')}</table>
      <p class="small muted">Financement : 80 % dette (Türk Eximbank 11,20 Mds à 4 % ; pool bancaire local 5,19 Mds à 7 %) et 20 % fonds propres (4,10 Mds).</p></div></div>
      <div class="card"><h3>Procédure et jalons</h3>${App.timeline([
        { t: 'Réunion chez le Ministre avec ALBAYRAK et Türk Eximbank', d: '27/08/2025', cls: 'done' },
        { t: 'Fiche projet, OIPR et modèle financier V4', d: '12/05/2026', cls: 'done' },
        { t: 'Revue à la DMER : avancement estimé à 80-90 %', d: '19/05/2026', cls: 'done' },
        { t: 'Dépôt officiel de l’OIPR (réf. COSIAS/AC/2026/001)', d: '27/07/2026 · reçue le 11/08/2026', cls: 'done' },
        { t: 'Lettre de relance (réf. COSIAS/AC/2026/002)', d: '23/09/2026', cls: 'done' },
        { t: 'Accusé de réception du MASAE (délai légal : 30 jours)', d: 'Simulation', cls: 'sim' },
        { t: 'Décision du MASAE (120 jours) puis avis de l’UNAPPP (45 jours)', d: 'Simulation', cls: 'sim' },
        { t: 'Signature du contrat, closing financier, livraison de la flotte', d: 'Simulation', cls: 'sim' },
        { t: 'Année 1 d’exploitation – campagne 2027', d: 'Scénario de la démonstration', cls: 'sim' }])}</div>`;
  }
})();
