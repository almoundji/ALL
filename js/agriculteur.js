/* Espace Agriculteurs agréés */
(function () {
  'use strict';
  const D = window.COSIAS_DATA, F = App.fmt, esc = App.esc, I = App.icon;
  const B = '#/agriculteur';
  const crumb = (...l) => [{ l: 'Accueil', go: B }].concat(l.map((x) => typeof x === 'string' ? { l: x } : x));
  const me = () => App.db.farmers.find((f) => f.id === App.session.farmerId);
  const mine = () => App.db.resas.filter((r) => r.farmerId === App.session.farmerId);

  App.spaces.agriculteur = (p) => {
    const [app, id] = p;
    const v = { agrement, reserver, prestations, paiements, heures, reclamations, tarifs }[app];
    return v ? v(id) : home();
  };

  function home() {
    const f = me(), rs = mine();
    const next = rs.filter((r) => ['Confirmée', 'Planifiée', 'En cours'].includes(r.statut)).sort((a, b) => a.date.localeCompare(b.date))[0];
    const imp = rs.filter((r) => r.paiement === 'En attente' && r.statut !== 'Annulée');
    return App.launchpad('Bienvenue, ' + esc(f.nom), [
      { title: 'Mes services', tiles: [
        { title: 'Réserver un tracteur', sub: 'Labour, semis, offsetage…', go: B + '/reserver', icon: 'plus', kpi: '+', kc: 'info', foot: 'Intervention sous 5 jours' },
        { title: 'Mes prestations', sub: 'Suivi des demandes', go: B + '/prestations', kpi: rs.length, icon: 'calendar', foot: next ? 'Prochaine : ' + F.d(next.date) : 'Aucune prestation à venir' },
        { title: 'Mes heures subventionnées', sub: 'Campagne 2027', go: B + '/heures', kpi: F.n(f.quota - f.used), unit: 'h restantes', kc: 'pos', icon: 'clock', foot: f.used + ' h utilisées sur ' + f.quota },
        { title: 'Paiements', sub: 'Wave, Orange Money, coopérative', go: B + '/paiements', kpi: imp.length, unit: 'à régler', kc: imp.length ? 'crit' : 'pos', icon: 'card', foot: 'Part usager : 50 % du tarif' },
      ] },
      { title: 'Mon compte', tiles: [
        { title: 'Mon agrément', sub: f.id, go: B + '/agrement', icon: 'shield', kpi: f.statut === 'Agréé' ? '✓' : '!', kc: f.statut === 'Agréé' ? 'pos' : 'neg', foot: 'Carte d’agriculteur agréé' },
        { title: 'Réclamations', sub: 'Assistance', go: B + '/reclamations', icon: 'msg', kpi: App.db.reclamations.filter((r) => r.farmerId === f.id).length, foot: 'Réponse sous 5 jours' },
        { title: 'Tarifs', sub: 'Prix à l’heure', go: B + '/tarifs', icon: 'tag', kpi: '15k', unit: 'FCFA/h', foot: 'Votre part pour un tracteur 75 CV' },
      ] },
    ]);
  }

  function agrement() {
    const f = me();
    const qr = Array.from({ length: 49 }, (_, i) => ((f.id.charCodeAt(i % f.id.length) * (i + 3)) % 3 === 0 ? 1 : 0));
    return App.head(crumb('Mon agrément'), 'Mon agrément', 'Présentez cette carte au conducteur lors de chaque intervention') +
      `<div class="grid g2"><div class="agr-card"><small>Carte d’agriculteur agréé · PPP de mécanisation · démonstration COSIAS</small><h2 style="margin:10px 0 2px;font-size:22px">${esc(f.nom)}</h2><div>${esc(f.type)} · ${esc(f.commune)}, ${esc(f.region)}</div>
        <div style="margin-top:28px;display:flex;gap:28px"><div><small>N° d’agrément</small><div style="font-size:18px;font-weight:700">${f.id}</div></div><div><small>Valable</small><div style="font-weight:700">Campagne 2027</div></div><div><small>Statut</small><div style="font-weight:700">${esc(f.statut)}</div></div></div>
        <svg class="qr" viewBox="0 0 7 7">${qr.map((v, i) => v ? `<rect x="${i % 7}" y="${Math.floor(i / 7)}" width="1" height="1" fill="#0a3d27"/>` : '').join('')}</svg></div>
      <div class="card">${App.fields([['Téléphone', esc(f.tel)], ['Superficie déclarée', F.n(f.sup) + ' ha'], ['Culture principale', esc(f.culture)], ['Membres', F.n(f.membres)], ['Date d’agrément', F.d(f.dateAgr)], ['Quota de la campagne', F.n(f.quota) + ' h']])}</div></div>`;
  }

  function reserver() {
    const f = me();
    const restant = f.quota - f.used;
    return { html: App.head(crumb('Réserver'), 'Réserver une prestation', 'La part État (50 %) est déduite de vos heures subventionnées ; vous payez le reste par mobile money.') +
      (f.statut !== 'Agréé' ? '<div class="strip err">Votre agrément est suspendu : contactez votre SDDR.</div>' : '') +
      `<div class="grid g2"><form class="card" data-f><div class="form-grid">
        <div class="field"><label>Opération</label><select name="op">${D.OPERATIONS.map((o) => `<option value="${o.code}">${o.label}</option>`).join('')}</select></div>
        <div class="field"><label>Surface à traiter (ha)</label><input class="input" name="ha" type="number" min="1" max="${f.sup}" value="${Math.min(4, f.sup)}"></div>
        <div class="field"><label>Date souhaitée</label><input class="input" name="date" type="date" value="2027-08-20"></div>
        <div class="field"><label>Lieu (village / parcelle)</label><input class="input" name="lieu" value="${esc(f.commune)}"></div>
        <div class="field"><label>Mode de paiement</label><select name="canal"><option>Wave</option><option>Orange Money</option><option>Free Money</option><option>Coopérative</option></select></div>
      </div><div style="margin-top:16px" class="actions"><button class="btn primary" ${f.statut !== 'Agréé' ? 'disabled' : ''}>Envoyer la demande</button></div></form>
      <div class="card"><h3>Estimation</h3><div data-est></div></div></div>`,
      after: (root) => {
        const form = root.querySelector('[data-f]');
        const calc = () => {
          const op = D.OPERATIONS.find((o) => o.code === form.op.value); const t = D.TARIFS.find((x) => x.code === op.engin); const o = D.OUTILS.find((x) => x.code === op.outil);
          const ha = Math.max(1, +form.ha.value || 1); const h = Math.max(2, Math.round(ha * op.hHa)); const tar = t.tarif + (o ? o.tarif : 0); const mt = h * tar;
          return { op, t, o, ha, h, tar, mt };
        };
        const draw = () => { const c = calc();
          root.querySelector('[data-est]').innerHTML = App.fields([['Engin', c.t.label], ['Outil', c.o ? c.o.label : '—'], ['Durée estimée', c.h + ' h'], ['Tarif horaire', F.fcfa(c.tar)]]) +
            `<table style="margin-top:12px"><tr><td>Montant total</td><td class="num">${F.fcfa(c.mt)}</td></tr><tr><td>Pris en charge par l’État (50 %)</td><td class="num" style="color:var(--pos)">− ${F.fcfa(c.mt / 2)}</td></tr><tr><td><b>À payer par vous</b></td><td class="num"><b>${F.fcfa(c.mt / 2)}</b></td></tr></table>` +
            (c.h > restant ? `<div class="strip warn">Cette demande dépasse vos heures subventionnées restantes (${restant} h). Les heures au-delà seront facturées au tarif plein.</div>` : `<div class="strip ok">Heures subventionnées restantes après cette prestation : ${restant - c.h} h.</div>`); };
        form.oninput = draw; draw();
        form.onsubmit = (e) => { e.preventDefault(); const c = calc();
          const id = 'PRS-27-' + String(1000 + App.db.resas.length + 1).padStart(5, '0');
          App.db.resas.unshift({ id, farmerId: f.id, farmer: f.nom, region: f.region, commune: form.lieu.value || f.commune, operation: c.op.label, opCode: c.op.code, engin: c.t.label, outil: c.o ? c.o.label : '—', ha: c.ha, heures: c.h, heuresReelles: null, date: form.date.value, statut: 'Soumise', equipement: null, conducteur: null, montant: c.mt, partEtat: c.mt / 2, partUsager: c.mt / 2, paiement: 'En attente', canal: form.canal.value, creeLe: D.DEMO_DATE, note: null });
          App.db.notifications.cosias.unshift({ t: 'Nouvelle demande ' + id + ' – ' + f.nom + ' (' + c.op.label + ')', d: F.d(D.DEMO_DATE) });
          App.log('Réservation créée', id); App.save(); App.toast('Demande ' + id + ' envoyée à COSIAS'); App.go(B + '/prestations/' + id); };
      } };
  }

  function prestations(id) {
    const rs = mine();
    if (id) {
      const r = rs.find((x) => x.id === id); if (!r) return '<div class="empty">Introuvable</div>';
      const steps = ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Attestée']; const k = steps.indexOf(r.statut);
      const lbl = { Soumise: 'Demande envoyée', Confirmée: 'Confirmée par COSIAS', Planifiée: 'Tracteur et conducteur affectés', 'En cours': 'Intervention en cours', Réalisée: 'Travail réalisé', Attestée: 'Certifiée par le MASAE' };
      const dr = r.conducteur && App.db.drivers.find((d) => d.id === r.conducteur);
      let acts = '';
      if (r.paiement === 'En attente' && r.statut !== 'Annulée') acts += `<button class="btn primary" data-a="pay">Payer ${F.fcfa(r.partUsager)}</button>`;
      if (['Soumise', 'Confirmée'].includes(r.statut)) acts += '<button class="btn reject" data-a="ann">Annuler</button>';
      if (['Réalisée', 'Attestée'].includes(r.statut) && !r.noteFarmer) acts += '<button class="btn" data-a="note">Noter le service</button>';
      acts += '<button class="btn" data-a="rec">Réclamation</button>';
      return { html: App.objectPage({ crumbs: crumb({ l: 'Mes prestations', go: B + '/prestations' }, r.id), title: esc(r.operation), sub: r.id + ' · ' + esc(r.commune), status: r.statut, actions: acts,
        attrs: [['Date', F.d(r.date)], ['Surface', r.ha + ' ha', 1], ['Heures', (r.heuresReelles || r.heures) + ' h', 1], ['Ma part', F.fcfa(r.partUsager)], ['Paiement', App.status(r.paiement)]],
        sections: [{ t: 'Suivi', html: App.timeline(steps.map((s, i) => ({ t: lbl[s], cls: r.statut === 'Annulée' ? '' : i <= k ? 'done' : '' }))) },
          { t: 'Intervention', html: App.fields([['Engin', esc(r.engin)], ['Outil', esc(r.outil)], ['Tracteur', r.equipement || 'Affectation en cours'], ['Conducteur', dr ? esc(dr.nom) : '—'], ['Contact conducteur', dr ? dr.tel : '—']]) },
          { t: 'Coût', html: `<table><tr><td>Montant total</td><td class="num">${F.fcfa(r.montant)}</td></tr><tr><td>Part État (heures subventionnées)</td><td class="num">${F.fcfa(r.partEtat)}</td></tr><tr><td><b>Ma part</b> (${esc(r.canal)})</td><td class="num"><b>${F.fcfa(r.partUsager)}</b></td></tr></table>` }] }),
        after: (root) => root.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
          const a = b.dataset.a;
          if (a === 'pay') App.dialog({ title: 'Paiement ' + r.canal, body: `<p>Montant : <b>${F.fcfa(r.partUsager)}</b></p><div class="field"><label>Numéro ${esc(r.canal)}</label><input class="input" data-n value="${esc(me().tel)}"></div><div class="strip info">Simulation : aucune transaction réelle n’est effectuée.</div>`, ok: 'Valider le paiement', onOk: () => { r.paiement = 'Payé'; App.log('Paiement usager', r.id); App.save(); App.toast('Paiement reçu. Merci !'); App.render(); } });
          if (a === 'ann') App.dialog({ title: 'Annuler la demande', body: 'Voulez-vous annuler cette demande de prestation ?', ok: 'Annuler la demande', okClass: 'reject', cancel: 'Retour', onOk: () => { r.statut = 'Annulée'; if (r.paiement === 'Payé') r.paiement = 'Remboursé'; App.log('Réservation annulée par l’usager', r.id); App.save(); App.toast('Demande annulée'); App.render(); } });
          if (a === 'note') App.dialog({ title: 'Noter le service', body: `<div class="field"><label>Note</label><select data-n><option value="5">5 – Excellent</option><option value="4">4 – Bien</option><option value="3">3 – Moyen</option><option value="2">2 – Insuffisant</option><option value="1">1 – Mauvais</option></select></div><div class="field" style="margin-top:10px"><label>Commentaire</label><textarea></textarea></div>`, ok: 'Envoyer', onOk: (dl) => { r.note = +dl.querySelector('[data-n]').value; r.noteFarmer = true; App.log('Note ' + r.note + '/5', r.id); App.save(); App.toast('Merci pour votre avis'); App.render(); } });
          if (a === 'rec') newRec(r.id);
        }) };
    }
    const L = App.list({ key: 'a-prs-' + App.session.farmerId, title: 'Mes prestations', rows: rs, search: (r) => r.id + r.operation, go: (r) => App.go(B + '/prestations/' + r.id), toolbar: `<button class="btn primary" data-go="${B}/reserver">${I('plus', 16)} Réserver</button>`,
      filters: [{ id: 'st', label: 'Statut', opts: ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Attestée', 'Annulée'], get: (r) => r.statut }],
      cols: [{ h: 'Référence', v: (r) => `<b>${r.id}</b>` }, { h: 'Opération', v: (r) => esc(r.operation) }, { h: 'Date', v: (r) => F.d(r.date) }, { h: 'Ha', num: 1, v: (r) => r.ha }, { h: 'Heures', num: 1, v: (r) => r.heuresReelles || r.heures }, { h: 'Ma part (FCFA)', num: 1, v: (r) => F.n(r.partUsager) }, { h: 'Paiement', v: (r) => App.status(r.paiement) }, { h: 'Statut', v: (r) => App.status(r.statut) }] });
    return { html: App.head(crumb('Mes prestations'), 'Mes prestations', '') + L.html, after: L.after };
  }

  function paiements() {
    const rs = mine().filter((r) => r.statut !== 'Annulée' || r.paiement === 'Remboursé');
    const paid = rs.filter((r) => r.paiement === 'Payé');
    return App.head(crumb('Paiements'), 'Mes paiements', 'Historique des parts usager') +
      App.kpis([{ l: 'Total payé', v: F.fcfa(paid.reduce((s, r) => s + r.partUsager, 0)) }, { l: 'Économie grâce à la subvention', v: F.fcfa(rs.reduce((s, r) => s + r.partEtat, 0)), c: '#256f3a' }, { l: 'Paiements en attente', v: rs.filter((r) => r.paiement === 'En attente').length }, { l: 'Moyen préféré', v: (rs[0] || {}).canal || '—' }]) +
      `<div class="table-wrap"><table><tr><th>Prestation</th><th>Date</th><th>Canal</th><th class="num">Part État</th><th class="num">Ma part</th><th>Statut</th></tr>${rs.map((r) => `<tr class="click" data-go="${B}/prestations/${r.id}"><td>${r.id}<div class="small muted">${esc(r.operation)}</div></td><td>${F.d(r.date)}</td><td>${r.canal}</td><td class="num">${F.n(r.partEtat)}</td><td class="num">${F.n(r.partUsager)}</td><td>${App.status(r.paiement)}</td></tr>`).join('')}</table></div>`;
  }

  function heures() {
    const f = me(), rs = mine().filter((r) => ['Réalisée', 'Attestée'].includes(r.statut));
    return App.head(crumb('Mes heures'), 'Mes heures subventionnées', 'Quota attribué par le MASAE pour la campagne 2027') +
      `<div class="grid g2"><div class="card">${App.donut([{ l: 'Utilisées', v: f.used, c: '#e76500' }, { l: 'Restantes', v: f.quota - f.used, c: '#30914c' }], { label: F.n(f.quota - f.used) + ' h', sub: 'restantes' })}</div>
      <div class="card"><h3>Comment ça marche ?</h3><ul class="small"><li>Le MASAE achète des heures de mécanisation à COSIAS grâce au forfait annuel.</li><li>Chaque heure réalisée chez vous est prise en charge à 50 % par l’État et déduite de votre quota.</li><li>Vous payez les 50 % restants par mobile money ou via votre coopérative.</li><li>Au-delà du quota, les heures sont facturées au tarif plein.</li></ul></div></div>
      <div class="table-wrap"><div class="table-toolbar"><span class="tt">Consommation</span></div><table><tr><th>Prestation</th><th>Date</th><th>Opération</th><th class="num">Heures</th></tr>${rs.map((r) => `<tr><td>${r.id}</td><td>${F.d(r.date)}</td><td>${esc(r.operation)}</td><td class="num">${r.heuresReelles || r.heures}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucune consommation.</td></tr>'}</table></div>`;
  }

  function newRec(resa) {
    const rs = mine();
    App.dialog({ title: 'Nouvelle réclamation', body: `<div class="field"><label>Prestation concernée</label><select data-p>${rs.map((r) => `<option ${r.id === resa ? 'selected' : ''}>${r.id}</option>`).join('')}</select></div><div class="field" style="margin-top:10px"><label>Objet</label><select data-o><option>Retard d’intervention</option><option>Écart d’heures facturées</option><option>Qualité du travail</option><option>Comportement du conducteur</option><option>Problème de paiement</option></select></div><div class="field" style="margin-top:10px"><label>Description</label><textarea data-t></textarea></div>`, ok: 'Envoyer',
      onOk: (dl) => { const f = me(); const id = 'REC-27-' + String(300 + App.db.reclamations.length).padStart(4, '0');
        App.db.reclamations.unshift({ id, resa: dl.querySelector('[data-p]').value, farmerId: f.id, farmer: f.nom, region: f.region, objet: dl.querySelector('[data-o]').value, date: D.DEMO_DATE, statut: 'Ouverte', delai: 0 });
        App.db.notifications.cosias.unshift({ t: 'Nouvelle réclamation ' + id + ' – ' + f.nom, d: F.d(D.DEMO_DATE) }); App.log('Réclamation déposée', id); App.save(); App.toast('Réclamation ' + id + ' enregistrée'); App.go(B + '/reclamations'); App.render(); } });
  }
  function reclamations() {
    const rec = App.db.reclamations.filter((r) => r.farmerId === App.session.farmerId);
    return { html: App.head(crumb('Réclamations'), 'Mes réclamations', 'Réponse sous 5 jours ouvrés', `<button class="btn primary" data-new>${I('plus', 16)} Nouvelle réclamation</button>`) +
      `<div class="table-wrap">${rec.length ? `<table><tr><th>Référence</th><th>Objet</th><th>Prestation</th><th>Date</th><th>Statut</th></tr>${rec.map((r) => `<tr><td><b>${r.id}</b></td><td>${esc(r.objet)}</td><td>${r.resa}</td><td>${F.d(r.date)}</td><td>${App.status(r.statut)}</td></tr>`).join('')}</table>` : '<div class="empty">Aucune réclamation.</div>'}</div>
      <div class="card" style="margin-top:16px"><h3>Assistance</h3>${I('phone', 16)} Numéro vert (démo) : 800 00 00 00 · ${I('msg', 16)} WhatsApp : 77 000 00 00</div>`,
      after: (root) => { root.querySelector('[data-new]').onclick = () => newRec(); } };
  }

  function tarifs() {
    return App.head(crumb('Tarifs'), 'Tarifs à l’heure', 'Prix publics et part restant à votre charge') +
      `<div class="table-wrap"><table><tr><th>Engin</th><th class="num">Tarif public (FCFA/h)</th><th class="num">Votre part (FCFA/h)</th></tr>${D.TARIFS.map((t) => `<tr><td><b>${t.label}</b></td><td class="num">${F.n(t.tarif)}</td><td class="num">${F.n(t.tarif / 2)}</td></tr>`).join('')}</table></div>
      <div class="table-wrap" style="margin-top:16px"><div class="table-toolbar"><span class="tt">Opérations courantes</span></div><table><tr><th>Opération</th><th>Engin</th><th class="num">Heures par hectare</th><th class="num">Votre coût / ha (FCFA)</th></tr>${D.OPERATIONS.map((o) => { const t = D.TARIFS.find((x) => x.code === o.engin); const ou = D.OUTILS.find((x) => x.code === o.outil); return `<tr><td>${o.label}</td><td>${t.label}</td><td class="num">${F.n(o.hHa, 1)}</td><td class="num">${F.n(o.hHa * (t.tarif + (ou ? ou.tarif : 0)) / 2)}</td></tr>`; }).join('')}</table></div>`;
  }
})();
