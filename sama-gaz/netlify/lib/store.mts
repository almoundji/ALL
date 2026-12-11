// Stockage : Netlify Blobs en production, mémoire en local et dans les tests.
// Une commande = une clé, pour éviter que deux écritures simultanées s'écrasent.
import { randomBytes } from "node:crypto";
import { type OrderInput, type Quote, quote } from "./catalog.mts";

export interface KV {
  get(key: string): Promise<any | null>;
  set(key: string, value: unknown): Promise<void>;
  list(prefix: string): Promise<string[]>;
}

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return {
    async get(k) { const v = m.get(k); return v === undefined ? null : JSON.parse(v); },
    async set(k, v) { m.set(k, JSON.stringify(v)); },
    async list(p) { return [...m.keys()].filter((k) => k.startsWith(p)); },
  };
}

let kv: KV | null = null;
export function setKV(k: KV | null) { kv = k; }

export async function getKV(): Promise<KV> {
  if (kv) return kv;
  try {
    const { getStore } = await import("@netlify/blobs");
    const st = getStore({ name: "sama-gaz", consistency: "strong" });
    await st.get("__ping"); // lève une erreur hors de Netlify
    kv = {
      get: (k) => st.get(k, { type: "json" }),
      set: async (k, v) => { await st.setJSON(k, v); },
      list: async (p) => (await st.list({ prefix: p })).blobs.map((b) => b.key),
    };
  } catch {
    kv = memoryKV();
  }
  return kv;
}

export const STATUSES = ["nouvelle", "confirmee", "en_livraison", "livree", "annulee"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<Status, string> = {
  nouvelle: "Reçue", confirmee: "Confirmée par le dépôt", en_livraison: "En cours de livraison", livree: "Livrée", annulee: "Annulée",
};
const NEXT: Record<Status, Status[]> = {
  nouvelle: ["confirmee", "en_livraison", "annulee"],
  confirmee: ["en_livraison", "annulee"],
  en_livraison: ["livree", "annulee"],
  livree: [],
  annulee: [],
};

export interface Order extends OrderInput, Quote {
  code: string; status: Status; channel: "web" | "whatsapp" | "assistant";
  created_at: string; updated_at: string;
  depot?: string; driver?: string; driver_phone?: string; paid?: boolean;
  history: { at: string; status: Status; by: string }[];
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O ni 1/I
export function newCode(): string {
  const b = randomBytes(5);
  return "SG-" + [...b].map((x) => ALPHABET[x % ALPHABET.length]).join("");
}

export async function createOrder(input: OrderInput, channel: Order["channel"]): Promise<Order> {
  const store = await getKV();
  const now = new Date().toISOString();
  let code = newCode();
  while (await store.get(`orders/${code}`)) code = newCode();
  const order: Order = { ...input, ...quote(input.bottle_size, input.quantity, input.quartier), code, status: "nouvelle", channel, created_at: now, updated_at: now, history: [{ at: now, status: "nouvelle", by: channel }] };
  await store.set(`orders/${code}`, order);
  return order;
}

export async function getOrder(code: string): Promise<Order | null> {
  if (!/^SG-[A-Z2-9]{5}$/.test(code)) return null;
  return (await getKV()).get(`orders/${code}`);
}

export async function listOrders(): Promise<Order[]> {
  const store = await getKV();
  const keys = await store.list("orders/");
  const all = await Promise.all(keys.map((k) => store.get(k)));
  return (all.filter(Boolean) as Order[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type UpdateResult = { ok: true; order: Order } | { ok: false; error: string };

export async function updateOrder(code: string, patch: { status?: Status; depot?: string; driver?: string; driver_phone?: string; paid?: boolean }, by: string): Promise<UpdateResult> {
  const store = await getKV();
  const order = await getOrder(code);
  if (!order) return { ok: false, error: "commande introuvable" };
  const now = new Date().toISOString();
  if (patch.status && patch.status !== order.status) {
    if (!NEXT[order.status].includes(patch.status)) return { ok: false, error: `passage de « ${STATUS_LABELS[order.status]} » à « ${STATUS_LABELS[patch.status]} » impossible` };
    order.status = patch.status;
    order.history.push({ at: now, status: patch.status, by });
  }
  for (const k of ["depot", "driver", "driver_phone"] as const) if (typeof patch[k] === "string") order[k] = patch[k]!.trim().slice(0, 80);
  if (typeof patch.paid === "boolean") order.paid = patch.paid;
  order.updated_at = now;
  await store.set(`orders/${code}`, order);
  return { ok: true, order };
}

/** Vue publique d'une commande (suivi client) : pas d'adresse ni de téléphone. */
export const publicView = (o: Order) => ({
  code: o.code, status: o.status, status_label: STATUS_LABELS[o.status], bottle_size: o.bottle_size, quantity: o.quantity,
  quartier: o.quartier, total: o.total, created_at: o.created_at, driver: o.status === "en_livraison" ? o.driver ?? null : null,
});

export interface Stats { orders: number; delivered: number; cancelled: number; open: number; gas_sales: number; delivery_fees: number; commissions: number; platform_revenue: number; bottles: number }

export function stats(orders: Order[], since?: string): Stats {
  const s: Stats = { orders: 0, delivered: 0, cancelled: 0, open: 0, gas_sales: 0, delivery_fees: 0, commissions: 0, platform_revenue: 0, bottles: 0 };
  for (const o of orders) {
    if (since && o.created_at < since) continue;
    s.orders++;
    if (o.status === "annulee") { s.cancelled++; continue; }
    if (o.status !== "livree") { s.open++; continue; }
    s.delivered++; s.bottles += o.quantity; s.gas_sales += o.gas_total; s.delivery_fees += o.delivery_fee; s.commissions += o.commission; s.platform_revenue += o.platform_revenue;
  }
  return s;
}

/** Compteur journalier simple (plafond de dépenses IA). Approximatif en cas d'accès simultanés. */
export async function bumpDailyCounter(name: string): Promise<number> {
  const store = await getKV();
  const key = `counters/${name}/${new Date().toISOString().slice(0, 10)}`;
  const n = ((await store.get(key)) ?? 0) + 1;
  await store.set(key, n);
  return n;
}
