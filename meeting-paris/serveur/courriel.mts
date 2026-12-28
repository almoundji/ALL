import QRCode from 'qrcode'
import type { Base } from './db.mts'
import type { Config } from './config.mts'
import { qrBillet } from './securite.mts'

const e = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`)
const euros = (n: number) => (n / 100).toFixed(2).replace('.', ',') + ' €'

/** Envoie la confirmation avec les QR codes en pièces jointes. Renvoie false si l'envoi n'a pas eu lieu. */
export async function envoyerConfirmation(c: Config, db: Base, id: string): Promise<boolean> {
  if (!c.resendCle) return false
  try {
    const { rows: [cmd] } = await db.query('SELECT * FROM commandes WHERE id = $1', [id])
    const { rows: billets } = await db.query('SELECT id, porteur FROM billets WHERE commande = $1 AND NOT annule ORDER BY id', [id])
    const lien = `${c.urlSite}/commande#${cmd.id}.${cmd.jeton}`
    const gratuit = cmd.total === 0, objet = gratuit ? 'réservation' : 'commande'
    const html = `<div style="font-family:Manrope,Arial,sans-serif;max-width:560px;margin:auto;color:#16130F">
      <div style="background:#006725;color:#fff;padding:22px 24px;font-size:20px;font-weight:800">Tera Meeting Pastef France</div>
      <div style="padding:24px"><p>Bonjour ${e(cmd.prenom)},</p>
      <p>Votre ${objet} <b>${e(cmd.id)}</b> est confirmée.${billets.length ? ' Présentez le QR code de chaque billet à l’entrée, sur votre téléphone ou imprimé.' : ''}</p>
      <ul>${cmd.lignes.map((l: any) => `<li>${l.quantite} × ${e(l.nom)}${l.detail ? ` (${e(l.detail)})` : ''}${gratuit ? '' : ` : ${euros(l.prix * l.quantite)}`}</li>`).join('')}</ul>
      ${gratuit ? '' : `<p><b>Total payé : ${euros(cmd.total)}</b></p>`}
      <p><a href="${e(lien)}" style="background:#9F1A16;color:#fff;padding:14px 22px;text-decoration:none;font-weight:700;display:inline-block">Voir ma ${objet}</a></p>
      <p style="font-size:13px;color:#555">Ce lien est personnel : toute personne qui le possède peut utiliser vos billets.</p></div></div>`
    const attachments = await Promise.all(billets.map(async b => ({
      filename: `billet-${b.id}.png`, content: (await QRCode.toBuffer(qrBillet(c, b.id), { width: 600, margin: 3 })).toString('base64'),
    })))
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${c.resendCle}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: c.expediteur, to: [cmd.courriel], subject: `Votre ${objet} ${cmd.id} - Tera Meeting Pastef France`, html, attachments }),
    })
    if (!r.ok) throw new Error(`Resend ${r.status}`)
    await db.query('UPDATE commandes SET courriel_le = now() WHERE id = $1', [id])
    return true
  } catch (err) {
    // La commande reste valable : l'échec est visible dans /admin, d'où l'on peut renvoyer le message.
    console.error('courriel non envoyé', id, (err as Error).message)
    return false
  }
}
