/* Espace COSIAS – administration de la SPV (exploitation, flotte, maintenance, facturation, finances) */
(function () {
  'use strict';
  const D = window.COSIAS_DATA, F = App.fmt, esc = App.esc, I = App.icon;
  const B = '#/cosias';
  const crumb = (...l) => [{ l: 'Accueil', go: B }].concat(l.map((x) => typeof x === 'string' ? { l: x } : x));

  App.spaces.cosias = (p) => {
    const [app, id] = p;
    const v = { cockpit, prestations, flotte, maintenance, conducteurs, centres, facturation, finances, tarifs, reclamations, utilisateurs, journal }[app];
    return v ? v(id) : home();
  };

  function home() {
    const db = App.db, a = App.account();
    const st = (s) => db.fleet.filter((e) => e.statut === s).length;
    const soumises = db.resas.filter((r) => r.statut === 'Soumise').length;
    const otOpen = db.ots.filter((o) => o.statut !== 'Clôturé').length;
    const util = 100 * st('En mission') / db.fleet.length;
    return App.launchpad('Bonjour ' + esc(a.name.split(' ')[0]), [
      { title: 'Pilotage', tiles: [
        { title: 'Cockpit d’exploitation', sub: 'Activité et performance', go: B + '/cockpit', spark: App.spark([62, 58, 66, 71, 79, 85, 88], '#0070f2'), icon: 'gauge', foot: 'Taux d’utilisation 2027 (%)' },
        { title: 'Finances & financement', sub: 'Modèle V4 · dette · ratios', go: B + '/finances', kpi: '2,56', unit: 'x DSCR min', kc: 'pos', icon: 'bank', foot: 'Covenant ≥ 1,20x' },
        { title: 'Facturation', sub: 'Usagers et forfait État', go: B + '/facturation', kpi: F.n(db.resas.filter((r) => r.paiement === 'En attente').length), unit: 'impayés', kc: 'crit', icon: 'money', foot: 'Attestation mensuelle MASAE' },
      ] },
      { title: 'Exploitation', tiles: [
        { title: 'Demandes de prestation', sub: 'À confirmer et planifier', go: B + '/prestations', kpi: soumises, kc: soumises ? 'crit' : 'pos', icon: 'calendar', foot: db.resas.length + ' prestations au total', badge: soumises ? 'Nouveau' : '' },
        { title: 'Flotte', sub: 'Tracteurs et motoculteurs', go: B + '/flotte', kpi: F.n(util, 0), unit: '% en mission', kc: 'info', icon: 'tractor', foot: F.n(db.fleet.length) + ' engins · GPS' },
        { title: 'Conducteurs', sub: 'CDI et saisonniers', go: B + '/conducteurs', kpi: db.drivers.length, icon: 'users', foot: '90 CDI · 90 CDD hivernage' },
        { title: 'Centres', sub: 'Thiès + 4 centres régionaux', go: B + '/centres', kpi: 5, icon: 'building', foot: 'Capacité Thiès : 120-150 tracteurs' },
      ] },
      { title: 'Maintenance (SISMAR)', tiles: [
        { title: 'Ordres de travail', sub: 'Préventif et correctif', go: B + '/maintenance', kpi: otOpen, kc: 'crit', unit: 'ouverts', icon: 'wrench', foot: st('Immobilisé') + ' engins immobilisés' },
      ] },
      { title: 'Relation usagers et référentiels', tiles: [
        { title: 'Réclamations', sub: 'À traiter', go: B + '/reclamations', kpi: db.reclamations.filter((r) => r.statut !== 'Résolue').length, kc: 'crit', icon: 'msg', foot: 'Délai cible : 5 jours' },
        { title: 'Grille tarifaire', sub: 'FCFA par heure', go: B + '/tarifs', kpi: '30-60', unit: 'k FCFA/h', icon: 'tag', foot: 'Tracteurs 75 à 105 CV' },
        { title: 'Utilisateurs & rôles', sub: 'Habilitations', go: B + '/utilisateurs', kpi: D.ACCOUNTS.length, icon: 'key', foot: '3 espaces' },
        { title: 'Journal d’audit', sub: 'Traçabilité des actions', go: B + '/journal', kpi: db.journal.length, icon: 'list', foot: 'Session de démonstration' },
      ] },
    ]);
  }

  function cockpit() {
    const db = App.db, st = (s) => db.fleet.filter((e) => e.statut === s).length;
    const hMois = db.attestations.filter((a) => a.heures);
    const ca = db.resas.filter((r) => ['Réalisée', 'Attestée'].includes(r.statut));
    return App.head(crumb('Cockpit'), 'Cockpit d’exploitation', 'Campagne d’hivernage 2027 – situation au ' + F.d(D.DEMO_DATE)) +
      App.kpis([{ l: 'Engins en mission', v: F.n(st('En mission')), f: 'sur ' + F.n(db.fleet.length) }, { l: 'Heures réalisées 2027', v: F.n(hMois.reduce((s, a) => s + a.heures, 0)), f: 'cible An1 : 85 % de capacité' },
        { l: 'CA prévisionnel 2027', v: '14,7 Mds', f: 'dont forfait État 12 Mds' }, { l: 'Prestations à planifier', v: db.resas.filter((r) => r.statut === 'Soumise' || r.statut === 'Confirmée').length, c: '#aa5f00' }]) +
      `<div class="grid g2"><div class="card"><h3>État de la flotte</h3>${App.donut([{ l: 'En mission', v: st('En mission'), c: '#0070f2' }, { l: 'Disponible', v: st('Disponible'), c: '#30914c' }, { l: 'En maintenance', v: st('En maintenance'), c: '#e76500' }, { l: 'Immobilisé', v: st('Immobilisé'), c: '#d20a0a' }], { label: F.n(db.fleet.length), sub: 'engins' })}</div>
      <div class="card"><h3>Heures réalisées par mois</h3>${App.bars(hMois.map((a) => ({ l: a.mois.slice(0, 4), v: a.heures })), { unit: 'h' })}</div>
      <div class="card"><h3>Prestations par opération</h3>${App.bars(D.OPERATIONS.map((o) => ({ l: o.label.split(' ')[0], v: ca.filter((r) => r.opCode === o.code).length })), { color: '#7858ff' })}</div>
      <div class="card"><h3>Activité par centre</h3><table><tr><th>Centre</th><th class="num">Engins</th><th class="num">En mission</th><th class="num">OT ouverts</th></tr>${D.REGIONS.map((r) => { const f = db.fleet.filter((e) => e.region === r.name); return `<tr><td>${esc(r.centre)}</td><td class="num">${f.length}</td><td class="num">${f.filter((e) => e.statut === 'En mission').length}</td><td class="num">${db.ots.filter((o) => o.region === r.name && o.statut !== 'Clôturé').length}</td></tr>`; }).join('')}</table></div></div>`;
  }

  // ----- Prestations (réservations) -----
  function prestations(id) {
    const db = App.db;
    if (id) return prestationDetail(db.resas.find((r) => r.id === id));
    const L = App.list({ key: 'c-prs', title: 'Prestations', rows: db.resas, search: (r) => r.id + r.farmer + r.operation + (r.equipement || ''), go: (r) => App.go(B + '/prestations/' + r.id),
      filters: [{ id: 'st', label: 'Statut', opts: ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Attestée', 'Annulée'], get: (r) => r.statut }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }, { id: 'pa', label: 'Paiement usager', opts: ['Payé', 'En attente', 'Remboursé'], get: (r) => r.paiement }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Agriculteur', v: (r) => esc(r.farmer) + `<div class="small muted">${r.farmerId}</div>` }, { h: 'Région', v: (r) => esc(r.region) + `<div class="small muted">${esc(r.commune)}</div>` },
        { h: 'Opération', v: (r) => esc(r.operation) + `<div class="small muted">${esc(r.engin)}</div>` }, { h: 'Date', v: (r) => F.d(r.date) }, { h: 'Heures', num: 1, v: (r) => r.heuresReelles || r.heures }, { h: 'Engin', v: (r) => r.equipement || '<span class="muted">—</span>' }, { h: 'Montant (FCFA)', num: 1, v: (r) => F.n(r.montant) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Prestations'), 'Demandes de prestation', 'Confirmation, planification des engins et conducteurs, clôture avec heures GPS') + L.html, after: L.after };
  }
  function prestationDetail(r) {
    if (!r) return '<div class="empty">Introuvable.</div>';
    const db = App.db; const steps = ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Attestée'];
    const k = steps.indexOf(r.statut);
    const next = { Soumise: '<button class="btn accept" data-a="conf">Confirmer</button><button class="btn reject" data-a="ann">Refuser</button>', Confirmée: '<button class="btn primary" data-a="plan">Planifier (engin + conducteur)</button><button class="btn reject" data-a="ann">Annuler</button>', Planifiée: '<button class="btn primary" data-a="start">Démarrer la mission</button>', 'En cours': '<button class="btn accept" data-a="end">Clôturer avec heures GPS</button>' }[r.statut] || '';
    const eq = r.equipement && db.fleet.find((e) => e.id === r.equipement); const dr = r.conducteur && db.drivers.find((d) => d.id === r.conducteur);
    return { html: App.objectPage({ crumbs: crumb({ l: 'Prestations', go: B + '/prestations' }, r.id), title: esc(r.operation) + ' – ' + esc(r.farmer), sub: r.id + ' · ' + esc(r.commune) + ' (' + esc(r.region) + ')', status: r.statut, actions: next,
      attrs: [['Date prévue', F.d(r.date)], ['Surface', r.ha + ' ha', 1], ['Heures', (r.heuresReelles || r.heures) + ' h', 1], ['Montant total', F.fcfa(r.montant)]],
      sections: [
        { t: 'Avancement', html: App.timeline(steps.map((s, i) => ({ t: s, cls: r.statut === 'Annulée' ? '' : i <= k ? 'done' : '' }))) + (r.statut === 'Annulée' ? App.status('Annulée') : '') },
        { t: 'Affectation', html: App.fields([['Engin demandé', esc(r.engin)], ['Outil', esc(r.outil)], ['Engin affecté', eq ? `<a data-go="${B}/flotte/${eq.id}">${eq.id}</a> · ${eq.modele}` : '—'], ['Conducteur', dr ? esc(dr.nom) + ' · ' + dr.tel : '—'], ['Centre de rattachement', eq ? esc(eq.centre) : '—']]) },
        { t: 'Financement de la prestation', html: `<table><tr><td>Tarif engin + outil × heures</td><td class="num">${F.fcfa(r.montant)}</td></tr><tr><td>Part État (50 %, imputée sur le forfait MASAE)</td><td class="num">${F.fcfa(r.partEtat)}</td></tr><tr><td>Part usager (${esc(r.canal)})</td><td class="num">${F.fcfa(r.partUsager)} ${App.status(r.paiement)}</td></tr></table>` },
      ] }),
      after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
        const a = b.dataset.a; const done = (msg) => { App.log(msg, r.id); App.save(); App.toast(msg); App.render(); };
        if (a === 'conf') { r.statut = 'Confirmée'; App.db.notifications.agriculteur.unshift({ t: 'Votre demande ' + r.id + ' est confirmée', d: F.d(D.DEMO_DATE) }); done('Prestation confirmée'); }
        if (a === 'ann') App.dialog({ title: 'Annuler la prestation', body: 'La part usager éventuellement payée sera remboursée.', ok: 'Annuler la prestation', okClass: 'reject', cancel: 'Retour', onOk: () => { r.statut = 'Annulée'; if (r.paiement === 'Payé') r.paiement = 'Remboursé'; done('Prestation annulée'); } });
        if (a === 'plan') {
          const code = D.TARIFS.find((t) => t.label === r.engin).code;
          const dispo = db.fleet.filter((e) => e.code === code && e.statut === 'Disponible' && e.region === r.region).slice(0, 12);
          const drs = db.drivers.filter((d) => d.region === r.region).slice(0, 12);
          App.dialog({ title: 'Planifier la prestation', body: dispo.length ? `<div class="field"><label>Engin disponible (${esc(r.region)})</label><select data-e>${dispo.map((e) => `<option value="${e.id}">${e.id} · ${e.modele} · ${e.heures} h moteur</option>`).join('')}</select></div><div class="field" style="margin-top:10px"><label>Conducteur</label><select data-d>${drs.map((d) => `<option value="${d.id}">${esc(d.nom)} (${d.contrat})</option>`).join('')}</select></div><div class="field" style="margin-top:10px"><label>Date d’intervention</label><input class="input" type="date" data-dt value="${r.date}"></div>` : '<div class="strip warn">Aucun engin de ce type disponible dans la région. Réaffecter depuis un autre centre.</div>', ok: dispo.length ? 'Planifier' : null,
            onOk: (dl) => { r.equipement = dl.querySelector('[data-e]').value; r.conducteur = dl.querySelector('[data-d]').value; r.date = dl.querySelector('[data-dt]').value || r.date; r.statut = 'Planifiée'; const e = db.fleet.find((x) => x.id === r.equipement); e.statut = 'En mission';
              App.db.notifications.agriculteur.unshift({ t: 'Prestation ' + r.id + ' planifiée le ' + F.d(r.date), d: F.d(D.DEMO_DATE) }); done('Prestation planifiée'); } });
        }
        if (a === 'start') { r.statut = 'En cours'; done('Mission démarrée'); }
        if (a === 'end') App.dialog({ title: 'Clôturer la mission', body: `<div class="field"><label>Heures moteur relevées par GPS</label><input class="input" type="number" data-h value="${r.heures}"></div><div class="field" style="margin-top:10px"><label>Surface travaillée (ha)</label><input class="input" type="number" data-ha value="${r.ha}"></div>`, ok: 'Clôturer', onOk: (dl) => {
          r.heuresReelles = +dl.querySelector('[data-h]').value || r.heures; r.ha = +dl.querySelector('[data-ha]').value || r.ha; r.statut = 'Réalisée';
          const e = db.fleet.find((x) => x.id === r.equipement); if (e) { e.statut = 'Disponible'; e.heures += r.heuresReelles; }
          const f = db.farmers.find((x) => x.id === r.farmerId); if (f) f.used = Math.min(f.quota, f.used + r.heuresReelles);
          done('Prestation réalisée et heures imputées'); } });
      }) };
  }

  // ----- Flotte -----
  function flotte(id) {
    const db = App.db;
    if (id) {
      const e = db.fleet.find((x) => x.id === id); if (!e) return '<div class="empty">Introuvable</div>';
      const ots = db.ots.filter((o) => o.equipement === e.id); const rs = db.resas.filter((r) => r.equipement === e.id); const dr = e.conducteur && db.drivers.find((d) => d.id === e.conducteur);
      const tar = D.TARIFS.find((t) => t.code === e.code);
      return { html: App.objectPage({ crumbs: crumb({ l: 'Flotte', go: B + '/flotte' }, e.id), title: e.id + ' – ' + e.modele, sub: 'N° de série ' + e.serie + ' · ' + esc(e.centre), status: e.statut,
        actions: e.statut === 'Disponible' || e.statut === 'En mission' ? '<button class="btn" data-a="mnt">Envoyer en maintenance</button>' : '<button class="btn accept" data-a="ok">Remettre en service</button>',
        attrs: [['Heures moteur', F.n(e.heures) + ' h', 1], ['Prochaine révision', F.n(e.prochaineRevision) + ' h', 1], ['Disponibilité', e.dispo + ' %', 1], ['GPS', App.status(e.gps)]],
        sections: [{ t: 'Fiche technique', html: App.fields([['Type', e.type], ['Modèle', e.modele], ['Puissance', e.cv + ' CV'], ['Prix d’acquisition', F.fcfa(tar.prix)], ['Tarif horaire', F.fcfa(tar.tarif) + ' / h'], ['Mise en service', F.d(e.miseService)], ['Région', esc(e.region)], ['Conducteur attitré', dr ? esc(dr.nom) : '—']]) },
          { t: 'Géolocalisation', html: e.gps === 'Sans GPS' ? '<div class="muted">Motoculteur non équipé de balise GPS.</div>' : `<div class="strip info">Dernière position : ${e.lat}° N, ${Math.abs(e.lng)}° O · ${esc(e.region)} · mise à jour il y a 6 min</div>` },
          { t: 'Maintenance (' + ots.length + ')', html: ots.length ? `<table><tr><th>OT</th><th>Objet</th><th>Ouvert le</th><th>Statut</th></tr>${ots.map((o) => `<tr class="click" data-go="${B}/maintenance/${o.id}"><td>${o.id}</td><td>${esc(o.objet)}</td><td>${F.d(o.ouvert)}</td><td>${App.status(o.statut)}</td></tr>`).join('')}</table>` : '<div class="muted">Aucun ordre de travail.</div>' },
          { t: 'Missions (' + rs.length + ')', html: rs.length ? `<table><tr><th>Prestation</th><th>Agriculteur</th><th>Date</th><th>Statut</th></tr>${rs.map((r) => `<tr class="click" data-go="${B}/prestations/${r.id}"><td>${r.id}</td><td>${esc(r.farmer)}</td><td>${F.d(r.date)}</td><td>${App.status(r.statut)}</td></tr>`).join('')}</table>` : '<div class="muted">Aucune mission enregistrée.</div>' }] }),
        after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
          if (b.dataset.a === 'mnt') App.dialog({ title: 'Créer un ordre de travail', body: `<div class="field"><label>Objet</label><input class="input" data-o value="Révision ${e.prochaineRevision} h"></div><div class="field" style="margin-top:10px"><label>Type</label><select data-t><option>Préventive</option><option>Corrective</option></select></div>`, ok: 'Créer l’OT', onOk: (dl) => {
            const oid = 'OT-27-' + String(3200 + db.ots.length).padStart(5, '0'); db.ots.unshift({ id: oid, equipement: e.id, modele: e.modele, region: e.region, centre: e.centre, type: dl.querySelector('[data-t]').value, objet: dl.querySelector('[data-o]').value, priorite: 'Moyenne', statut: 'Planifié', ouvert: D.DEMO_DATE, technicien: 'À affecter', cout: 0 });
            e.statut = 'En maintenance'; App.log('OT créé ' + oid, e.id); App.save(); App.toast('Ordre de travail ' + oid + ' créé'); App.render(); } });
          if (b.dataset.a === 'ok') { e.statut = 'Disponible'; db.ots.filter((o) => o.equipement === e.id && o.statut !== 'Clôturé').forEach((o) => o.statut = 'Clôturé'); App.log('Remise en service', e.id); App.save(); App.toast('Engin remis en service'); App.render(); }
        }) };
    }
    const L = App.list({ key: 'c-fl', title: 'Engins', rows: db.fleet, search: (r) => r.id + r.serie + r.modele, go: (r) => App.go(B + '/flotte/' + r.id),
      filters: [{ id: 'ty', label: 'Modèle', opts: D.TARIFS.map((t) => t.label), get: (r) => D.TARIFS.find((t) => t.code === r.code).label }, { id: 'st', label: 'Statut', opts: ['En mission', 'Disponible', 'En maintenance', 'Immobilisé'], get: (r) => r.statut }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }, { id: 'gps', label: 'GPS', opts: ['Actif', 'Signal perdu', 'Sans GPS'], get: (r) => r.gps }],
      cols: [{ h: 'Engin', v: (r) => `<b>${r.id}</b><div class="small muted">${r.serie}</div>` }, { h: 'Modèle', v: (r) => r.modele }, { h: 'Centre', v: (r) => esc(r.centre) }, { h: 'Heures moteur', num: 1, v: (r) => F.n(r.heures) }, { h: 'Prochaine révision', num: 1, v: (r) => F.n(r.prochaineRevision) + ' h' }, { h: 'GPS', v: (r) => App.status(r.gps) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Flotte'), 'Flotte d’engins', '520 tracteurs ALBAYRAK (75 à 105 CV) et 350 motoculteurs – Phase 1') + L.html, after: L.after };
  }

  // ----- Maintenance -----
  function maintenance(id) {
    const db = App.db;
    if (id) {
      const o = db.ots.find((x) => x.id === id); if (!o) return '<div class="empty">Introuvable</div>';
      return { html: App.objectPage({ crumbs: crumb({ l: 'Ordres de travail', go: B + '/maintenance' }, o.id), title: esc(o.objet), sub: o.id + ' · ' + o.type + ' · ' + esc(o.centre), status: o.statut,
        actions: o.statut !== 'Clôturé' ? '<button class="btn accept" data-a="close">Clôturer l’OT</button>' + (o.statut !== 'Attente pièces' ? '<button class="btn" data-a="pcs">Commander des pièces</button>' : '') : '',
        attrs: [['Engin', `<a data-go="${B}/flotte/${o.equipement}">${o.equipement}</a>`], ['Priorité', App.status(o.priorite)], ['Ouvert le', F.d(o.ouvert)], ['Coût estimé', F.fcfa(o.cout)]],
        sections: [{ t: 'Détails', html: App.fields([['Modèle', o.modele], ['Technicien', esc(o.technicien)], ['Région', esc(o.region)], ['Type', o.type], ['Prestataire', 'SISMAR – garant technique']]) },
          { t: 'Pièces et main-d’œuvre', html: `<table><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Montant</th></tr><tr><td>Kit de filtration (huile, gasoil, air)</td><td class="num">1</td><td class="num">${F.n(Math.round(o.cout * .35))}</td></tr><tr><td>Lubrifiants</td><td class="num">18 L</td><td class="num">${F.n(Math.round(o.cout * .15))}</td></tr><tr><td>Main-d’œuvre atelier</td><td class="num">${Math.max(2, Math.round(o.cout / 60000))} h</td><td class="num">${F.n(Math.round(o.cout * .5))}</td></tr></table>` }] }),
        after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
          if (b.dataset.a === 'close') { o.statut = 'Clôturé'; const e = db.fleet.find((x) => x.id === o.equipement); if (e && !db.ots.some((x) => x.equipement === e.id && x.statut !== 'Clôturé')) e.statut = 'Disponible'; App.log('OT clôturé', o.id); App.save(); App.toast('OT clôturé, engin remis à disposition'); App.render(); }
          if (b.dataset.a === 'pcs') { o.statut = 'Attente pièces'; App.log('Commande de pièces', o.id); App.save(); App.toast('Demande de pièces transmise au magasin central de Thiès'); App.render(); }
        }) };
    }
    const L = App.list({ key: 'c-ot', title: 'Ordres de travail', rows: db.ots, search: (r) => r.id + r.equipement + r.objet, go: (r) => App.go(B + '/maintenance/' + r.id),
      filters: [{ id: 'st', label: 'Statut', opts: ['Planifié', 'En cours', 'Diagnostic', 'Attente pièces', 'Clôturé'], get: (r) => r.statut }, { id: 'ty', label: 'Type', opts: ['Préventive', 'Corrective'], get: (r) => r.type }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }],
      cols: [{ h: 'OT', v: (r) => `<b>${r.id}</b>` }, { h: 'Engin', v: (r) => r.equipement + `<div class="small muted">${r.modele}</div>` }, { h: 'Objet', v: (r) => esc(r.objet) }, { h: 'Type', v: (r) => r.type }, { h: 'Centre', v: (r) => esc(r.centre) }, { h: 'Priorité', v: (r) => App.status(r.priorite) }, { h: 'Ouvert le', v: (r) => F.d(r.ouvert) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Maintenance'), 'Ordres de travail – maintenance', 'Maintenance préventive (révisions 250 h) et corrective, assurée par SISMAR') + L.html, after: L.after };
  }

  function conducteurs() {
    const L = App.list({ key: 'c-drv', title: 'Conducteurs', rows: App.db.drivers, search: (r) => r.id + r.nom,
      filters: [{ id: 'ct', label: 'Contrat', opts: ['CDI', 'CDD saisonnier'], get: (r) => r.contrat }, { id: 'rg', label: 'Région', opts: D.REGIONS.map((r) => r.name), get: (r) => r.region }],
      cols: [{ h: 'Matricule', v: (r) => `<b>${r.id}</b>` }, { h: 'Nom', v: (r) => esc(r.nom) }, { h: 'Téléphone', v: (r) => r.tel }, { h: 'Contrat', v: (r) => r.contrat }, { h: 'Permis', v: (r) => r.permis }, { h: 'Région', v: (r) => esc(r.region) }, { h: 'Heures 2027', num: 1, v: (r) => F.n(r.heures) }] });
    return { html: App.head(crumb('Conducteurs'), 'Conducteurs de tracteurs', 'Modèle V4 : 90 permanents et 90 CDD (6 mois, pic d’hivernage) ; 350 opérateurs de motoculteurs saisonniers') + L.html, after: L.after };
  }

  function centres() {
    const db = App.db;
    return App.head(crumb('Centres'), 'Centres de maintenance et d’exploitation', 'Foncier à sécuriser (point ouvert du dossier)') +
      `<div class="grid g3">${D.REGIONS.map((r, i) => { const f = db.fleet.filter((e) => e.region === r.name);
        return `<div class="card"><h3 style="color:${r.color}">${esc(r.centre)}</h3><div class="small muted">${esc(r.zone)}</div>${App.fields([['Superficie', i === 0 ? '4 à 5 ha' : '~1 ha'], ['Investissement', i === 0 ? '3,02 Mds FCFA' : '275 M FCFA'], ['Engins rattachés', F.n(f.length)], ['Techniciens', i === 0 ? '9' : '4'], ['OT ouverts', F.n(db.ots.filter((o) => o.region === r.name && o.statut !== 'Clôturé').length)], ['Foncier', App.status('À surveiller')]])}
          ${i === 0 ? '<p class="small muted">Maintenance lourde, logistique centrale, formation, pilotage national de la flotte. Capacité 120 à 150 tracteurs en maintenance simultanée.</p>' : ''}</div>`; }).join('')}</div>`;
  }

  function facturation() {
    const db = App.db;
    const att = db.attestations;
    const imp = db.resas.filter((r) => r.paiement === 'En attente');
    const enc = db.resas.filter((r) => r.paiement === 'Payé').reduce((s, r) => s + r.partUsager, 0);
    const canAct = App.can('facturation');
    const cur = att.find((a) => a.statut === 'En cours de période');
    return { html: App.head(crumb('Facturation'), 'Facturation – paiements mixtes', 'Forfait État (attestations mensuelles) et paiements usagers (mobile money, coopératives)') +
      App.kpis([{ l: 'Forfait encaissé 2027', v: F.mds(att.filter((a) => a.statut === 'Payée').reduce((s, a) => s + a.forfait - a.penalite, 0)) }, { l: 'Attestations en validation', v: att.filter((a) => a.statut === 'Soumise au MASAE' || a.statut === 'Validée – à payer').length }, { l: 'Parts usagers encaissées', v: F.m(enc, 1), f: 'FCFA (échantillon)' }, { l: 'Parts usagers en attente', v: imp.length, c: '#aa5f00' }]) +
      `<div class="table-wrap" style="margin-bottom:16px"><div class="table-toolbar"><span class="tt">Attestations de service fait – forfait MASAE</span>${canAct && cur ? `<button class="btn primary" data-sub>Générer et soumettre ${esc(cur.mois)}</button>` : ''}</div><table><tr><th>Référence</th><th>Période</th><th class="num">Heures</th><th class="num">Net (FCFA)</th><th>Soumise</th><th>Validée</th><th>Payée</th><th>Statut</th></tr>
      ${att.map((a) => `<tr><td><b>${a.id}</b></td><td>${a.mois}</td><td class="num">${a.heures ? F.n(a.heures) : '—'}</td><td class="num">${F.n(a.forfait - a.penalite)}</td><td>${F.d(a.soumis)}</td><td>${F.d(a.valide)}</td><td>${F.d(a.paye)}</td><td>${App.status(a.statut)}</td></tr>`).join('')}</table></div>
      <div class="table-wrap"><div class="table-toolbar"><span class="tt">Parts usagers en attente de paiement (${imp.length})</span><button class="btn" data-rel>Relancer par SMS</button></div><table><tr><th>Prestation</th><th>Agriculteur</th><th>Canal</th><th class="num">Part usager</th><th>Date</th></tr>${imp.slice(0, 15).map((r) => `<tr class="click" data-go="${B}/prestations/${r.id}"><td>${r.id}</td><td>${esc(r.farmer)}</td><td>${r.canal}</td><td class="num">${F.n(r.partUsager)}</td><td>${F.d(r.date)}</td></tr>`).join('')}</table></div>`,
      after: (root) => {
        const s = root.querySelector('[data-sub]'); if (s) s.onclick = () => App.dialog({ title: 'Soumettre l’attestation – ' + cur.mois, body: `<p>Les heures sont consolidées depuis les balises GPS et les prestations clôturées.</p>${App.fields([['Heures consolidées', F.n(29400)], ['Disponibilité constatée', '92 %'], ['Montant demandé', F.fcfa(1e9)]])}<div class="strip warn">En démonstration, la période d’août est soumise par anticipation.</div>`, ok: 'Soumettre au MASAE', onOk: () => {
          cur.heures = 29400; cur.prestations = 3100; cur.agriculteurs = 2100; cur.dispo = 92; cur.statut = 'Soumise au MASAE'; cur.soumis = D.DEMO_DATE;
          App.db.notifications.ministere.unshift({ t: 'Attestation de service fait – ' + cur.mois + ' soumise par COSIAS', d: F.d(D.DEMO_DATE) }); App.log('Attestation soumise', cur.id); App.save(); App.toast('Attestation soumise au MASAE'); App.render(); } });
        root.querySelector('[data-rel]').onclick = () => { App.log('Relance SMS impayés', imp.length + ' usagers'); App.toast(imp.length + ' SMS de relance envoyés (simulation)'); };
      } };
  }

  function finances() {
    const m = D.MODEL;
    const debt = m.years.map((y, i) => { const enc = i === 0 ? 16.39 : 16.39 - 4.0975 * i; return { y, enc, svc: m.service[i] }; });
    return App.head(crumb('Finances'), 'Finances et financement du projet', 'Modèle financier V4 Rev. MMT – scénario Base') +
      App.kpis([{ l: 'Investissement Phase 1', v: F.mds(m.capex), f: '100 % décaissé en 2026' }, { l: 'TRI fonds propres', v: F.pct(m.triEq, 1), f: 'VAN ' + F.n(m.vanEq, 2) + ' Mds (hurdle 15 %)' }, { l: 'TRI projet', v: F.pct(m.triProj, 1), f: 'VAN ' + F.n(m.vanProj, 2) + ' Mds' }, { l: 'DSCR min / moyen', v: F.n(m.dscrMin, 2) + 'x / ' + F.n(m.dscrMoy, 2) + 'x', f: 'covenant 1,20x · LLCR ' + F.n(m.llcr, 2) + 'x' }]) +
      `<div class="grid g2"><div class="card"><h3>Plan de financement</h3>${App.donut([{ l: 'Türk Eximbank (4 %)', v: 11.2, c: '#0070f2' }, { l: 'Pool bancaire local (7 %)', v: 5.19, c: '#7858ff' }, { l: 'Capital SPV', v: 0.5, c: '#30914c' }, { l: 'Apport des associés', v: 3.6, c: '#e76500' }], { label: '20,49', sub: 'Mds FCFA' })}
        <div class="strip warn">Points ouverts : apport de 3,6 Mds des associés à formaliser ; term sheet du pool local (La Banque Agricole chef de file) non signée ; risque de change USD sur le crédit Eximbank (+5 % ≈ 560 M FCFA).</div></div>
      <div class="card"><h3>Compte de résultat prévisionnel (Mds FCFA)</h3><table><tr><th></th>${m.years.map((y) => `<th class="num">${y}</th>`).join('')}</tr>
        <tr><td>Chiffre d’affaires</td>${m.ca.map((v) => `<td class="num">${F.n(v, 1)}</td>`).join('')}</tr><tr><td>dont forfait État</td>${m.years.map(() => '<td class="num">12,0</td>').join('')}</tr>
        <tr><td>EBITDA</td>${m.ebitda.map((v) => `<td class="num">${F.n(v, 1)}</td>`).join('')}</tr><tr><td>Résultat net</td>${m.rn.map((v) => `<td class="num">${F.n(v, 1)}</td>`).join('')}</tr>
        <tr><td>Taux d’utilisation</td>${m.util.map((v) => `<td class="num">${v} %</td>`).join('')}</tr></table>
        <p class="small muted">MOIC ${F.n(m.moic, 2)}x · dividendes cumulés 14,4 Mds · point mort de la dette à 42 % de taux d’utilisation.</p></div>
      <div class="card"><h3>EBITDA vs service de la dette (Mds FCFA)</h3>${App.bars(m.years.map((y, i) => ({ l: String(y), v: m.ebitda[i] })), { color: '#30914c', fmt: (v) => F.n(v, 1) })}${App.bars(debt.map((d) => ({ l: String(d.y), v: d.svc })), { color: '#d20a0a', h: 120, fmt: (v) => F.n(v, 2) })}<div class="chart-legend"><span><i style="background:#30914c"></i>EBITDA</span><span><i style="background:#d20a0a"></i>Service de la dette (estimation : différé en 2027, amortissement linéaire 2028-2031)</span></div></div>
      <div class="card"><h3>Échéancier de la dette senior (estimation)</h3><table><tr><th>Année</th><th class="num">Encours début (Mds)</th><th class="num">Service (Mds)</th></tr>${debt.map((d) => `<tr><td>${d.y}</td><td class="num">${F.n(d.enc, 2)}</td><td class="num">${F.n(d.svc, 2)}</td></tr>`).join('')}</table>
        <p class="small muted">Eximbank 11,20 Mds à 4 % et pool local 5,19 Mds à 7 %, 5 ans dont 1 an de différé.</p></div></div>`;
  }

  function tarifs() {
    return App.head(crumb('Grille tarifaire'), 'Grille tarifaire', 'Tarifs horaires du modèle V4 (scénario Base), non indexés. Part État : 50 %.') +
      `<div class="grid g2"><div class="table-wrap"><div class="table-toolbar"><span class="tt">Engins</span></div><table><tr><th>Engin</th><th class="num">Parc</th><th class="num">Tarif (FCFA/h)</th><th class="num">Part État</th><th class="num">Part usager</th></tr>${D.TARIFS.map((t) => `<tr><td><b>${t.label}</b></td><td class="num">${t.qty}</td><td class="num">${F.n(t.tarif)}</td><td class="num">${F.n(t.tarif / 2)}</td><td class="num">${F.n(t.tarif / 2)}</td></tr>`).join('')}</table></div>
      <div class="table-wrap"><div class="table-toolbar"><span class="tt">Outils attelés (supplément)</span></div><table><tr><th>Outil</th><th class="num">Tarif (FCFA/h)</th></tr>${D.OUTILS.map((o) => `<tr><td>${o.label}</td><td class="num">${o.tarif ? F.n(o.tarif) : 'inclus'}</td></tr>`).join('')}</table></div></div>
      <div class="strip info">Variante « optimiste » du modèle : 25 000 à 50 000 FCFA/h selon la puissance, motoculteur 5 500 FCFA/h.</div>`;
  }

  function reclamations(id) {
    const db = App.db;
    const L = App.list({ key: 'c-rec', title: 'Réclamations', rows: db.reclamations, search: (r) => r.id + r.farmer + r.objet, go: (r) => {
      App.dialog({ title: r.id + ' – ' + r.objet, body: `${App.fields([['Agriculteur', esc(r.farmer)], ['Prestation', r.resa], ['Région', esc(r.region)], ['Date', F.d(r.date)], ['Statut', App.status(r.statut)]])}<div class="field" style="margin-top:12px"><label>Réponse à l’usager</label><textarea data-r>Bonjour, nous avons pris en compte votre réclamation. </textarea></div>`, ok: r.statut === 'Résolue' ? null : 'Répondre et clôturer', onOk: () => { r.statut = 'Résolue'; App.log('Réclamation résolue', r.id); App.save(); App.toast('Réclamation clôturée, SMS envoyé'); App.render(); } }); },
      filters: [{ id: 'st', label: 'Statut', opts: ['Ouverte', 'En traitement', 'Résolue'], get: (r) => r.statut }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Agriculteur', v: (r) => esc(r.farmer) }, { h: 'Objet', v: (r) => esc(r.objet) }, { h: 'Prestation', v: (r) => r.resa }, { h: 'Date', v: (r) => F.d(r.date) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Réclamations'), 'Réclamations des usagers', 'Service clients – OUMOU GROUP') + L.html, after: L.after };
  }

  function utilisateurs() {
    return App.head(crumb('Utilisateurs'), 'Utilisateurs et rôles', 'Comptes de démonstration de la plateforme') +
      `<div class="table-wrap"><table><tr><th>Identifiant</th><th>Nom</th><th>Espace</th><th>Rôle</th><th>Habilitations</th></tr>${D.ACCOUNTS.map((a) => `<tr><td><b>${a.login}</b></td><td>${esc(a.name)}</td><td>${esc(App.SPACES[a.space].short)}</td><td>${esc(a.role)}</td><td>${(a.perms || ['réservation', 'paiement', 'réclamation']).map((p) => `<span class="chip">${p}</span>`).join('')}</td></tr>`).join('')}</table></div>`;
  }
  function journal() {
    const j = App.db.journal;
    return App.head(crumb('Journal d’audit'), 'Journal d’audit', 'Actions effectuées dans cette session de démonstration (stockées dans le navigateur)') +
      `<div class="table-wrap">${j.length ? `<table><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Objet</th></tr>${j.map((x) => `<tr><td>${esc(x.date)}</td><td>${esc(x.user)}</td><td>${esc(x.action)}</td><td>${esc(x.objet)}</td></tr>`).join('')}</table>` : '<div class="empty">Aucune action enregistrée pour le moment.</div>'}</div>`;
  }
})();
