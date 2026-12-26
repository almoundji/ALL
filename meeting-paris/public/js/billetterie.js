import { $, ajouter, catalogue, esc, euros, message, options } from './commun.js'
const c = await catalogue().catch(e => { $('#info').textContent = e.message; $('#info').hidden = false })
if (c && c.phase !== 'ouverte') {
  $('#info').innerHTML = c.phase === 'annonce' ? 'La billetterie n’est pas encore ouverte. <a href="/#alerte">Être prévenu de l’ouverture</a>' : 'Les ventes sont terminées.'
  $('#info').hidden = false
} else if (c) {
  const f = $('#choix'), zone = f.querySelector('.message')
  const de = g => c.articles.filter(a => a.genre === g)
  const places = de('place'), produits = new Map(de('produit').map(p => [p.id, p]))
  const reste = p => p.stocks[0]?.reste ?? 0
  const etat = n => n === 0 ? '<em>Complet</em>' : n <= 20 ? `<em>Plus que ${n} places</em>` : ''
  // Un pack n'est proposé que si tous ses goodies sont encore disponibles.
  const dispo = k => k.contenu.every(x => produits.get(x.produit)?.stocks.some(s => s.reste > 0))
  const option = (nom, a, ok, note, prix) => `<label class="option"><input type="radio" name="${nom}" value="${esc(a.id)}"${ok ? '' : ' disabled'}><span><b>${esc(a.nom)}</b><small>${esc(a.texte)}</small>${note}</span><strong>${prix}</strong></label>`
  $('#places').innerHTML = places.map(p => option('place', p, reste(p) > 0, etat(reste(p)), euros(p.prix))).join('')
  $('#packs').innerHTML = de('pack').map(k => option('pack', k, dispo(k), dispo(k) ? '' : '<em>Épuisé</em>', k.prix ? `+ ${euros(k.prix)}` : 'Sans supplément')).join('')
  const cocher = (n, v) => { const i = [...f.elements[n].length ? f.elements[n] : [f.elements[n]]].filter(x => !x.disabled); (i.find(x => x.value === v) || i[0])?.click() }
  const article = n => c.articles.find(a => a.id === f.elements[n].value)
  const maj = () => {
    const p = article('place'), k = article('pack')
    if (!p || !k) return
    const avecTaille = k.contenu.map(x => produits.get(x.produit)).find(x => x?.tailles)
    $('#bloc-taille').hidden = !avecTaille
    if (avecTaille) {
      const avant = $('#taille').value
      $('#taille').innerHTML = avecTaille.stocks.map(s => `<option${s.reste ? '' : ' disabled'}${s.taille === avant ? ' selected' : ''}>${esc(s.taille)}</option>`).join('')
    }
    const max = Math.min(c.maxBillets, reste(p)), q = Math.min(Number($('#quantite').value) || 1, max)
    $('#quantite').innerHTML = options(max, q)
    $('#r-place').textContent = p.nom; $('#r-pack').textContent = k.nom
    $('#r-total').textContent = euros((p.prix + k.prix) * q)
  }
  f.addEventListener('change', maj)
  f.addEventListener('submit', e => {
    e.preventDefault()
    const p = article('place'), k = article('pack')
    if (!p || !k) return message(zone, 'Choisissez une place et un pack.', true)
    try {
      ajouter({ genre: 'place', place: p.id, pack: k.id, taille: $('#bloc-taille').hidden ? null : $('#taille').value, quantite: Number($('#quantite').value) }, c.maxBillets)
      message(zone, ''); zone.innerHTML = 'Ajouté. <a href="/panier">Voir le panier</a>'
    } catch (err) { message(zone, err.message, true) }
  })
  f.hidden = false
  cocher('place', location.hash.slice(1) || 'normal'); cocher('pack', 'pack-supporter'); maj()
}
