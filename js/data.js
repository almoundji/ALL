/* COSIAS – Plateforme de démonstration. Toutes les données sont fictives,
   dérivées des hypothèses du dossier (Fiche PPP, OIPR, modèle financier V4). */
(function () {
  'use strict';
  const DEMO_DATE = '2027-08-14';

  // ---------- Comptes de démonstration (identifiants de test uniquement) ----------
  const ACCOUNTS = [
    { login: 'masae.dmer', pwd: 'Demo-Masae-2027', space: 'ministere', name: 'Aminata Sarr', role: 'Chef de division – DMER', perms: ['agrement', 'quota', 'attestation', 'qualite', 'contrat'], region: null },
    { login: 'masae.daf', pwd: 'Demo-Daf-2027', space: 'ministere', name: 'Ousmane Faye', role: 'DAF – Ordonnancement du forfait', perms: ['paiement', 'attestation', 'contrat'], region: null },
    { login: 'masae.sddr.kaolack', pwd: 'Demo-Sddr-2027', space: 'ministere', name: 'Fatou Diouf', role: 'Agent SDDR – Kaolack', perms: ['agrement'], region: 'Kaolack' },
    { login: 'cosias.admin', pwd: 'Demo-Cosias-2027', space: 'cosias', name: 'Mamadou Ndiaye', role: 'Administrateur plateforme', perms: ['all'], region: null },
    { login: 'cosias.exploitation', pwd: 'Demo-Exploit-2027', space: 'cosias', name: 'Ibrahima Ba', role: 'Responsable exploitation (OUMOU GROUP)', perms: ['missions', 'flotte', 'reservations'], region: null },
    { login: 'cosias.maintenance', pwd: 'Demo-Sismar-2027', space: 'cosias', name: 'Cheikh Mbaye', role: 'Chef d’atelier maintenance (SISMAR)', perms: ['maintenance', 'flotte'], region: null },
    { login: 'cosias.finance', pwd: 'Demo-Finance-2027', space: 'cosias', name: 'Awa Gueye', role: 'Directrice administrative et financière', perms: ['facturation', 'finance'], region: null },
    { login: 'agri.diop', pwd: 'Demo-Agri-2027', space: 'agriculteur', name: 'Moussa Diop', role: 'Producteur individuel – Kaolack', farmerId: 'AGR-27-00001' },
    { login: 'agri.gie.ziguinchor', pwd: 'Demo-Gie-2027', space: 'agriculteur', name: 'GIE Femmes de Bignona', role: 'GIE (32 membres) – Ziguinchor', farmerId: 'AGR-27-00002' },
    { login: 'agri.coop.dagana', pwd: 'Demo-Coop-2027', space: 'agriculteur', name: 'Coopérative rizicole de Dagana', role: 'Coopérative – Saint-Louis', farmerId: 'AGR-27-00003' },
  ];

  // ---------- Référentiels ----------
  const REGIONS = [
    { code: 'THS', name: 'Thiès', zone: 'Niayes / Centre principal', centre: 'Centre principal de Thiès', tractors: 120, moto: 70, color: '#0070f2' },
    { code: 'KLK', name: 'Kaolack', zone: 'Bassin arachidier', centre: 'CRC 2 – Kaolack', tractors: 140, moto: 90, color: '#30914c' },
    { code: 'STL', name: 'Saint-Louis', zone: 'Vallée du Fleuve', centre: 'CRC 1 – Saint-Louis', tractors: 110, moto: 80, color: '#7858ff' },
    { code: 'TAM', name: 'Tambacounda', zone: 'Tamba-Kédougou / Casamance orientale', centre: 'CRC 3 – Tambacounda', tractors: 80, moto: 50, color: '#e76500' },
    { code: 'ZIG', name: 'Ziguinchor', zone: 'Casamance / Kolda', centre: 'CRC 4 – Ziguinchor', tractors: 70, moto: 60, color: '#c0399f' },
  ];
  const COMMUNES = {
    'Thiès': ['Tivaouane', 'Mboro', 'Pout', 'Khombole', 'Notto', 'Mékhé'],
    'Kaolack': ['Nioro du Rip', 'Kahone', 'Gandiaye', 'Ndoffane', 'Médina Sabakh', 'Paoskoto'],
    'Saint-Louis': ['Dagana', 'Richard-Toll', 'Ross Béthio', 'Podor', 'Rao', 'Ndiayène Pendao'],
    'Tambacounda': ['Koumpentoum', 'Goudiry', 'Maka Colibantang', 'Dialacoto', 'Kédougou', 'Bakel'],
    'Ziguinchor': ['Bignona', 'Oussouye', 'Kolda', 'Sédhiou', 'Diouloulou', 'Niaguis'],
  };
  const CULTURES = {
    'Thiès': ['Maraîchage', 'Arachide', 'Mil', 'Niébé'],
    'Kaolack': ['Arachide', 'Mil', 'Maïs', 'Sorgho'],
    'Saint-Louis': ['Riz irrigué', 'Oignon', 'Tomate', 'Maïs'],
    'Tambacounda': ['Coton', 'Maïs', 'Arachide', 'Sorgho'],
    'Ziguinchor': ['Riz pluvial', 'Arachide', 'Maïs', 'Mil'],
  };
  // Grille tarifaire – modèle financier V4, scénario Base (FCFA/heure)
  const TARIFS = [
    { code: 'T75', label: 'Tracteur 75 CV', type: 'Tracteur', cv: 75, tarif: 30000, qty: 156, prix: 12524526 },
    { code: 'T85', label: 'Tracteur 85 CV', type: 'Tracteur', cv: 85, tarif: 35000, qty: 156, prix: 13351086 },
    { code: 'T95', label: 'Tracteur 95 CV', type: 'Tracteur', cv: 95, tarif: 45000, qty: 130, prix: 15438150 },
    { code: 'T105', label: 'Tracteur 105 CV', type: 'Tracteur', cv: 105, tarif: 60000, qty: 78, prix: 15954750 },
    { code: 'MOT', label: 'Motoculteur 7-15 CV', type: 'Motoculteur', cv: 12, tarif: 7000, qty: 350, prix: 3372000 },
  ];
  const OUTILS = [
    { code: 'OFF', label: 'Offset (pulvériseur)', tarif: 15000 },
    { code: 'SEM', label: 'Semoir', tarif: 5000 },
    { code: 'CHA', label: 'Charrue', tarif: 7500 },
    { code: 'REM', label: 'Remorque 5T', tarif: 0 },
  ];
  const OPERATIONS = [
    { code: 'LAB', label: 'Labour', engin: 'T85', outil: 'CHA', hHa: 2.0 },
    { code: 'OFS', label: 'Offsetage / pulvérisage', engin: 'T95', outil: 'OFF', hHa: 1.2 },
    { code: 'SEM', label: 'Semis mécanisé', engin: 'T75', outil: 'SEM', hHa: 0.8 },
    { code: 'BIL', label: 'Billonnage', engin: 'T85', outil: 'CHA', hHa: 1.5 },
    { code: 'PDB', label: 'Préparation de bas-fonds (motoculteur)', engin: 'MOT', outil: null, hHa: 6 },
    { code: 'TRA', label: 'Transport de récolte', engin: 'T75', outil: 'REM', hHa: 0.5 },
  ];
  const PART_ETAT = 0.5; // Modèle V4 : subvention État = 50 % des revenus usagers

  // ---------- Générateur pseudo-aléatoire déterministe ----------
  let seed = 20270814;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const between = (a, b) => Math.floor(a + rnd() * (b - a + 1));
  const pad = (n, l) => String(n).padStart(l, '0');
  const addDays = (iso, d) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };

  const PRENOMS = ['Moussa', 'Mamadou', 'Ibrahima', 'Cheikh', 'Abdoulaye', 'Ousmane', 'Modou', 'Aliou', 'Babacar', 'Serigne', 'Pape', 'Lamine', 'Malick', 'Saliou', 'Assane', 'Fatou', 'Aminata', 'Awa', 'Mariama', 'Khady', 'Ndeye', 'Aïssatou', 'Coumba', 'Rokhaya', 'Seynabou', 'Bineta', 'Adama', 'Souleymane', 'El Hadji', 'Djibril'];
  const NOMS = ['Diop', 'Ndiaye', 'Fall', 'Sow', 'Ba', 'Gueye', 'Sarr', 'Faye', 'Diouf', 'Cissé', 'Mbaye', 'Kane', 'Thiam', 'Diallo', 'Sy', 'Seck', 'Niang', 'Ndao', 'Diatta', 'Badji', 'Sané', 'Coly', 'Camara', 'Touré', 'Dramé', 'Mané', 'Wade', 'Dieng', 'Lo', 'Sène'];
  const fullName = () => pick(PRENOMS) + ' ' + pick(NOMS);
  const phone = () => '7' + pick(['7', '8', '6', '0']) + ' ' + between(100, 999) + ' ' + pad(between(0, 99), 2) + ' ' + pad(between(0, 99), 2);

  function build() {
    seed = 20270814;
    // ----- Agriculteurs agréés -----
    const farmers = [];
    const fixed = [
      { id: 'AGR-27-00001', nom: 'Moussa Diop', type: 'Individuel', region: 'Kaolack', commune: 'Nioro du Rip', culture: 'Arachide', sup: 12, membres: 1, tel: '77 412 08 33', quota: 60, used: 22, femmes: false },
      { id: 'AGR-27-00002', nom: 'GIE Femmes de Bignona', type: 'GIE', region: 'Ziguinchor', commune: 'Bignona', culture: 'Riz pluvial', sup: 48, membres: 32, tel: '78 560 11 20', quota: 240, used: 96, femmes: true },
      { id: 'AGR-27-00003', nom: 'Coopérative rizicole de Dagana', type: 'Coopérative', region: 'Saint-Louis', commune: 'Dagana', culture: 'Riz irrigué', sup: 310, membres: 118, tel: '76 233 45 90', quota: 900, used: 512, femmes: false },
    ];
    fixed.forEach((f) => farmers.push(Object.assign({ statut: 'Agréé', dateAgr: '2027-03-0' + between(1, 9), ninea: null, cni: '1' + between(100, 999) + between(1970, 2000) + pad(between(0, 99999), 5) }, f)));
    for (let i = 4; i <= 260; i++) {
      const r = REGIONS[i % 5].name;
      const t = rnd() < 0.68 ? 'Individuel' : rnd() < 0.6 ? 'GIE' : 'Coopérative';
      const sup = t === 'Individuel' ? between(3, 25) : t === 'GIE' ? between(20, 80) : between(80, 400);
      const quota = Math.round(sup * 4 / 10) * 10 + 20;
      const femmes = t === 'GIE' ? rnd() < 0.5 : rnd() < 0.18;
      farmers.push({
        id: 'AGR-27-' + pad(i, 5),
        nom: t === 'Individuel' ? fullName() : (t === 'GIE' ? 'GIE ' + pick(['Bokk Jom', 'Jappo', 'And Liggey', 'Dimbali', 'Book Diom', 'Takku Liggey', 'Femmes de', 'Jeunes de']) + ' ' + pick(COMMUNES[r]) : 'Coopérative agricole de ' + pick(COMMUNES[r])),
        type: t, region: r, commune: pick(COMMUNES[r]), culture: pick(CULTURES[r]), sup, membres: t === 'Individuel' ? 1 : t === 'GIE' ? between(10, 60) : between(40, 250),
        tel: phone(), quota, used: Math.min(quota, Math.round(quota * (0.15 + rnd() * 0.75))), femmes,
        statut: rnd() < 0.04 ? 'Suspendu' : 'Agréé', dateAgr: addDays('2027-02-01', between(0, 150)),
        cni: '1' + between(100, 999) + between(1965, 2004) + pad(between(0, 99999), 5),
      });
    }
    // ----- Demandes d'agrément -----
    const demandes = [];
    for (let i = 1; i <= 22; i++) {
      const r = REGIONS[(i * 3) % 5].name; const t = rnd() < 0.6 ? 'Individuel' : rnd() < 0.5 ? 'GIE' : 'Coopérative';
      const sup = t === 'Individuel' ? between(3, 20) : between(25, 250);
      const st = i <= 9 ? 'Soumise' : i <= 15 ? 'En instruction' : i <= 19 ? 'Approuvée' : 'Rejetée';
      demandes.push({
        id: 'DAG-27-' + pad(400 + i, 4), nom: t === 'Individuel' ? fullName() : (t === 'GIE' ? 'GIE ' + pick(['Ande Sopi', 'Liggeyal Ndaw', 'Jappale', 'Femmes rurales']) + ' de ' + pick(COMMUNES[r]) : 'Coopérative de ' + pick(COMMUNES[r])),
        type: t, region: r, commune: pick(COMMUNES[r]), culture: pick(CULTURES[r]), sup, membres: t === 'Individuel' ? 1 : between(12, 120),
        tel: phone(), date: addDays(DEMO_DATE, -between(1, 40)), statut: st, pieces: ['Pièce d’identité / NINEA', 'Attestation d’exploitation (mairie)', t === 'Individuel' ? 'Plan de parcelle' : 'Liste des membres'],
        avisSddr: st === 'Soumise' ? null : pick(['Favorable', 'Favorable', 'Favorable sous réserve de visite terrain']), motif: st === 'Rejetée' ? pick(['Exploitation hors zone de couverture Phase 1', 'Pièces justificatives incomplètes']) : null,
        quotaPropose: Math.round(sup * 4 / 10) * 10 + 20,
      });
    }
    // ----- Flotte -----
    const fleet = [];
    let n = 0;
    const drivers = [];
    for (let d = 1; d <= 180; d++) drivers.push({ id: 'CND-' + pad(d, 3), nom: fullName(), tel: phone(), contrat: d <= 90 ? 'CDI' : 'CDD saisonnier', region: REGIONS[d % 5].name, permis: 'Catégorie ' + pick(['C', 'C', 'C/E']), heures: between(180, 620) });
    TARIFS.forEach((tp) => {
      for (let i = 0; i < tp.qty; i++) {
        n++;
        // répartition régionale proportionnelle
        let acc = 0; const key = tp.type === 'Tracteur' ? 'tractors' : 'moto'; const tot = REGIONS.reduce((s, r) => s + r[key], 0);
        const x = rnd() * tot; let reg = REGIONS[0];
        for (const r of REGIONS) { acc += r[key]; if (x <= acc) { reg = r; break; } }
        const p = rnd();
        const statut = p < 0.60 ? 'En mission' : p < 0.915 ? 'Disponible' : p < 0.975 ? 'En maintenance' : 'Immobilisé';
        const h = between(140, 520);
        fleet.push({
          id: (tp.type === 'Tracteur' ? 'TR-' : 'MC-') + tp.code.replace('T', '').replace('MOT', '') + (tp.type === 'Tracteur' ? '-' : '') + pad(n, 4),
          modele: tp.type === 'Tracteur' ? 'ALBAYRAK ' + tp.cv + ' CV' : 'Motoculteur 12 CV', type: tp.type, code: tp.code, cv: tp.cv,
          serie: 'ALB' + between(2026100, 2026999) + pad(n, 3), region: reg.name, centre: reg.centre, statut,
          heures: h, prochaineRevision: Math.ceil(h / 250) * 250, gps: tp.type === 'Tracteur' ? (rnd() < 0.97 ? 'Actif' : 'Signal perdu') : 'Sans GPS',
          lat: (12.6 + rnd() * 3.6).toFixed(4), lng: (-16.7 + rnd() * 4.5).toFixed(4),
          conducteur: tp.type === 'Tracteur' ? pick(drivers).id : null, miseService: addDays('2027-01-04', between(0, 40)), dispo: Math.round(88 + rnd() * 11),
        });
      }
    });
    // ----- Réservations / prestations -----
    const resas = [];
    const statuses = ['Soumise', 'Confirmée', 'Planifiée', 'En cours', 'Réalisée', 'Réalisée', 'Réalisée', 'Attestée', 'Attestée', 'Annulée'];
    for (let i = 1; i <= 180; i++) {
      const f = i <= 6 ? farmers[(i - 1) % 3] : pick(farmers.slice(3));
      const op = pick(OPERATIONS); const tar = TARIFS.find((t) => t.code === op.engin); const outil = OUTILS.find((o) => o.code === op.outil);
      const ha = Math.max(1, Math.min(f.sup, between(1, Math.max(2, Math.round(f.sup / 3)))));
      const hrs = Math.max(2, Math.round(ha * op.hHa));
      const st = i <= 6 ? ['Réalisée', 'Planifiée', 'Attestée', 'Soumise', 'En cours', 'Confirmée'][i - 1] : pick(statuses);
      const date = st === 'Soumise' || st === 'Confirmée' || st === 'Planifiée' ? addDays(DEMO_DATE, between(1, 15)) : st === 'En cours' ? DEMO_DATE : addDays(DEMO_DATE, -between(1, 75));
      const eq = fleet.find((e) => e.code === op.engin && e.region === f.region) || fleet[0];
      const montant = hrs * (tar.tarif + (outil ? outil.tarif : 0));
      resas.push({
        id: 'PRS-27-' + pad(1000 + i, 5), farmerId: f.id, farmer: f.nom, region: f.region, commune: f.commune, operation: op.label, opCode: op.code,
        engin: tar.label, outil: outil ? outil.label : '—', ha, heures: hrs, heuresReelles: ['Réalisée', 'Attestée'].includes(st) ? Math.max(1, hrs + between(-1, 1)) : null,
        date, statut: st, equipement: ['Planifiée', 'En cours', 'Réalisée', 'Attestée'].includes(st) ? eq.id : null,
        conducteur: ['Planifiée', 'En cours', 'Réalisée', 'Attestée'].includes(st) ? eq.conducteur : null,
        montant, partEtat: Math.round(montant * PART_ETAT), partUsager: Math.round(montant * (1 - PART_ETAT)),
        paiement: st === 'Soumise' ? 'En attente' : st === 'Annulée' ? 'Remboursé' : (rnd() < 0.9 ? 'Payé' : 'En attente'),
        canal: pick(['Wave', 'Orange Money', 'Wave', 'Coopérative', 'Free Money']), creeLe: addDays(date, -between(2, 12)),
        note: ['Réalisée', 'Attestée'].includes(st) ? between(3, 5) : null,
      });
    }
    // ----- Maintenance -----
    const ots = [];
    const pannes = ['Révision 250 h', 'Révision 500 h', 'Fuite hydraulique', 'Remplacement embrayage', 'Courroie alternateur', 'Pneumatique arrière', 'Injecteurs', 'Boîtier GPS défaillant', 'Disques offset usés', 'Démarreur', 'Filtre à gasoil colmaté', 'Surchauffe moteur'];
    fleet.filter((e) => e.statut === 'En maintenance' || e.statut === 'Immobilisé').slice(0, 70).forEach((e, i) => {
      const p = pick(pannes);
      ots.push({ id: 'OT-27-' + pad(3000 + i, 5), equipement: e.id, modele: e.modele, region: e.region, centre: e.centre, type: p.startsWith('Révision') ? 'Préventive' : 'Corrective', objet: p,
        priorite: e.statut === 'Immobilisé' ? 'Haute' : pick(['Moyenne', 'Basse', 'Haute']), statut: e.statut === 'Immobilisé' ? pick(['Attente pièces', 'Diagnostic']) : pick(['En cours', 'Planifié', 'En cours']),
        ouvert: addDays(DEMO_DATE, -between(0, 12)), technicien: fullName(), cout: between(45, 950) * 1000 });
    });
    for (let i = 0; i < 40; i++) {
      const e = pick(fleet); ots.push({ id: 'OT-27-' + pad(3100 + i, 5), equipement: e.id, modele: e.modele, region: e.region, centre: e.centre, type: rnd() < 0.6 ? 'Préventive' : 'Corrective', objet: pick(pannes), priorite: pick(['Moyenne', 'Basse']), statut: 'Clôturé', ouvert: addDays(DEMO_DATE, -between(15, 180)), technicien: fullName(), cout: between(45, 700) * 1000 });
    }
    // ----- Attestations mensuelles de service fait & forfait -----
    const mois = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    const heuresMois = [6200, 5400, 7900, 11800, 16500, 27400, 31800, 0, 0, 0, 0, 0];
    const attestations = mois.map((m, i) => {
      const st = i < 6 ? 'Payée' : i === 6 ? 'Soumise au MASAE' : i === 7 ? 'En cours de période' : 'À venir';
      const h = heuresMois[i];
      return { id: 'ASF-2027-' + pad(i + 1, 2), mois: m + ' 2027', idx: i, heures: h, prestations: Math.round(h / 9.5), agriculteurs: Math.round(h / 14),
        dispo: i < 7 ? (91 + (i * 7) % 6) : null, forfait: 1000000000, penalite: i === 2 ? 18000000 : i === 5 ? 6500000 : 0, statut: st,
        soumis: i <= 6 ? '2027-' + pad(i + 2, 2) + '-05' : null, valide: i < 6 ? '2027-' + pad(i + 2, 2) + '-' + (12 + i) : null, paye: i < 6 ? '2027-' + pad(i + 2, 2) + '-' + (24 + (i % 4)) : null };
    });
    // ----- Réclamations -----
    const reclamations = [];
    const objets = ['Retard d’intervention', 'Tracteur tombé en panne sur parcelle', 'Écart d’heures facturées', 'Comportement du conducteur', 'Paiement mobile money non reconnu', 'Qualité du labour', 'Demande de report'];
    for (let i = 1; i <= 26; i++) {
      const r = pick(resas);
      reclamations.push({ id: 'REC-27-' + pad(200 + i, 4), resa: r.id, farmerId: r.farmerId, farmer: r.farmer, region: r.region, objet: pick(objets), date: addDays(DEMO_DATE, -between(0, 50)), statut: i < 8 ? 'Ouverte' : i < 12 ? 'En traitement' : 'Résolue', delai: between(1, 9) });
    }
    reclamations[0].farmerId = 'AGR-27-00001'; reclamations[0].farmer = 'Moussa Diop'; reclamations[0].objet = 'Retard d’intervention'; reclamations[0].statut = 'En traitement';
    // ----- Quotas par région -----
    const quotas = REGIONS.map((r) => {
      const fs = farmers.filter((f) => f.region === r.name);
      return { region: r.name, zone: r.zone, enveloppe: r.tractors * 340, attribue: fs.reduce((s, f) => s + f.quota, 0), consomme: fs.reduce((s, f) => s + f.used, 0), agriculteurs: fs.length };
    });
    const notifications = {
      ministere: [
        { t: 'Attestation de service fait – Juillet 2027 soumise par COSIAS', d: '05/08/2027' },
        { t: '9 nouvelles demandes d’agrément à instruire', d: '13/08/2027' },
        { t: 'Disponibilité flotte Kaolack sous le seuil de 90 % (SLA)', d: '12/08/2027' },
      ],
      cosias: [
        { t: 'Prestations soumises en attente de confirmation', d: '14/08/2027' },
        { t: '7 engins immobilisés – attente de pièces (SISMAR)', d: '13/08/2027' },
        { t: 'Échéance d’intérêts Türk Eximbank le 30/09/2027', d: '10/08/2027' },
      ],
      agriculteur: [
        { t: 'Votre prestation de semis est planifiée', d: '13/08/2027' },
        { t: 'Rappel : campagne d’hivernage – réservez tôt', d: '01/08/2027' },
      ],
    };
    return { farmers, demandes, fleet, drivers, resas, ots, attestations, reclamations, quotas, notifications, journal: [] };
  }

  // ---------- Indicateurs du modèle financier V4 (scénario Base) ----------
  const MODEL = {
    capex: 20490000000, dette: 16390000000, eximbank: 11200000000, pool: 5190000000, equity: 4100000000, capital: 500000000, apport: 3600000000,
    forfait: 12000000000, tauxEximbank: 0.04, tauxPool: 0.07,
    years: [2027, 2028, 2029, 2030, 2031],
    ca: [14.7, 15.6, 16.9, 16.9, 16.9], ebitda: [8.2, 8.7, 9.3, 9.35, 9.4], rn: [2.3, 2.7, 3.2, 3.4, 3.6], util: [85, 90, 98, 98, 98],
    service: [0.81, 4.91, 4.70, 4.50, 4.30], dscrMin: 2.56, dscrMoy: 5.25, llcr: 3.44, triEq: 74.2, vanEq: 4.36, triProj: 23.9, vanProj: 10.26, moic: 3.51,
    capexDetail: [
      ['Tracteurs ALBAYRAK (520) et motoculteurs (350)', 8.47], ['Équipements (offsets, remorques, semoirs, charrues)', 6.32], ['Centre principal de Thiès', 3.02],
      ['4 centres secondaires régionaux', 1.10], ['Logistique (camions, GPS, ERP)', 0.98], ['Stock initial de pièces', 0.45], ['Plateforme numérique', 0.15],
    ],
  };

  window.COSIAS_DATA = { DEMO_DATE, ACCOUNTS, REGIONS, COMMUNES, CULTURES, TARIFS, OUTILS, OPERATIONS, PART_ETAT, MODEL, build };
})();
