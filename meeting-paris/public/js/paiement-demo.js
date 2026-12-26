import { $, api, euros, message } from './commun.js'
const [id, jeton] = location.hash.slice(1).split('.'), auth = { authorization: `Bearer ${jeton}` }
const zone = document.querySelector('main .message')
try {
  const c = await api(`/commandes/${id}`, 'GET', null, auth)
  $('#ref').textContent = `Commande ${c.id}`; $('#montant').textContent = euros(c.total)
} catch (e) { message(zone, e.message, true) }
for (const b of document.querySelectorAll('[data-reussi]')) b.addEventListener('click', async () => {
  try {
    await api(`/commandes/${id}/demo`, 'POST', { reussi: !!b.dataset.reussi }, auth)
    location.replace(b.dataset.reussi ? `/commande${location.hash}` : '/panier')
  } catch (e) { message(zone, e.message, true) }
})
