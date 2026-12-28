import { instantParis } from './commun.js'
/** Compte à rebours jusqu'au début du meeting ; masqué sans heure fixée et une fois l'heure passée. */
export function rebours(zone, date) {
  if (!date?.includes('T')) return
  const debut = instantParis(date), cases = [...zone.querySelectorAll('b')]
  const tic = () => {
    const reste = Math.ceil((debut - Date.now()) / 1000)
    zone.hidden = !(reste > 0)
    if (zone.hidden) return
    const v = [Math.floor(reste / 86400), Math.floor(reste / 3600) % 24, Math.floor(reste / 60) % 60, reste % 60]
    cases.forEach((b, i) => {
      b.textContent = i ? String(v[i]).padStart(2, '0') : v[i]
      b.nextElementSibling.textContent = ['jour', 'heure', 'minute', 'seconde'][i] + (v[i] > 1 ? 's' : '')
    })
    setTimeout(tic, 1000 - Date.now() % 1000)
  }
  tic()
}
