/**
 * Axecleft's Traps, Poisons, and Diseases — SRD prices and Craft (trapmaking) DCs for mechanical traps.
 *
 * Pure functions (no Foundry calls), so they can be tested on their own.
 *
 * SRD, Designing a Trap:
 *   - Market price: the SRD sample traps carry it ("Market Price - 2,500 gp" in the actor's notes).
 *   - Otherwise: (modified base cost × CR) + extra costs; base cost 1,000 gp, at least CR × 100 gp
 *     (Table: Cost Modifiers for Mechanical Traps). Poisons and alchemical items are extra costs, ×20 with an automatic reset.
 *   - Craft (trapmaking) DC: CR 1–3 20, CR 4–6 25, CR 7–10 30; +5 for a proximity trigger, +5 for an automatic reset.
 *     The SRD table stops at CR 10; above it the Axecleft extension adds +5 per 3 CR (CR 11–13 35, 14–16 40, 17–19 45, 20 50).
 */

/** Text in the world's language (Axecleft's Tools 8.2 language files: lang/<code>.json), else the English. {placeholders} are filled from data. */
export const t = (s, d) => globalThis.AxecleftTools?.t?.(s, d, import.meta.url) ?? (d ? String(s).replace(/\{(\w+)\}/g, (m, k) => d[k] ?? m) : String(s));
/** A name or phrase from a pattern, in the world's language (Axecleft's Tools 8.3 grammar); { lang: "en" } for the English one. */
export const N = (p, s = {}, o = {}) => globalThis.AxecleftTools?.compose?.(p, s, o) ?? String(p).replace(/\{(\w+)[^}]*\}/g, (m, k) => [s[k] ?? ""].flat().map((x) => x?.text ?? x).join(" ")).replace(/\s{2,}/g, " ").trim();
/** A number in the world's language format. */
export const fmt = (n) => { const l = globalThis.AxecleftTools?.i18n?.lang; return Number(n).toLocaleString(l && l !== "en" ? l : "en-US"); };
/** "1,500 gp" in the world's language. */
export const gp = (n) => t("{n} gp", { n: fmt(Math.round((Number(n) || 0) * 100) / 100) });

/** A compendium index with English names (Axecleft's Tools 8: Babele), display: the shown name. */
export const enIndex = async (pack, opts = {}) => (globalThis.AxecleftTools?.enIndex ? globalThis.AxecleftTools.enIndex(pack, opts) : [...await pack.getIndex(opts)]);
/** An item's or actor's English name, else its name. */
export const enName = (x, opts = {}) => globalThis.AxecleftTools?.enName?.(x, opts) ?? x?.name ?? "";
export const normName = (s) => String(s ?? "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']+/g, " ").trim();
const plain = (html) => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const num = (s) => Number(String(s).replace(/,/g, ""));

/** The SRD sample trap entry for a trap actor (by its English name: Babele keeps it as flags.babele.originalName), or null. */
export function srdTrap(actorData, data) {
  const names = [actorData?.flags?.world?.axecleftEn, actorData?.flags?.babele?.originalName, actorData?.name].filter(Boolean).map(normName);
  // Several SRD traps share a name at different CRs (Pit Trap CR 3, 4, 5…): the actor's own CR first
  const own = String(Number(actorData?.system?.details?.totalCr ?? actorData?.system?.details?.cr) || "");
  for (const cr of [own, ...Object.keys(data ?? {})].filter(Boolean)) {
    const t = (data[cr] ?? []).find((x) => x.srd && names.includes(normName(x.n)));
    if (t) return t;
  }
  return null;
}

/** The SRD stat line for a trap actor: the generator's own text, or the SRD sample trap's text by name. */
export function trapText(actorData, data, MOD = "traps-and-poisons") {
  const gen = actorData?.flags?.[MOD]?.generated?.text;
  if (gen) return String(gen);
  return srdTrap(actorData, data)?.text ?? null;
}

/** Magic device or spell trap? (The kit and crafting rules are for mechanical traps only.) */
export function isMagicTrap(actorData, text) {
  if (text) {
    const m = text.match(/;\s*(mechanical|magic device|spell)\b/i);
    if (m) return m[1].toLowerCase() !== "mechanical";
  }
  const notes = plain(actorData?.system?.details?.notes?.value);
  // English, and the usual French, Spanish and Portuguese words (notes translated with Babele)
  return /spell (effect|trigger)|\bXP\b|\bPX\b|hire NPC spellcaster|magic device|objet magique|effet de sort|déclencheur de sort|dispositivo mágico|efecto de conjuro|efeito de magia|tipo\s*:?\s*m[aá]gic|type\s*:?\s*magique/i.test(notes);
}

/** "Market Price - 2,500 gp" in the notes (SRD sample traps; also "Prix du marché : 2 500 po", "Precio de mercado", "Preço de mercado"), or null. */
export function marketPrice(actorData) {
  const t = plain(actorData?.system?.details?.notes?.value);
  // The usual words in English, French, Spanish and Portuguese, plus this world's own translation of "Market Price"
  // (the "Market Price" line of the module's language file), so a translator's word is read too.
  const own = globalThis.AxecleftTools?.t?.("Market Price", null, "traps-and-poisons");
  const ownRe = own && own !== "Market Price" ? `|${own.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}` : "";
  const i = t.search(new RegExp(`Market Price|Prix du march[ée]|Prix de vente|Precio de mercado|Precio de venta|Pre[çc]o de mercado|Pre[çc]o de venda${ownRe}`, "i"));
  if (i < 0) return null;
  const seg = t.slice(i, i + 240);
  const amount = (s) => num(String(s).trim().replace(/[\s.](?=\d{3}\b)/g, ","));
  // A translation may list one price per CR for traps sharing a name: "FP 1 : 500 po FP 5 : 18 000 po"
  const perCr = [...seg.matchAll(/\b(?:CR|FP|VD|ND)\s*(\d+)\s*[:–-]\s*(\d[\d .,]*?)\s*(?:gp|po|PO)\b/gi)];
  if (perCr.length) {
    const cr = Number(actorData?.system?.details?.totalCr ?? actorData?.system?.details?.cr) || 0;
    const hit = perCr.find((m) => Number(m[1]) === cr);
    return hit ? amount(hit[2]) : null;
  }
  const m = seg.match(/[-:–]?\s*(\d[\d .,]*?)\s*(?:gp|po|PO)\b/i);
  return m ? amount(m[1]) : null;
}

/**
 * 1.14.6.22: the price written on an item as a "Cost: 1,000 gp" line (diseases have no SRD price; the Poison & Disease
 * Creator writes one), or its own price; also "Coût : 1 000 po", "Costo: 1.000 mo", "Custo: 1.000 PO". 0 when none.
 */
export function costOf(itemData) {
  const own = Number(itemData?.system?.price) || 0;
  if (own > 0) return own;
  const m = plain(itemData?.system?.description?.value).match(/\b(?:Cost|Co[uû]t|Costo|Custo)\s*[:\-–]?\s*(\d(?:[\d.,]|\s(?=\d))*)\s*(?:gp|po|mo|PO)\b/i);
  if (!m) return 0;
  return Number(String(m[1]).replace(/\s/g, "").replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".")) || 0;
}

