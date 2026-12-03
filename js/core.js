/* COSIAS – noyau : état, routage, composants UI de type launchpad / liste / objet */
(function () {
  'use strict';
  const D = window.COSIAS_DATA;
  const DB_KEY = 'cosias.demo.db.v1', SS_KEY = 'cosias.demo.session.v1';
  const App = { views: {}, spaces: {}, listState: {} };
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };
  window.App = App;

  // ---------- état ----------
  App.db = (() => { try { const s = localStorage.getItem(DB_KEY); if (s) return JSON.parse(s); } catch (e) {} return D.build(); })();
  App.save = () => { try { localStorage.setItem(DB_KEY, JSON.stringify(App.db)); } catch (e) {} };
  App.reset = () => { LS.del(DB_KEY); App.db = D.build(); App.save(); App.toast('Données de démonstration réinitialisées'); App.render(); };
  App.session = (() => { try { return JSON.parse(localStorage.getItem(SS_KEY)); } catch (e) { return null; } })();
  App.log = (action, objet) => { App.db.journal.unshift({ date: new Date().toLocaleString('fr-FR'), user: App.session ? App.session.login : 'public', action, objet }); App.db.journal = App.db.journal.slice(0, 200); App.save(); };
  App.can = (perm) => { const a = App.session && D.ACCOUNTS.find((x) => x.login === App.session.login); return a && (a.perms || []).some((p) => p === 'all' || p === perm); };
  App.account = () => App.session && D.ACCOUNTS.find((x) => x.login === App.session.login);

  // ---------- formats ----------
  const nb = (x, d = 0) => { if (x == null || isNaN(x)) return '—'; const neg = x < 0; const s = Math.abs(Number(x)).toFixed(d).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); return (neg ? '−' : '') + s.join(','); };
  const F = App.fmt = {
    n: nb,
    fcfa: (x) => nb(x) + ' FCFA',
    mds: (x, d = 2) => nb(x / 1e9, d) + ' Mds',
    m: (x, d = 0) => nb(x / 1e6, d) + ' M',
    pct: (x, d = 0) => nb(x, d) + ' %',
    d: (iso) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—',
  };
  const esc = App.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STATUS = {
    pos: ['Agréé', 'Approuvée', 'Payée', 'Payé', 'Réalisée', 'Attestée', 'Disponible', 'Résolue', 'Clôturé', 'Actif', 'Validée', 'Conforme', 'Basse', 'Signé', 'Fait'],
    info: ['Confirmée', 'Planifiée', 'En cours', 'En mission', 'En instruction', 'Soumise au MASAE', 'Planifié', 'En traitement', 'En cours de période', 'Validée – à payer', 'Moyenne', 'Ordonnancée'],
    crit: ['Soumise', 'En attente', 'En maintenance', 'Attente pièces', 'Diagnostic', 'Ouverte', 'Haute', 'À surveiller', 'En retard', 'Remboursé'],
    neg: ['Rejetée', 'Annulée', 'Immobilisé', 'Suspendu', 'Signal perdu', 'Non conforme', 'Dépassé'],
  };
  App.status = (s) => { let c = 'neu'; for (const k in STATUS) if (STATUS[k].includes(s)) c = k; return `<span class="status s-${c}">${esc(s)}</span>`; };

  // ---------- icônes (SVG maison) ----------
  const P = {
    tractor: 'M5 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 14V7h6l2 5h5a2 2 0 0 1 2 2v3M12 7v5',
    users: 'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM3 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M21 21v-1a6 6 0 0 0-4-5.6',
    check: 'M20 6L9 17l-5-5', doc: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
    money: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM6 9v.01M18 15v.01', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5l-2.4-.6l-.6-2.4z', calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
    map: 'M9 3L3 6v15l6-3l6 3l6-3V3l-6 3zM9 3v15M15 6v15', alert: 'M12 3l10 18H2zM12 10v5M12 18v.01', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6z',
    clock: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 7v5l3 3', bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',
    search: 'M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14zM21 21l-5-5', home: 'M3 11l9-8l9 8M5 9v12h14V9', plus: 'M12 5v14M5 12h14', card: 'M3 5h18v14H3zM3 10h18M7 15h4',
    building: 'M4 21V5l8-3l8 3v16M9 21v-5h6v5M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01', bank: 'M3 10l9-6l9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18',
    phone: 'M5 3h4l2 5l-3 2a11 11 0 0 0 6 6l2-3l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2', msg: 'M4 4h16v12H8l-4 4z', leaf: 'M5 21c0-9 5-15 16-16c0 11-6 16-15 16M5 21l8-8',
    gauge: 'M12 21a9 9 0 1 1 9-9M12 12l5-4', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', key: 'M15 7a4 4 0 1 0-3.9 5H11l-8 8v-3h3v-3h3l1.1-1.1A4 4 0 0 0 15 7z',
    tag: 'M3 12V3h9l9 9l-9 9zM8 8h.01', logout: 'M15 4h4v16h-4M10 17l5-5l-5-5M15 12H3', refresh: 'M4 4v6h6M20 20v-6h-6M5 15a8 8 0 0 0 14 3M19 9A8 8 0 0 0 5 6',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', star: 'M12 3l2.8 5.9l6.2.8l-4.6 4.4l1.2 6.2L12 17.3l-5.6 3l1.2-6.2L3 9.7l6.2-.8z', flag: 'M5 21V4h11l-2 4l2 4H5',
    back: 'M15 18l-6-6l6-6',
  };
  App.icon = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n] || P.grid}"/></svg>`;

  // ---------- UI : toast, dialog ----------
  App.toast = (msg) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); };
  App.dialog = ({ title, body, ok = 'Confirmer', okClass = 'primary', onOk, cancel = 'Annuler' }) => {
    const b = document.createElement('div'); b.className = 'dlg-back';
    b.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><div class="dh">${esc(title)}</div><div class="db">${body}</div><div class="df"><button class="btn ghost" data-x>${cancel}</button>${ok ? `<button class="btn ${okClass}" data-ok>${ok}</button>` : ''}</div></div>`;
    document.body.appendChild(b);
    const close = () => b.remove();
    b.querySelector('[data-x]').onclick = close; b.onclick = (e) => { if (e.target === b) close(); };
    const okb = b.querySelector('[data-ok]'); if (okb) okb.onclick = () => { if (onOk && onOk(b) === false) return; close(); };
    const f = b.querySelector('input,select,textarea'); if (f) f.focus();
    return b;
  };

  // ---------- graphiques SVG ----------
  App.bars = (data, { h = 180, unit = '', color = '#0070f2', fmt = (v) => nb(v) } = {}) => {
    const w = 560, pad = 28, max = Math.max(...data.map((d) => d.v), 1) * 1.15, bw = (w - pad * 2) / data.length;
    return `<svg viewBox="0 0 ${w} ${h + 30}" width="100%" style="max-height:${h + 40}px">` +
      [0, .5, 1].map((g) => `<line x1="${pad}" x2="${w - 8}" y1="${10 + (h - 10) * (1 - g)}" y2="${10 + (h - 10) * (1 - g)}" stroke="#e5e5e5"/>`).join('') +
      data.map((d, i) => { const bh = (h - 10) * d.v / max, x = pad + i * bw + bw * .18, y = h - bh;
        return `<rect x="${x}" y="${y}" width="${bw * .64}" height="${bh}" rx="4" fill="${d.c || color}"><title>${esc(d.l)} : ${fmt(d.v)} ${unit}</title></rect>` +
          `<text x="${x + bw * .32}" y="${y - 5}" text-anchor="middle" font-size="11" fill="#556b82">${d.v ? fmt(d.v) : ''}</text>` +
          `<text x="${x + bw * .32}" y="${h + 18}" text-anchor="middle" font-size="11" fill="#556b82">${esc(d.l)}</text>`; }).join('') + '</svg>';
  };
  App.donut = (parts, { size = 150, label = '', sub = '' } = {}) => {
    const tot = parts.reduce((s, p) => s + p.v, 0) || 1; let a = -Math.PI / 2; const r = 58, c = 75;
    const segs = parts.map((p) => { const a2 = a + 2 * Math.PI * p.v / tot; const large = a2 - a > Math.PI ? 1 : 0;
      const d = `M${c + r * Math.cos(a)} ${c + r * Math.sin(a)} A${r} ${r} 0 ${large} 1 ${c + r * Math.cos(a2 - 0.0001)} ${c + r * Math.sin(a2 - 0.0001)}`; a = a2;
      return `<path d="${d}" stroke="${p.c}" stroke-width="18" fill="none"><title>${esc(p.l)} : ${nb(p.v)}</title></path>`; }).join('');
    return `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 150 150" width="${size}" height="${size}">${segs}<text x="75" y="74" text-anchor="middle" font-size="20" font-weight="600" fill="#1d2d3e">${esc(label)}</text><text x="75" y="92" text-anchor="middle" font-size="10" fill="#556b82">${esc(sub)}</text></svg>
      <div class="chart-legend" style="flex-direction:column;gap:6px">${parts.map((p) => `<span><i style="background:${p.c}"></i>${esc(p.l)} : <b>${nb(p.v, p.v % 1 ? 2 : 0)}</b> (${nb(100 * p.v / tot)} %)</span>`).join('')}</div></div>`;
  };
  App.spark = (vals, color = '#0070f2') => { const w = 140, h = 40, mx = Math.max(...vals), mn = Math.min(...vals), sp = mx - mn || 1;
    const pts = vals.map((v, i) => `${(i * w / (vals.length - 1)).toFixed(1)},${(h - 4 - (v - mn) / sp * (h - 8)).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/><polygon points="0,${h} ${pts} ${w},${h}" fill="${color}" opacity=".08"/></svg>`; };
  App.bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.min(100, 100 * v / (max || 1)).toFixed(1)}%"></i></div>`;

  // ---------- composants de page ----------
  App.tile = (t) => `<div class="tile" tabindex="0" data-go="${t.go}">${t.badge ? `<span class="badge-new">${t.badge}</span>` : ''}
    <div class="t-title">${esc(t.title)}</div><div class="t-sub">${esc(t.sub || '')}</div>
    <div class="t-body">${t.spark ? t.spark : t.kpi != null ? `<div><span class="t-kpi ${t.kc || ''}">${t.kpi}</span><span class="t-unit">${esc(t.unit || '')}</span></div>` : '<div></div>'}<span class="t-icon">${App.icon(t.icon || 'grid', 28)}</span></div>
    <div class="t-foot">${esc(t.foot || '')}</div></div>`;
  App.launchpad = (hello, groups) => `<div class="lp-hero"><div><h1>${hello}</h1><div class="sub">${esc(App.account().role)} · Campagne d’hivernage 2027 · Données au ${F.d(D.DEMO_DATE)}</div></div>
    <div class="actions"><button class="btn" data-act="reset">${App.icon('refresh', 16)} Réinitialiser la démo</button></div></div>` +
    groups.map((g) => `<div class="section-title">${esc(g.title)}</div><div class="tiles">${g.tiles.map(App.tile).join('')}</div>`).join('');
  App.head = (crumbs, title, sub, right = '') => `<div class="page-head"><div class="crumbs">${crumbs.map((c) => c.go ? `<a data-go="${c.go}">${esc(c.l)}</a>` : esc(c.l)).join(' / ')}</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${right}</div></div></div>`;
  App.kpis = (arr) => `<div class="grid g4" style="margin:12px 0 16px">${arr.map((k) => `<div class="kpi"><div class="l">${esc(k.l)}</div><div class="v" ${k.c ? `style="color:${k.c}"` : ''}>${k.v}</div><div class="f">${k.f || ''}</div></div>`).join('')}</div>`;
  App.fields = (pairs) => `<div class="form-grid">${pairs.map(([l, v]) => `<div class="fv"><div class="l">${esc(l)}</div><div class="v">${v == null ? '—' : v}</div></div>`).join('')}</div>`;
  App.timeline = (items) => `<div class="timeline">${items.map((i) => `<div class="tl ${i.cls || ''}"><div class="t">${esc(i.t)}</div><div class="d">${i.d || ''}</div></div>`).join('')}</div>`;

  /* Liste (list report) : filtres + tableau paginé.  cfg = {key, rows, cols:[{h, v(row), num, sort}], filters:[{id, label, opts}], search(row), go(row), toolbar, title} */
  App.list = (cfg) => {
    const st = App.listState[cfg.key] = App.listState[cfg.key] || { q: '', f: {}, page: 0 };
    const html = `<div class="filterbar"><div class="field" style="flex:1;min-width:220px"><label>Recherche</label><input class="input" data-lq placeholder="Rechercher…" value="${esc(st.q)}"></div>
      ${(cfg.filters || []).map((f) => `<div class="field"><label>${esc(f.label)}</label><select data-lf="${f.id}"><option value="">Tous</option>${f.opts.map((o) => `<option ${st.f[f.id] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`).join('')}
      <button class="btn" data-lclear>Effacer</button></div>
      <div class="table-wrap"><div class="table-toolbar"><span class="tt">${esc(cfg.title)} <span class="muted" data-lcount></span></span><div class="actions">${cfg.toolbar || ''}</div></div><div data-ltable></div></div>`;
    const after = (root) => {
      const draw = () => {
        const q = st.q.toLowerCase();
        let rows = cfg.rows.filter((r) => (!q || cfg.search(r).toLowerCase().includes(q)) && (cfg.filters || []).every((f) => !st.f[f.id] || f.get(r) === st.f[f.id]));
        const per = 25, pages = Math.max(1, Math.ceil(rows.length / per)); if (st.page >= pages) st.page = 0;
        root.querySelector('[data-lcount]').textContent = '(' + nb(rows.length) + ')';
        const slice = rows.slice(st.page * per, st.page * per + per);
        root.querySelector('[data-ltable]').innerHTML = rows.length ? `<table><thead><tr>${cfg.cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>
          ${slice.map((r, i) => `<tr class="${cfg.go ? 'click' : ''}" data-i="${st.page * per + i}">${cfg.cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.v(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>
          ${pages > 1 ? `<div class="pager"><button class="btn" data-pg="-1" ${st.page === 0 ? 'disabled' : ''}>Précédent</button> Page ${st.page + 1} / ${pages} <button class="btn" data-pg="1" ${st.page >= pages - 1 ? 'disabled' : ''}>Suivant</button></div>` : ''}`
          : `<div class="empty">Aucun élément ne correspond aux critères.</div>`;
        root.querySelectorAll('[data-i]').forEach((tr) => tr.onclick = (e) => { if (e.target.closest('button')) return; cfg.go && cfg.go(rows[+tr.dataset.i]); });
        root.querySelectorAll('[data-pg]').forEach((b) => b.onclick = () => { st.page += +b.dataset.pg; draw(); });
      };
      root.querySelector('[data-lq]').oninput = (e) => { st.q = e.target.value; st.page = 0; draw(); };
      root.querySelectorAll('[data-lf]').forEach((s) => s.onchange = () => { st.f[s.dataset.lf] = s.value; st.page = 0; draw(); });
      root.querySelector('[data-lclear]').onclick = () => { st.q = ''; st.f = {}; st.page = 0; App.render(); };
      draw();
    };
    return { html, after };
  };

  /* Page objet : header + sections ancrées */
  App.objectPage = ({ crumbs, title, sub, status, attrs, actions, sections }) => {
    const html = `${App.head(crumbs, '', '')}<div class="obj-head"><div class="row"><div><h1>${title}</h1><div class="sub">${sub || ''}</div></div><div class="actions">${actions || ''}</div></div>
      <div class="attrs">${status ? `<div class="attr"><div class="l">Statut</div><div class="v">${App.status(status)}</div></div>` : ''}${(attrs || []).map(([l, v, big]) => `<div class="attr"><div class="l">${esc(l)}</div><div class="v ${big ? 'big' : ''}">${v}</div></div>`).join('')}</div></div>
      <div class="anchors">${sections.map((s, i) => `<a data-anchor="sec${i}" class="${i === 0 ? 'on' : ''}">${esc(s.t)}</a>`).join('')}</div>
      ${sections.map((s, i) => `<div class="card" id="sec${i}"><h2>${esc(s.t)}</h2>${s.html}</div>`).join('')}`;
    return html;
  };

  // ---------- routage ----------
  const SPACES = {
    ministere: { label: 'Espace Ministère de l’Agriculture (MASAE)', short: 'Espace Ministère', color: '#00853f', icon: 'building' },
    cosias: { label: 'COSIAS – Administration', short: 'Espace COSIAS', color: '#0070f2', icon: 'tractor' },
    agriculteur: { label: 'Espace Agriculteurs agréés', short: 'Espace Agriculteur', color: '#b35c00', icon: 'leaf' },
  };
  App.SPACES = SPACES;
  const MODE = App.MODE = window.COSIAS_MODE || 'all';
  const ALLOWED = MODE === 'backoffice' ? ['ministere', 'cosias'] : MODE === 'usagers' ? ['agriculteur'] : Object.keys(SPACES);
  App.ALLOWED = ALLOWED;
  const HOME = MODE === 'usagers' ? '#/accueil' : '#/login';
  App.go = (h) => { location.hash = h; };
  App.parse = () => { const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent); return parts; };

  App.render = () => {
    const root = document.getElementById('app'); const parts = App.parse();
    document.querySelectorAll('.popover,.dlg-back').forEach((p) => p.remove());
    if (!parts.length) { App.go(HOME); return; }
    if (parts[0] === 'accueil' && MODE !== 'backoffice' && App.views.accueil) { document.body.className = 'landing'; root.innerHTML = App.views.accueil(); App.views.accueilAfter && App.views.accueilAfter(root); window.scrollTo(0, 0); return; }
    if (parts[0] === 'inscription' && MODE === 'backoffice') { App.go(HOME); return; }
    if (parts[0] === 'login') { if (parts[1] && !ALLOWED.includes(parts[1])) { App.go('#/login/' + ALLOWED[0]); return; } document.body.className = ''; root.innerHTML = App.views.login(parts[1]); App.views.loginAfter(root, parts[1]); return; }
    if (parts[0] === 'inscription') { root.innerHTML = App.views.inscription(); App.views.inscriptionAfter(root); return; }
    const space = parts[0];
    if (!SPACES[space] || !ALLOWED.includes(space)) { App.go(HOME); return; }
    if (!App.session || App.session.space !== space) { App.go('#/login/' + space); return; }
    document.documentElement.style.setProperty('--accent', SPACES[space].color);
    const view = App.spaces[space];
    let out;
    try { out = view(parts.slice(1)); } catch (e) { console.error(e); out = { html: `<div class="page"><div class="strip err">Erreur d’affichage : ${esc(e.message)}</div></div>` }; }
    if (typeof out === 'string') out = { html: out };
    document.body.className = 'space-' + space;
    root.innerHTML = App.shell(space) + `<main class="page">${out.html}</main><footer class="site-foot"><span>Plateforme COSIAS – démonstration réalisée pour le projet PPP de mécanisation agricole. Ce site n’est pas un site officiel de l’État du Sénégal.</span><span>Données fictives · v1.0</span></footer>`;
    App.bindShell(root, space);
    root.querySelectorAll('[data-go]').forEach((el) => { el.onclick = () => App.go(el.dataset.go); el.onkeydown = (e) => { if (e.key === 'Enter') App.go(el.dataset.go); }; });
    root.querySelectorAll('[data-act="reset"]').forEach((b) => b.onclick = () => App.dialog({ title: 'Réinitialiser la démonstration', body: 'Toutes les actions effectuées pendant la démonstration (validations, réservations, paiements…) seront effacées sur ce navigateur.', ok: 'Réinitialiser', onOk: App.reset }));
    root.querySelectorAll('[data-anchor]').forEach((a) => a.onclick = () => { root.querySelectorAll('[data-anchor]').forEach((x) => x.classList.remove('on')); a.classList.add('on'); const t = document.getElementById(a.dataset.anchor); window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - 70, behavior: 'smooth' }); });
    if (out.after) out.after(root);
    window.scrollTo(0, 0);
  };

  App.shell = (space) => {
    const a = App.account(); const ini = a.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const notifs = App.db.notifications[space] || [];
    return `<header class="shell"><div class="logo" data-go="#/${space}"><div class="logo-mark">CS</div><span class="title">COSIAS</span><span class="space">${esc(SPACES[space].label)}</span></div><div class="grow"></div>
      <div class="shell-search">${App.icon('search', 16)}<input data-gsearch placeholder="Rechercher un dossier, un engin, un agriculteur…"></div>
      <button class="icon-btn" data-notif title="Notifications">${App.icon('bell')}${notifs.length ? `<span class="dot">${notifs.length}</span>` : ''}</button>
      <div class="avatar" data-me title="${esc(a.name)}">${esc(ini)}</div></header>`;
  };
  App.bindShell = (root, space) => {
    const a = App.account();
    root.querySelector('[data-me]').onclick = (e) => {
      e.stopPropagation(); document.querySelectorAll('.popover').forEach((p) => p.remove());
      const p = document.createElement('div'); p.className = 'popover';
      p.innerHTML = `<div class="ph"><b>${esc(a.name)}</b><div class="small muted">${esc(a.role)}</div><div class="small muted">Identifiant : ${esc(a.login)}</div></div>
        <div class="pi" data-go="#/${space}">${App.icon('home', 18)} Page d’accueil</div>
        <div class="pi" data-x-reset>${App.icon('refresh', 18)} Réinitialiser la démo</div>
        <div class="pi" data-x-out>${App.icon('logout', 18)} Se déconnecter</div>`;
      document.body.appendChild(p);
      p.querySelector('[data-go]').onclick = () => { p.remove(); App.go('#/' + space); };
      p.querySelector('[data-x-reset]').onclick = () => { p.remove(); App.reset(); };
      p.querySelector('[data-x-out]').onclick = () => { LS.del(SS_KEY); App.session = null; App.go('#/login/' + space); };
    };
    root.querySelector('[data-notif]').onclick = (e) => {
      e.stopPropagation(); document.querySelectorAll('.popover').forEach((p) => p.remove());
      const p = document.createElement('div'); p.className = 'popover'; p.style.right = '56px';
      p.innerHTML = `<div class="ph"><b>Notifications</b></div>` + (App.db.notifications[space] || []).map((n) => `<div class="notif">${esc(n.t)}<br><small>${esc(n.d)}</small></div>`).join('');
      document.body.appendChild(p);
    };
    const gs = root.querySelector('[data-gsearch]');
    gs.onkeydown = (e) => { if (e.key !== 'Enter') return; const q = gs.value.trim().toLowerCase(); if (!q) return; const r = App.searchIn(space, q); if (r) App.go(r); else App.toast('Aucun résultat pour « ' + gs.value + ' »'); };
  };
  document.addEventListener('click', (e) => { if (!e.target.closest('.popover')) document.querySelectorAll('.popover').forEach((p) => p.remove()); });

  App.searchIn = (space, q) => {
    const db = App.db; const m = (s) => String(s).toLowerCase().includes(q);
    if (space === 'agriculteur') { const r = db.resas.find((x) => x.farmerId === App.session.farmerId && (m(x.id) || m(x.operation))); return r ? '#/agriculteur/prestations/' + r.id : null; }
    const f = db.farmers.find((x) => m(x.id) || m(x.nom)); const e = db.fleet.find((x) => m(x.id));
    const r = db.resas.find((x) => m(x.id)); const d = db.demandes.find((x) => m(x.id) || m(x.nom));
    if (space === 'ministere') { if (d) return '#/ministere/agrements/' + d.id; if (f) return '#/ministere/agriculteurs/' + f.id; if (r) return '#/ministere/prestations'; if (e) return '#/ministere/flotte'; }
    if (space === 'cosias') { if (e) return '#/cosias/flotte/' + e.id; if (r) return '#/cosias/prestations/' + r.id; const o = db.ots.find((x) => m(x.id)); if (o) return '#/cosias/maintenance/' + o.id; if (f) return '#/cosias/prestations'; }
    return null;
  };

  // ---------- Connexion ----------
  App.views.login = (space) => {
    space = ALLOWED.includes(space) ? space : ALLOWED[0];
    const m = D.MODEL;
    return `<div class="login-wrap"><section class="login-art"><svg class="star" viewBox="0 0 100 100"><polygon points="50,5 61,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 39,38" fill="#fff"/></svg>
      <div><div style="display:flex;gap:12px;align-items:center"><div class="logo-mark" style="width:44px;height:44px;font-size:16px;background:rgba(255,255,255,.18)">CS</div><b style="font-size:18px">${MODE === 'usagers' ? 'Sunu Allô Tracteur · Espace agriculteurs' : MODE === 'backoffice' ? 'COSIAS · Back-office PPP' : 'COSIAS · Sunu Allô Tracteur'}</b></div>
      <h1 style="margin-top:48px">${MODE === 'usagers' ? 'Votre tracteur, à l’heure, près de chez vous' : 'Plateforme de gestion du PPP de mécanisation agricole'}</h1>
      <p>${MODE === 'usagers' ? 'Réservez labour, semis ou offsetage en quelques clics. L’État prend en charge la moitié du prix de chaque heure ; vous payez le reste par mobile money.' : MODE === 'backoffice' ? 'Espace de travail de l’autorité contractante (MASAE) et de l’opérateur COSIAS : agréments, heures subventionnées, prestations, flotte, maintenance, attestations de service fait et paiement du forfait.' : 'Un portail unique pour l’autorité contractante (MASAE), l’opérateur COSIAS et les agriculteurs agréés : agréments, heures subventionnées, réservations de tracteurs, suivi de flotte, attestations de service fait et paiement du forfait.'}</p>${MODE === 'usagers' ? '<p><a href="#/accueil" style="color:#fff;text-decoration:underline">← Retour à l’accueil</a></p>' : ''}</div>
      <div class="facts"><div><b>520</b>tracteurs ALBAYRAK</div><div><b>350</b>motoculteurs</div><div><b>${F.n(m.forfait / 1e9)} Mds</b>forfait annuel État</div><div><b>5</b>régions · 5 centres</div><div><b>50 %</b>part État par heure</div><div><b>5 ans</b>contrat renouvelable</div></div></section>
      <section class="login-form"><div class="login-card"><h1>Connexion</h1><div class="sub">${ALLOWED.length > 1 ? 'Choisissez votre espace' : 'Espace des agriculteurs agréés'}</div>
      <div class="space-pick">${ALLOWED.length < 2 ? '' : ALLOWED.map((k) => `<button data-sp="${k}" class="${k === space ? 'on' : ''}">${App.icon(SPACES[k].icon, 22)}${esc(SPACES[k].short.replace('Espace ', ''))}</button>`).join('')}</div>
      <form data-login><div class="field"><label>Identifiant</label><input class="input" name="u" autocomplete="username" required></div>
      <div class="field"><label>Mot de passe</label><input class="input" name="p" type="password" autocomplete="current-password" required></div>
      <div data-err></div><button class="btn primary" style="width:100%;justify-content:center;height:40px">Se connecter</button></form>
      ${space === 'agriculteur' ? `<p class="small" style="margin-top:12px">Pas encore agréé ? <a href="#/inscription">Déposer une demande d’agrément</a></p>` : ''}
      <div class="demo-accts"><b>Comptes de démonstration</b> (cliquer pour remplir) :${D.ACCOUNTS.filter((a) => a.space === space).map((a) => `<div class="acc" data-fill="${a.login}"><span>${esc(a.login)}</span><span>${esc(a.role)}</span></div>`).join('')}</div>
      <div class="strip info" style="margin-top:16px">Démonstration COSIAS : ce portail n’est pas un site officiel de l’État du Sénégal. Données fictives établies à partir des hypothèses du dossier COSIAS.</div></div></section></div>`;
  };
  App.views.loginAfter = (root, space) => {
    space = ALLOWED.includes(space) ? space : ALLOWED[0];
    root.querySelectorAll('[data-sp]').forEach((b) => b.onclick = () => App.go('#/login/' + b.dataset.sp));
    root.querySelectorAll('[data-fill]').forEach((r) => r.onclick = () => { const a = D.ACCOUNTS.find((x) => x.login === r.dataset.fill); const f = root.querySelector('[data-login]'); f.u.value = a.login; f.p.value = a.pwd; });
    root.querySelector('[data-login]').onsubmit = (e) => {
      e.preventDefault(); const f = e.target; const a = D.ACCOUNTS.find((x) => x.login === f.u.value.trim().toLowerCase() && x.pwd === f.p.value);
      if (!a) { root.querySelector('[data-err]').innerHTML = '<div class="strip err">Identifiant ou mot de passe incorrect.</div>'; return; }
      if (a.space !== space) { root.querySelector('[data-err]').innerHTML = `<div class="strip warn">Ce compte appartient à l’${esc(SPACES[a.space].short)}. Redirection…</div>`; }
      App.session = { login: a.login, space: a.space, farmerId: a.farmerId || null }; LS.set(SS_KEY, JSON.stringify(App.session));
      App.log('Connexion', SPACES[a.space].short); App.go('#/' + a.space);
    };
  };

  // ---------- Demande d'agrément publique ----------
  App.views.inscription = () => `<main class="page" style="max-width:860px">${App.head([{ l: 'Connexion', go: '#/login/agriculteur' }], 'Demande d’agrément – Agriculteur', 'Accédez aux heures de mécanisation subventionnées par l’État (part État : 50 % du tarif horaire).')}
    <form class="card" data-insc><div class="form-grid">
      <div class="field"><label>Type de demandeur</label><select name="type"><option>Individuel</option><option>GIE</option><option>Coopérative</option></select></div>
      <div class="field"><label>Nom / raison sociale *</label><input class="input" name="nom" required></div>
      <div class="field"><label>Téléphone (mobile money) *</label><input class="input" name="tel" required placeholder="77 000 00 00"></div>
      <div class="field"><label>Région *</label><select name="region">${D.REGIONS.map((r) => `<option>${r.name}</option>`).join('')}</select></div>
      <div class="field"><label>Commune *</label><input class="input" name="commune" required></div>
      <div class="field"><label>Culture principale</label><input class="input" name="culture" value="Arachide"></div>
      <div class="field"><label>Superficie exploitée (ha) *</label><input class="input" name="sup" type="number" min="1" value="10" required></div>
      <div class="field"><label>Nombre de membres</label><input class="input" name="membres" type="number" min="1" value="1"></div>
    </div><div class="field" style="margin-top:14px"><label>Pièces justificatives</label><div class="small muted">Pièce d’identité ou NINEA, attestation d’exploitation (mairie / chef de village), plan de parcelle ou liste des membres. (Simulation : les pièces sont réputées jointes.)</div></div>
    <div style="margin-top:16px" class="actions"><button class="btn primary">Envoyer la demande</button><a class="btn" href="#/login/agriculteur">Annuler</a></div></form></main>`;
  App.views.inscriptionAfter = (root) => {
    root.querySelector('[data-insc]').onsubmit = (e) => {
      e.preventDefault(); const f = e.target; const id = 'DAG-27-' + String(500 + App.db.demandes.length).padStart(4, '0');
      const sup = +f.sup.value || 1;
      App.db.demandes.unshift({ id, nom: f.nom.value, type: f.type.value, region: f.region.value, commune: f.commune.value, culture: f.culture.value, sup, membres: +f.membres.value || 1, tel: f.tel.value, date: D.DEMO_DATE, statut: 'Soumise', pieces: ['Pièce d’identité / NINEA', 'Attestation d’exploitation', 'Plan de parcelle'], avisSddr: null, motif: null, quotaPropose: Math.round(sup * 4 / 10) * 10 + 20 });
      App.db.notifications.ministere.unshift({ t: 'Nouvelle demande d’agrément ' + id + ' – ' + f.nom.value, d: F.d(D.DEMO_DATE) });
      App.log('Demande d’agrément déposée', id); App.save();
      root.querySelector('main').innerHTML = `<div class="card" style="margin-top:32px;text-align:center;padding:40px"><div style="color:var(--pos)">${App.icon('check', 48)}</div><h1>Demande enregistrée</h1><p class="sub">Référence <b>${id}</b>. Elle est transmise au MASAE (SDDR / DMER) pour instruction. Vous serez notifié par SMS.</p><p class="small muted">En démonstration : la demande est instruite par le Ministère depuis la plateforme back-office.</p><div class="actions" style="justify-content:center"><a class="btn primary" href="${MODE === 'usagers' ? '#/accueil' : '#/login/ministere'}">${MODE === 'usagers' ? 'Retour à l’accueil' : 'Aller à l’espace Ministère'}</a><a class="btn" href="#/login/agriculteur">Se connecter</a></div></div>`;
    };
  };

  // ---------- démarrage ----------
  window.addEventListener('hashchange', App.render);
  window.addEventListener('DOMContentLoaded', () => {
    const path = location.pathname.replace(/\/+$/, '').split('/').pop();
    if (!location.hash && SPACES[path]) { history.replaceState(null, '', '/#/login/' + path); }
    else if (!location.hash && path === 'inscription') { history.replaceState(null, '', '/#/inscription'); }
    App.render();
  });
})();
