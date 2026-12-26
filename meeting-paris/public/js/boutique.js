import { $, ajouter, catalogue, esc, euros, options } from './commun.js'
import { dessin } from './dessins.js'
const c = await catalogue().catch(e => { $('#articles').textContent = e.message })
if (c) {
  const produits = c.articles.filter(a => a.genre === 'produit'), ouvert = c.phase === 'ouverte'
  const familles = ['Tout', ...new Set(produits.map(p => p.famille))]
  $('#filtres').innerHTML = familles.map((f, i) => `<button type="button" aria-pressed="${!i}">${esc(f)}</button>`).join('')
  $('#articles').innerHTML = produits.map(p => {
    const reste = p.stocks.reduce((s, x) => s + x.reste, 0)
    return `<article class="article" data-famille="${esc(p.famille)}">${dessin(p.dessin, esc(p.nom))}<form data-id="${esc(p.id)}">
      <div><h3>${esc(p.nom)}</h3><p>${esc(p.texte)}</p></div><span class="prix">${euros(p.prix)}</span>
      ${ouvert && reste ? `<div class="rang">${p.tailles ? `<label>Taille<select name="taille">${p.stocks.map(s => `<option${s.reste ? '' : ' disabled'}>${esc(s.taille)}</option>`).join('')}</select></label>` : ''}
      <label>Quantité<select name="quantite">${options(Math.min(c.maxProduit, reste))}</select></label></div>` : ''}
      <button class="bouton vert"${ouvert && reste ? '' : ' disabled'}>${!ouvert ? 'Bientôt en vente' : reste ? 'Ajouter' : 'Épuisé'}</button></form></article>`
  }).join('')
  $('#filtres').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return
    for (const x of $('#filtres').children) x.setAttribute('aria-pressed', x === b)
    for (const a of $('#articles').children) a.hidden = b.textContent !== 'Tout' && a.dataset.famille !== b.textContent
  })
  let minuterie
  $('#articles').addEventListener('submit', e => {
    e.preventDefault()
    const f = e.target, p = produits.find(x => x.id === f.dataset.id), z = $('#annonce')
    try {
      ajouter({ genre: 'produit', produit: p.id, taille: f.taille?.value ?? null, quantite: Number(f.quantite.value) }, c.maxProduit)
      z.innerHTML = `${esc(p.nom)} ajouté. <a href="/panier">Voir le panier</a>`
    } catch (err) { z.textContent = err.message }
    clearTimeout(minuterie); minuterie = setTimeout(() => z.textContent = '', 5000)
  })
}
