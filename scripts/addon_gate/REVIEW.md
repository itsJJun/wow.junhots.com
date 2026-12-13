# Reviewer pass (every addon release)

Run after `gate.py` passes. The reviewer is a fresh agent that did not write the change, so it reads with no
attachment to it. It gets the diff, the gate report, and this file. It answers each question with "fine" or a
concrete problem (file:line, what Jun would see in game). Any problem blocks the release until fixed or explained.

## Prompt for the reviewer subagent

> You review a World of Warcraft (WoW Forever, Classic-era game on a newer "Midnight" client) addon update before it
> is installed for a player. Read the diff (`git diff <last release>..HEAD` of the addon folder) and the gate report
> below. Answer every question in scripts/addon_gate/REVIEW.md with "fine" or a concrete problem: file:line and what
> the player would see. Do not restyle or suggest features. Problems only.

## Questions

1. **Login cost.** What new work runs at `ADDON_LOADED`, `PLAYER_LOGIN`, `PLAYER_ENTERING_WORLD` or the first
   seconds? Loops over every quest, item, step or map node at login must be spread over frames (`C_Timer.After`,
   a coroutine) or done lazily. The game stops a script that runs too long and then stops *every* addon (5 Dec:
   NPC turn-ins did nothing).
2. **Each gate overlap.** For every "Overlaps" line: do both addons act on the same screen at the same moment?
   - Quest window (`QUEST_DETAIL`, `QUEST_COMPLETE`, `GOSSIP_SHOW`): DialogueUI replaces the quest and gossip frames
     (`DUIQuestFrame`), may auto-pick gossip and can hide the whole UI (`HideUI`). Ours must never accept, complete or
     choose for the player, must work with DialogueUI's frame and the Blizzard one, and must not show a second,
     different "upgrade" verdict next to DialogueUI's arrow and ForeverLevelingBiS's.
   - World map (`WorldMapFrame` hooks, data providers, canvas click handlers, `SetUserWaypoint`): OpenMap and
     ForeverDungeonJournal also draw there. Does ours steal clicks (handler priority), clear someone else's
     waypoint, or resize/move the map?
   - Tooltips (`TooltipDataProcessor` item post-calls): ForeverLevelingBiS, Disenchantry and our Gear, Market, Pets
     all add lines. Is the new line short, and does it avoid repeating what another addon already says?
   - Merchant / auction / trainer windows: does ours hide, move, re-alpha or re-anchor a Blizzard frame that
     another addon also changes?
   - Each `gate-allow-cover:` line: is covering that game button really the point (our page replaces it), and
     does every game tab or button the player may still want stay reachable (our page steps aside on a click)?
3. **Taint.** Anything that runs in combat and touches a Blizzard frame, action bars, bindings, the game menu or
   `UIParent`? Anything calling a protected function outside a secure button?
4. **Old APIs.** Every warning about an old global: is it guarded, and does the C_ version get used first?
5. **Saved data.** Does a missing or older saved table break the addon (first install, after a version bump)?
   Do saved tables grow without a cap?
6. **Every related situation.** If this release fixes a bug: was the same pattern searched in *all* our addons
   (Guide, Travel, Market, Gear, Pets, Gear Snapshot, Auction Log, JunhotsKit), and is there a new case in
   `tests/test_gate.py` or the addon's own tests?

## Known shared spots (5 Dec 2026)

- Quest reward pick: DialogueUI's arrow (ForeverLevelingBiS evaluator), Junhots Guide's tag, Junhots Gear's chat line.
- Merchant window: Junhots Market and Junhots Pets both hook `MerchantFrame_Update` and change `MerchantFrame` alpha.
- Map: Junhots Travel and OpenMap both add canvas click handlers and user waypoints; OpenMapAPI v6 is read-only for us.
- Flight map: Guide, Travel, Gear Snapshot and OpenMap all handle `TAXIMAP_OPENED`; Travel and OpenMap hook `TakeTaxiNode`.
