// Catalogue, zones de livraison et calcul des prix. Tout ce qui touche à l'argent est calculé ici,
// jamais par l'IA : le modèle ne fait que comprendre la demande du client.

export const env = (k: string, d = ""): string => (globalThis as any).Netlify?.env.get(k) ?? process.env[k] ?? d;
const envInt = (k: string, d: number) => {
  const n = Number.parseInt(env(k), 10);
  return Number.isFinite(n) && n >= 0 ? n : d;
};

// Prix plafonds officiels du butane à Dakar, recharge contre bouteille vide
// (arrêté conjoint n° 05 DEC. 2025-043570, en vigueur depuis le 6 décembre 2025).
// À mettre à jour à chaque nouvel arrêté, ou via la variable PRIX_GAZ (JSON {"6":2885,...}).
const PRIX_OFFICIELS: Record<string, number> = { "2.7": 1305, "6": 2885, "9": 4285, "12.5": 6250, "38": 19000 };

export const BOTTLE_SIZES = ["2.7", "6", "9", "12.5", "38"] as const;
export type BottleSize = (typeof BOTTLE_SIZES)[number];

export function gasPrices(): Record<BottleSize, number> {
  let override: Record<string, number> = {};
  try { override = JSON.parse(env("PRIX_GAZ", "{}")); } catch { /* valeur ignorée si invalide */ }
  const out = { ...PRIX_OFFICIELS };
  for (const [k, v] of Object.entries(override)) if (k in out && Number.isFinite(v) && v > 0) out[k] = Math.round(v);
  return out as Record<BottleSize, number>;
}

// Zones de livraison. Zone 1 : Dakar ville. Zone 2 : banlieue.
export const ZONES: Record<string, { zone: 1 | 2; quartiers: string[] }> = {
  "Dakar Plateau et Centre": { zone: 1, quartiers: ["Plateau", "Médina", "Gueule Tapée", "Fass", "Colobane", "Fann", "Point E", "Amitié"] },
  "Dakar Ouest": { zone: 1, quartiers: ["Mermoz", "Sacré-Cœur", "Ouakam", "Ngor", "Almadies", "Yoff", "Virage", "Mamelles"] },
  "Dakar Centre-Nord": { zone: 1, quartiers: ["Liberté", "HLM", "Grand Dakar", "Sicap", "Dieuppeul", "Castors", "Derklé", "Grand Yoff", "Patte d'Oie", "Parcelles Assainies", "Cambérène", "Hann", "Hann Maristes"] },
  "Banlieue": { zone: 2, quartiers: ["Pikine", "Guédiawaye", "Thiaroye", "Yeumbeul", "Keur Massar", "Malika", "Mbao", "Rufisque", "Diamniadio"] },
};

export const ALL_QUARTIERS = Object.values(ZONES).flatMap((z) => z.quartiers);

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Retrouve le quartier officiel à partir d'une saisie libre ("parcelles", "sacre coeur"...). */
export function matchQuartier(input: string | null | undefined): string | null {
  if (!input) return null;
  const n = norm(input);
  if (!n) return null;
  const exact = ALL_QUARTIERS.find((q) => norm(q) === n);
  if (exact) return exact;
  const partial = ALL_QUARTIERS.filter((q) => norm(q).startsWith(n) || n.startsWith(norm(q)));
  return partial.length === 1 ? partial[0] : null;
}

export function zoneOf(quartier: string): 1 | 2 | null {
  for (const z of Object.values(ZONES)) if (z.quartiers.includes(quartier)) return z.zone;
  return null;
}

export const deliveryFee = (zone: 1 | 2) => (zone === 1 ? envInt("FRAIS_ZONE_1", 500) : envInt("FRAIS_ZONE_2", 1000));
export const commissionPerBottle = () => envInt("COMMISSION_PAR_BOUTEILLE", 150);
export const MAX_QTY = 10;

export const PAYMENT_METHODS = ["wave", "orange_money", "especes"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_LABELS: Record<PaymentMethod, string> = { wave: "Wave", orange_money: "Orange Money", especes: "Espèces à la livraison" };

/** Numéro sénégalais au format +221XXXXXXXXX, ou null s'il est invalide. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/[^\d]/g, "");
  if (d.startsWith("00221")) d = d.slice(5);
  else if (d.startsWith("221") && d.length === 12) d = d.slice(3);
  if (!/^(7[05678]\d{7}|3[03]\d{7})$/.test(d)) return null;
  return `+221${d}`;
}

export interface OrderInput {
  name: string; phone: string; quartier: string; address: string;
  bottle_size: BottleSize; quantity: number; payment: PaymentMethod; notes?: string;
}

export interface Quote { unit_price: number; gas_total: number; delivery_fee: number; total: number; commission: number; platform_revenue: number; zone: 1 | 2 }

export function quote(size: BottleSize, quantity: number, quartier: string): Quote {
  const zone = zoneOf(quartier);
  if (!zone) throw new Error("quartier non desservi");
  const unit = gasPrices()[size];
  const gas = unit * quantity, fee = deliveryFee(zone), commission = commissionPerBottle() * quantity;
  return { unit_price: unit, gas_total: gas, delivery_fee: fee, total: gas + fee, commission, platform_revenue: fee + commission, zone };
}

/** Valide une commande. Renvoie la liste des problèmes en français (vide si tout est bon). */
export function validateOrder(o: Partial<Record<keyof OrderInput, unknown>>): { ok: true; order: OrderInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const name = typeof o.name === "string" ? o.name.trim().slice(0, 80) : "";
  if (name.length < 2) errors.push("le nom");
  const phone = normalizePhone(typeof o.phone === "string" ? o.phone : null);
  if (!phone) errors.push("un numéro de téléphone sénégalais valide");
  const quartier = matchQuartier(typeof o.quartier === "string" ? o.quartier : null);
  if (!quartier) errors.push("un quartier desservi");
  const address = typeof o.address === "string" ? o.address.trim().slice(0, 200) : "";
  if (address.length < 3) errors.push("l'adresse ou un point de repère");
  const size = String(o.bottle_size ?? "").replace(",", ".").replace(/\s*kg$/i, "") as BottleSize;
  if (!BOTTLE_SIZES.includes(size)) errors.push("la taille de bouteille");
  const quantity = Number(o.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) errors.push(`une quantité entre 1 et ${MAX_QTY}`);
  const payment = o.payment as PaymentMethod;
  if (!PAYMENT_METHODS.includes(payment)) errors.push("le mode de paiement");
  if (errors.length) return { ok: false, errors };
  const notes = typeof o.notes === "string" ? o.notes.trim().slice(0, 300) : "";
  return { ok: true, order: { name, phone: phone!, quartier: quartier!, address, bottle_size: size, quantity, payment, ...(notes ? { notes } : {}) } };
}

export const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;

/** Texte du catalogue injecté dans le prompt de l'assistant. */
export function catalogText(): string {
  const p = gasPrices();
  const sizes = BOTTLE_SIZES.map((s) => `- ${s.replace(".", ",")} kg : ${fcfa(p[s])}`).join("\n");
  const zones = Object.entries(ZONES).map(([n, z]) => `- ${n} (frais ${fcfa(deliveryFee(z.zone))}) : ${z.quartiers.join(", ")}`).join("\n");
  return `Prix de la recharge (le client donne sa bouteille vide au livreur) :\n${sizes}\n\nQuartiers desservis et frais de livraison :\n${zones}\n\nPaiement : Wave, Orange Money ou espèces à la livraison. Maximum ${MAX_QTY} bouteilles par commande.`;
}
