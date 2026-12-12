/**
 * Axecleft's Traps, Poisons, and Diseases — holding breath and drowning (SRD "Drowning" / "Suffocation").
 *
 * One buff does it all: "Holding Breath" (common-trap-buffs) with the flag traps-and-poisons.holdingBreath.
 * While it is active on a creature in combat, at the start of each new round this script (run by one GM):
 *   - counts the rounds the creature has held its breath (2 × its Constitution score);
 *   - after that, rolls its Constitution check, DC 10 + 1 for each earlier success, and posts it to chat;
 *   - when a check fails, the creature suffocates: unconscious at 0 hp, the next round -1 hp and dying,
 *     the round after that dead.
 * Turn the buff off (or delete it) when the creature can breathe again. Traps (actor type "trap") and
 * creatures with no Constitution score (constructs, undead) are left alone.
 * It replaces the old chain of "Last Breath 10…30" consumables and the "Holding Breath: Con Checks" buff,
 * which made several compendium look-ups and item swaps per creature per round.
 */

const MODULE_ID = "traps-and-poisons";
const FLAG = "holdingBreath";
const STATE = "breath";
const t = (s, d) => globalThis.AxecleftTools?.t?.(s, d, import.meta.url) ?? (d ? String(s).replace(/\{(\w+)\}/g, (m, k) => d[k] ?? m) : String(s));

/** The one GM that runs the automation (the first active GM). */
const isRunner = () => {
  if (!game.user?.isGM) return false;
  const gm = game.users?.activeGM ?? game.users?.find((u) => u.isGM && u.active);
  return !gm || gm.id === game.user.id;
};

/** A "Holding Breath" buff of this module (the flag): older copies in a world keep their old actions and are left alone. */
const isBreathBuff = (item) => item?.type === "buff" && item.getFlag?.(MODULE_ID, FLAG) === true;

/** Traps and creatures with no Constitution score don't breathe. */
const breathes = (actor) => !!actor && actor.type !== "trap" && Number(actor.system?.abilities?.con?.total ?? actor.system?.abilities?.con?.value) > 0;

/** The creature's active holding-breath buff, if any. */
const breathBuff = (actor) => actor?.items?.find((i) => isBreathBuff(i) && i.system?.active);

/** Roll a Constitution check the way D35E does (Con mod + check bonuses − energy drain). */
async function rollCon(actor, dc) {
  const abl = actor.system?.abilities?.con ?? {};
  const roll = new Roll("1d20 + @mod + @checkMod - @drain", {
    mod: Number(abl.mod) || 0,
    checkMod: Number(abl.checkMod) || 0,
    drain: Number(foundry.utils.getProperty(actor.system, "attributes.energyDrain")) || 0,
  });
  const gen = Number(game.release?.generation ?? String(game.version).split(".")[0]) || 13;
  await (gen < 12 ? roll.evaluate({ async: true }) : roll.evaluate());
  const ok = roll.total >= dc;
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<strong>${t("Holding Breath")}</strong>: ${t("Constitution check, DC {dc}", { dc })} — ${ok ? t("still holding on") : t("fails, and starts to suffocate")}`,
  });
  return ok;
}

/** Post a short chat note about this creature. */
const note = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${t("Holding Breath")}</strong>: ${text}</p>` });

/** One creature, one new round. */
async function breathRound(actor, round) {
  const buff = breathBuff(actor);
  if (!buff) return;
  if (!breathes(actor)) return;
  const con = Number(actor.system?.abilities?.con?.total ?? actor.system?.abilities?.con?.value);
  const st = foundry.utils.duplicate(buff.getFlag(MODULE_ID, STATE) ?? {});
  if (st.done || st.last >= round) return; // finished, or this round already done (the GM stepped back)
  if (st.start == null) { // first round we see it: it started last round
    st.start = round - 1; st.hold = con * 2; st.succ = 0;
    await note(actor, t("holds their breath for {n} rounds (until round {r}).", { n: st.hold, r: st.start + st.hold }));
  }
  st.last = round;
  const held = round - st.start;
  if (st.fail == null && held > st.hold) {
    const dc = 10 + (st.succ ?? 0);
    if (await rollCon(actor, dc)) st.succ = (st.succ ?? 0) + 1;
    else st.fail = round;
  }
  if (st.fail != null) {
    const step = round - st.fail; // 0: unconscious at 0 hp, 1: -1 hp and dying, 2: dead
    const upd = {};
    if (step === 0) {
      upd["system.attributes.hp.value"] = 0;
      upd["system.attributes.conditions.unconscious"] = true;
      await note(actor, t("falls unconscious (0 hit points)."));
    } else if (step === 1) {
      upd["system.attributes.hp.value"] = -1;
      upd["system.attributes.conditions.unconscious"] = true;
      upd["system.attributes.conditions.dying"] = true;
      await note(actor, t("drops to -1 hit points and is dying."));
    } else {
      upd["system.attributes.conditions.dying"] = false;
      upd["system.attributes.conditions.dead"] = true;
      st.done = true;
      await note(actor, t("suffocates."));
    }
    await actor.update(upd);
  }
  await buff.setFlag(MODULE_ID, STATE, st);
}

Hooks.on("updateCombat", async (combat, changed) => {
  if (!("round" in changed) || !isRunner() || !combat?.started) return;
  const round = Number(combat.round) || 0;
  const seen = new Set();
  for (const c of combat.combatants ?? []) {
    const actor = c.actor;
    if (!actor || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    try { await breathRound(actor, round); }
    catch (err) { console.warn(`${MODULE_ID} | holding breath`, actor.name, err); }
  }
});

/** A buff turned on starts a fresh count; turned off (the creature can breathe) forgets it. */
Hooks.on("updateItem", (item, changed) => {
  if (!isRunner() || !isBreathBuff(item)) return;
  const active = foundry.utils.getProperty(changed, "system.active");
  if (active === undefined) return;
  const st = active && game.combat?.started ? { start: Number(game.combat.round) || 0, hold: null } : null;
  if (st) {
    if (!breathes(item.parent)) return;
    const con = Number(item.parent.system?.abilities?.con?.total ?? item.parent.system?.abilities?.con?.value);
    st.hold = con * 2; st.succ = 0; st.last = st.start;
    note(item.parent, t("holds their breath for {n} rounds (until round {r}).", { n: st.hold, r: st.start + st.hold }));
    item.setFlag(MODULE_ID, STATE, st);
  } else item.unsetFlag(MODULE_ID, STATE);
});
