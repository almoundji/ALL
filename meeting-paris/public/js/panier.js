import { $, api, captcha, catalogue, ecrirePanier, esc, euros, lirePanier, message, options } from './commun.js'
import { champTelephone } from './telephone.js'
const f = $('#commande'), zone = f.querySelector('.message'), tel = champTelephone(f.telephone)
const c = await catalogue().catch(e => { $('#vide').textContent = e.message; $('#vide').hidden = false })
if (c) {
  const art = new Map(c.articles.map(a => [a.id, a]))
  // Retire du panier ce qui n'est plus vendu depuis la dernière visite.
  let panier = lirePanier().filter(l => l.genre === 'place' ? art.has(l.place) && art.has(l.pack) : art.has(l.produit))
  const prix = l => l.genre === 'place' ? art.get(l.place).prix + art.get(l.pack).prix : art.get(l.produit).prix
  const nom = l => l.genre === 'place' ? `Billet ${art.get(l.place).nom}` : art.get(l.produit).nom
  const detail = l => [l.genre === 'place' && art.get(l.pack).nom, l.taille && `taille ${l.taille}`].filter(Boolean).join(', ')
  const billets = () => panier.filter(l => l.genre === 'place').reduce((s, l) => s + l.quantite, 0)

  function totaux() {
    const aLivrer = panier.some(l => l.genre === 'produit') && f.livraison.value === 'domicile'
    const s = panier.reduce((t, l) => t + prix(l) * l.quantite, 0)
    $('#sous-total').textContent = euros(s); $('#r-port').textContent = euros(c.fraisPort); $('#ligne-port').hidden = !aLivrer
    $('#total').textContent = euros(s + (aLivrer ? c.fraisPort : 0))
    $('#adresse').hidden = !aLivrer
    for (const n of ['rue', 'cp', 'ville']) f.elements[n].required = aLivrer
    // Un champ masqué mais invalide bloquerait l'envoi sans explication.
    for (const n of ['rue', 'complement', 'cp', 'ville']) f.elements[n].disabled = !aLivrer
  }
  function afficher() {
    ecrirePanier(panier)
    f.hidden = !panier.length; $('#vide').hidden = !!panier.length
    $('#lignes').innerHTML = panier.map((l, i) => {
      const max = l.genre === 'place' ? Math.max(l.quantite, c.maxBillets - billets() + l.quantite) : c.maxProduit
      return `<div class="ligne"><div><b>${esc(nom(l))}</b>${esc(detail(l))}</div><select data-i="${i}" aria-label="Quantité pour ${esc(nom(l))}">${options(max, l.quantite)}</select><strong>${euros(prix(l) * l.quantite)}</strong><button type="button" class="lien" data-retirer="${i}">Retirer</button></div>`
    }).join('')
    const saisis = [...document.querySelectorAll('[name=porteur]')].map(x => x.value), n = billets()
    $('#bloc-porteurs').hidden = !n
    let k = 0
    $('#porteurs').innerHTML = panier.filter(l => l.genre === 'place').flatMap(l => Array.from({ length: l.quantite }, () => `<label>Billet ${k + 1}, ${esc(art.get(l.place).nom)}<input name="porteur" maxlength="120" minlength="2" required placeholder="Prénom et nom" value="${esc(saisis[k++])}"></label>`)).join('')
    $('#bloc-livraison').hidden = !panier.some(l => l.genre === 'produit')
    totaux()
  }
  $('#port').textContent = euros(c.fraisPort)
  $('#lignes').addEventListener('change', e => { panier[e.target.dataset.i].quantite = Number(e.target.value); afficher() })
  $('#lignes').addEventListener('click', e => { const i = e.target.dataset.retirer; if (i) { panier.splice(i, 1); afficher() } })
  f.addEventListener('change', e => { if (e.target.name === 'livraison') totaux() })
  afficher()

  let robot = { jeton: () => '', refaire() {} }
  if (panier.length) captcha(f.querySelector('.captcha'), c.turnstile).then(r => robot = r, e => message(zone, e.message, true))
  const bouton = f.querySelector('.talon .bouton')
  addEventListener('pageshow', () => bouton.disabled = c.phase !== 'ouverte')
  if (c.phase !== 'ouverte') { bouton.disabled = true; message(zone, 'Les ventes ne sont pas ouvertes.', true) }
  f.addEventListener('submit', async e => {
    e.preventDefault()
    bouton.disabled = true; message(zone, '')
    const noms = [...document.querySelectorAll('[name=porteur]')].map(x => x.value), v = n => f.elements[n].value
    try {
      const { url } = await api('/commandes', 'POST', {
        lignes: panier.map(l => l.genre === 'place' ? { ...l, porteurs: noms.splice(0, l.quantite) } : l),
        contact: { prenom: v('prenom'), nom: v('nom'), courriel: v('courriel'), telephone: tel.lire() },
        livraison: v('livraison'), adresse: { rue: v('rue'), complement: v('complement'), cp: v('cp'), ville: v('ville') },
        cgv: f.cgv.checked, consentement: f.consentement.checked, captcha: robot.jeton(),
      })
      location.href = url
    } catch (err) { message(zone, err.message, true); robot.refaire(); bouton.disabled = false }
  })
}