/** SRD Craft (trapmaking) base DC by CR (with the Axecleft extension past CR 10). */
export function baseCraftDc(cr) {
  const c = Math.max(1, Number(cr) || 1);
  if (c <= 3) return 20;
  if (c <= 6) return 25;
  if (c <= 10) return 30;
  return 30 + 5 * Math.ceil((c - 10) / 3);
}

/**
 * Everything the kit and the Craft rules need, from the actor and its stat line.
 * poisonPrices: Map(normName → gp) of the poison consumables (SRD poison prices).
 */
export function trapFacts(actorData, data, { poisonPrices = new Map(), diseasePrices = new Map(), MOD = "traps-and-poisons" } = {}) {
  const d = actorData?.system?.details ?? {};
  const cr = Math.max(0, Number(d.totalCr ?? d.cr) || 0);
  const text = trapText(actorData, data, MOD);
  const notes = plain(d.notes?.value);
  const src = `${text ?? ""} ; ${notes}`;
  const lower = src.toLowerCase();
  const out = {
    name: actorData?.name ?? "Trap", cr, text, mechanical: !isMagicTrap(actorData, text),
    search: Number(d.findDC) || null, disable: Number(d.disarmDC) || null,
    trigger: null, reset: null, bypass: null, reflex: null, attack: null, neverMiss: /never miss/i.test(src),
    poisons: [], diseases: [], assumptions: [],
  };
  if (text) {
    const m = (re) => text.match(re)?.[0] ?? null;
    out.trigger = m(/[a-z ()]*trigger[a-z ()]*/i)?.trim() ?? null;
    out.reset = m(/(no|repair|manual|automatic)[a-z ()]*reset[a-z ()]*/i)?.trim() ?? null;
    out.bypass = m(/(lock|hidden switch|hidden lock)[^;]*bypass[^;]*/i)?.trim() ?? null;
    out.search ??= Number(text.match(/Search DC (\d+)/)?.[1]) || null;
    out.disable ??= Number(text.match(/Disable Device DC (\d+)/)?.[1]) || null;
  }
  if (!out.trigger) {
    const t = notes.match(/^(\w+(?: \(\w+\))?) Trigger/i);
    if (t) out.trigger = `${t[1].toLowerCase()} trigger`;
  }
  if (!out.reset) { out.reset = "manual reset"; out.assumptions.push(t("reset not given: manual reset assumed")); }
  if (!out.trigger) { out.trigger = "location trigger"; out.assumptions.push(t("trigger not given: location trigger assumed")); }
  out.reflex = Number(src.match(/DC (\d+) Reflex/)?.[1]) || null;
  const atk = src.match(/Atk ([+-]\d+)/);
  out.attack = atk ? Number(atk[1]) : null;
  for (const p of src.matchAll(/poison(?: gas)? \(([^\[(),]+)/gi)) {
    const key = normName(p[1]).replace(/\bmonstrous /, "").replace(/\bother fumes\b/, "othur fumes").replace(/ poison$/, "");
    if (key && !out.poisons.includes(key)) out.poisons.push(key);
  }
  for (const p of src.matchAll(/disease \(([^\[(),]+)/gi)) {
    const key = normName(p[1]);
    if (key && !out.diseases.includes(key)) out.diseases.push(key);
  }
  out.proximity = /proximity/i.test(out.trigger ?? "");
  out.timed = /timed/i.test(out.trigger ?? "");
  out.autoReset = /automatic/i.test(out.reset ?? "");

  // Craft (trapmaking) DC
  out.craftDc = baseCraftDc(cr) + (out.proximity ? 5 : 0) + (out.autoReset ? 5 : 0);
  out.craftDcNote = `${t("CR {cr} {dc}", { cr, dc: baseCraftDc(cr) })}${cr > 10 ? t(" (Axecleft extension past CR 10)") : ""}${out.proximity ? t(", proximity trigger +5") : ""}${out.autoReset ? t(", automatic reset +5") : ""}`;

  // Price: the SRD market price when the trap carries one, else the cost table
  const parts = [];
  let base = 1000;
  const add = (label, cost) => { if (cost) { base += cost; parts.push([label, cost]); } }; // labels in the world's language (shown on the crafting card)
  if (out.proximity || out.timed) add(t(out.timed ? "timed trigger" : "proximity trigger"), 1000);
  if (/touch \(attached\)|attached/i.test(out.trigger ?? "")) add(t("touch trigger (attached)"), -100);
  if (/^no reset|\bno reset/i.test(out.reset ?? "")) add(t("no reset"), -500);
  else if (/repair/i.test(out.reset ?? "")) add(t("repair reset"), -200);
  else if (out.autoReset && !out.timed) add(t("automatic reset"), 500);
  if (/hidden lock/i.test(out.bypass ?? "")) add(t("hidden lock bypass"), 300);
  else if (/hidden switch/i.test(out.bypass ?? "")) add(t("hidden switch bypass"), 200);
  else if (/\block\b/i.test(out.bypass ?? "")) add(t("lock bypass"), 100);
  const dcCost = (label, dc, up = 200) => { if (!dc || dc === 20) return; add(t(label, { dc }), dc < 20 ? -100 * (20 - dc) : up * (dc - 20)); };
  dcCost(/*t*/"Search DC {dc}", out.search);
  dcCost(/*t*/"Disable Device DC {dc}", out.disable);
  dcCost(/*t*/"Reflex save DC {dc}", out.reflex, 300);
  if (out.attack !== null && out.attack !== 10) add(t("attack bonus {n}", { n: `${out.attack >= 0 ? "+" : ""}${out.attack}` }), out.attack < 10 ? -100 * (10 - out.attack) : 200 * (out.attack - 10));
  if (out.neverMiss) add(t("never miss"), 1000);
  const mech = Math.max(base * Math.max(1, cr), Math.max(1, cr) * 100);
  let extras = 0;
  const extraParts = [];
  for (const p of out.poisons) {
    const each = poisonPrices.get(p) ?? [...poisonPrices.entries()].find(([k]) => k.includes(p) || p.includes(k))?.[1] ?? null;
    if (each === null) { out.assumptions.push(t("no price found for {poison}", { poison: p })); continue; }
    const cost = each * (out.autoReset ? 20 : 1);
    extras += cost;
    extraParts.push([`${p}${out.autoReset ? t(" (×20, automatic reset)") : ""}`, cost]);
  }
  // Diseases (1.14.6.22): the SRD gives none a price; one with a Cost line (or a price) is an extra cost like a poison
  for (const p of out.diseases) {
    const each = diseasePrices.get(p) ?? [...diseasePrices.entries()].find(([k]) => k.includes(p) || p.includes(k))?.[1] ?? 0;
    if (!(each > 0)) { out.assumptions.push(t("the SRD gives no price for {disease}; add a \"Cost: 1,000 gp\" line to its description to charge one", { disease: p })); continue; }
    const cost = each * (out.autoReset ? 20 : 1);
    extras += cost;
    extraParts.push([`${p}${out.autoReset ? t(" (×20, automatic reset)") : ""}`, cost]);
  }
  out.formula = { base, parts, mechanical: mech, extras, extraParts, total: mech + extras };
  const market = marketPrice(actorData) ?? srdTrap(actorData, data)?.price ?? null; // the SRD price by English name when the notes are translated
  if (market) {
    // SRD sample traps: the market price is the price; the share for poisons and alchemical items stays an extra cost
    out.price = market;
    out.extras = Math.min(extras, market);
    out.market = true;
    out.priceSource = t("SRD market price");
  } else {
    out.price = mech + extras;
    out.extras = extras;
    out.market = false;
    out.priceSource = t("SRD cost table");
  }
  out.mechanicalPrice = Math.max(0, out.price - out.extras);
  return out;
}
