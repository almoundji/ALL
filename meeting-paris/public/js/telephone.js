/** Champ téléphone avec choix de l'indicatif : +33 par défaut, pays les plus fréquents en tête de liste. */
const FREQUENTS = 'FR SN IT ES BE DE CH GB US CA PT NL LU MA MR ML GM GN CI GA'.split(' ')
const INDICATIFS = Object.fromEntries(('FR33 SN221 IT39 ES34 BE32 DE49 CH41 GB44 US1 CA1 PT351 NL31 LU352 MA212 MR222 ML223 GM220 GN224 CI225 GA241 '
  + 'AF93 AL355 DZ213 AD376 AO244 SA966 AR54 AM374 AU61 AT43 AZ994 BH973 BD880 BJ229 BY375 BO591 BA387 BW267 BR55 BG359 BF226 BI257 KH855 CM237 CV238 CF236 CL56 CN86 CY357 CO57 KM269 CG242 CD243 KR82 CR506 HR385 CU53 DK45 DJ253 EG20 AE971 EC593 ER291 EE372 SZ268 ET251 FI358 GE995 GH233 GR30 GP590 GT502 GY592 GF594 GQ240 GW245 HT509 HN504 HK852 HU36 IN91 ID62 IR98 IQ964 IE353 IS354 IL972 JP81 JO962 KZ7 KE254 KW965 LS266 LV371 LB961 LR231 LY218 LT370 MO853 MK389 MG261 MY60 MW265 MT356 MQ596 MU230 YT262 MX52 MD373 MC377 MN976 ME382 MZ258 MM95 NA264 NP977 NI505 NE227 NG234 NO47 NC687 NZ64 OM968 UG256 UZ998 PK92 PA507 PY595 PE51 PH63 PL48 PF689 QA974 RE262 RO40 RU7 RW250 ST239 SC248 SL232 SG65 SK421 SI386 SO252 SD249 SS211 LK94 SE46 SR597 SY963 TJ992 TW886 TZ255 TD235 CZ420 TH66 TL670 TG228 TN216 TM993 TR90 UA380 UY598 VE58 VN84 YE967 ZA27 ZM260 ZW263 XK383 PS970')
  .split(' ').map(x => [x.slice(0, 2), x.slice(2)]))
const noms = new Intl.DisplayNames('fr', { type: 'region' })
const liste = codes => codes.map(c => `<option value="${c}">${noms.of(c)} (+${INDICATIFS[c]})</option>`).join('')
const AUTRES = Object.keys(INDICATIFS).filter(c => !FREQUENTS.includes(c)).sort((a, b) => noms.of(a).localeCompare(noms.of(b), 'fr'))
const simple = s => s.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()
const SURNOMS = { usa: 'US', angleterre: 'GB', grandebretagne: 'GB', hollande: 'NL', rdc: 'CD', congo: 'CG', congobrazzaville: 'CG', congokinshasa: 'CD', guineeconakry: 'GN', emirats: 'AE', dubai: 'AE' }
/** Ces pays gardent le premier zéro après l'indicatif. */
const ZERO_GARDE = ['39', '225', '229', '242']

/** Sépare « +221 77… » ou « 00221 77… » en pays et numéro ; null sans indicatif reconnu. */
function separer(v) {
  const n = v.replace(/[^\d+]/g, '').replace(/^00/, '+')
  if (n[0] !== '+') return null
  const pays = Object.keys(INDICATIFS).filter(c => n.startsWith('+' + INDICATIFS[c])).sort((a, b) => INDICATIFS[b].length - INDICATIFS[a].length)[0]
  return pays ? { pays, numero: n.slice(1 + INDICATIFS[pays].length) } : null
}

/** Nom du pays d'un numéro, ou des pays qui partagent son indicatif ; null si le numéro n'en a pas. */
export function paysDe(numero) {
  const s = separer(numero)
  return s && Object.keys(INDICATIFS).filter(c => INDICATIFS[c] === INDICATIFS[s.pays]).map(c => noms.of(c)).join(' ou ')
}

let rang = 0
export function champTelephone(champ) {
  const label = champ.closest('label'), bloc = document.createElement('div'), ligne = document.createElement('div'), code = document.createElement('span')
  bloc.className = 'telephone'; ligne.className = 'rang-tel'; code.className = 'indicatif'
  code.innerHTML = `<b aria-hidden="true"></b><select aria-label="Indicatif du pays"><optgroup label="Les plus fréquents">${liste(FREQUENTS)}</optgroup><optgroup label="Tous les autres">${liste(AUTRES)}</optgroup></select>`
  const choix = code.querySelector('select')
  // Hors du <label> : sinon il désignerait la liste des indicatifs au lieu du numéro.
  champ.id ||= `tel-${++rang}`; label.htmlFor = champ.id
  label.replaceWith(bloc); ligne.append(code, champ); bloc.append(label, ligne)
  const afficher = () => { code.firstElementChild.textContent = '+' + INDICATIFS[choix.value] }
  const choisir = pays => { choix.value = pays; afficher() }
  const ranger = () => { const s = separer(champ.value); if (s) { choisir(s.pays); champ.value = s.numero } }
  const verifier = () => {
    const n = lire()
    champ.setCustomValidity(!champ.value.trim() || (choix.value === 'FR' ? /^\+33[1-9]\d{8}$/ : /^\+\d{8,15}$/).test(n) ? '' : `Numéro incomplet ou incorrect pour l’indicatif +${INDICATIFS[choix.value]}.`)
  }
  function lire() {
    const s = separer(champ.value), pays = s?.pays ?? choix.value, d = INDICATIFS[pays]
    const n = (s?.numero ?? champ.value).replace(/\D/g, '')
    return n ? `+${d}${ZERO_GARDE.includes(d) ? n : n.replace(/^0/, '')}` : ''
  }
  choix.addEventListener('change', () => { afficher(); verifier() })
  champ.addEventListener('input', verifier)
  champ.addEventListener('change', () => { ranger(); verifier() })
  choisir('FR'); ranger(); verifier()
  return {
    lire,
    /** Propose l'indicatif du pays indiqué, tant qu'aucun numéro n'est saisi. */
    proposer(nom) {
      const s = simple(nom), c = SURNOMS[s] || Object.keys(INDICATIFS).find(x => simple(noms.of(x)) === s)
      if (c && !champ.value.trim()) choisir(c)
    },
  }
}
