"""Class macros (5 Dec, wowf.io idea #12): a few ready-to-paste macros per class, shown on Class spells (?v=macros).

Every spell a macro casts is checked against WoW Forever's own spell names: the trainer spells in
public/class-spells/data/<class>.json, the talents in the Talent planner data and the demon spells in the
grimoire data. A name that is not there stops the build. The level a macro shows is the level its last spell
comes at (trainer level, talent tier, or grimoire), so the page can grey out the ones you can't use yet.

Run: python3 scripts/class_macros.py  (writes public/class-spells/data/macros.json)
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OUT = os.path.join(ROOT, 'public/class-spells/data/macros.json')

# what every character of the class has from level 1 (not sold by a trainer, so not in the trainer data)
BASE = {'*': {'Attack': 'ability_meleedamage'}, 'WARRIOR': {'Battle Stance': 'ability_warrior_offensivestance'}, 'HUNTER': {'Auto Shot': 'ability_whirlwind'}}
ITEMS = {'Hearthstone': 'inv_misc_rune_01'}
PET_IC = {'Seduction': 'spell_shadow_mindsteal', 'Spell Lock': 'spell_shadow_mindrot', 'Sacrifice': 'spell_shadow_sacrificialshield',
          'Fire Shield': 'spell_fire_firearmor', 'Devour Magic': 'spell_nature_purge', 'Torment': 'spell_shadow_gathershadows'}

PET_ONLY = {'HUNTER': 'ability_hunter_beastcall', 'WARLOCK': 'spell_shadow_summonimp'}   # icon of a pet-command macro (no spell in it)
MO_HELP = '[@mouseover,help,nodead][]'
MO_HARM = '[@mouseover,harm,nodead][]'
# [title, macro, what it does ({Spell} = shown with its icon), spells it also needs (a demon)]
M = {
 'WARRIOR': [
  ['Charge or Intercept', '#showtooltip\n/cast [stance:1] Charge; [stance:3] Intercept; Battle Stance', 'In Battle Stance it {Charge}s, in Berserker Stance it {Intercept}s. In Defensive Stance the first press goes to {Battle Stance}.'],
  ['Overpower from any stance', '#showtooltip Overpower\n/cast [nostance:1] Battle Stance; Overpower', 'Goes to {Battle Stance} if you are not in it, then {Overpower}. Press twice from another stance.'],
  ['Taunt from any stance', '#showtooltip Taunt\n/cast [nostance:2] Defensive Stance; Taunt', 'Goes to {Defensive Stance} if needed, then {Taunt}.'],
  ['One interrupt', '#showtooltip\n/cast [stance:3] Pummel; Shield Bash', '{Pummel} in Berserker Stance, {Shield Bash} in the others (it needs a shield).'],
  ['Hamstring from any stance', '#showtooltip Hamstring\n/cast [stance:2] Battle Stance; Hamstring', 'Leaves Defensive Stance for {Battle Stance}, then {Hamstring}.'],
  ['Heroic Strike, Shift for Cleave', '#showtooltip\n/startattack\n/cast [mod:shift] Cleave; Heroic Strike', 'Starts your attack and queues {Heroic Strike}, or {Cleave} with Shift held.'],
  ['Sunder and keep swinging', '#showtooltip\n/startattack\n/cast Sunder Armor', '{Sunder Armor} that also turns your auto attack on, so you never stand still.'],
  ['Last-resort button', '#showtooltip\n/cast [stance:1] Retaliation; [stance:2] Shield Wall; [stance:3] Recklessness', 'The big cooldown of the stance you are in: {Retaliation}, {Shield Wall} or {Recklessness}.'],
 ],
 'PALADIN': [
  ['Holy Light on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Holy Light', '{Holy Light} on the friend under your mouse, else your target.'],
  ['Flash of Light on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Flash of Light', '{Flash of Light} on the friend under your mouse, else your target.'],
  ['Cleanse on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Cleanse', '{Cleanse} the friend under your mouse without targeting them.'],
  ['Holy Shock, friend or foe', '#showtooltip\n/cast [@mouseover,exists,nodead][] Holy Shock', '{Holy Shock} heals a friend or hits an enemy: whoever is under your mouse, else your target.'],
  ['Blessing, Shift for Wisdom', '#showtooltip\n/cast [mod:shift,@mouseover,help,nodead][mod:shift,help][mod:shift,@player] Blessing of Wisdom; [@mouseover,help,nodead][help][@player] Blessing of Might',
   '{Blessing of Might}, or {Blessing of Wisdom} with Shift: on the friend under your mouse, your friendly target, or you.'],
  ['Stun on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Hammer of Justice', '{Hammer of Justice} the enemy under your mouse, else your target.'],
  ['Lay on Hands on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Lay on Hands', '{Lay on Hands} on the friend under your mouse, else your target.'],
  ['Shield and hearth', '#showtooltip Divine Shield\n/cast Divine Shield\n/use Hearthstone', '{Divine Shield}, then your {Hearthstone} starts while nothing can stop it.'],
 ],
 'HUNTER': [
  ['Mark it, send the pet', "#showtooltip Hunter's Mark\n/cast Hunter's Mark\n/petattack", "{Hunter's Mark} on your target and your pet attacks it.", ['Call Pet']],
  ['Pet attacks your mouseover', '/petfollow [mod:shift]\n/petattack [nomod:shift,@mouseover,harm,nodead][nomod:shift]', 'Your pet attacks the enemy under your mouse, else your target. Shift calls it back.', ['Call Pet']],
  ['Pet care in one button', '#showtooltip\n/cast [mod:shift] Revive Pet; [nopet] Call Pet; Mend Pet', '{Call Pet} when it is away, {Mend Pet} when it is out, {Revive Pet} with Shift.'],
  ['Aspect for the moment', '#showtooltip\n/cast [mod:shift] Aspect of the Monkey; [combat] Aspect of the Hawk; Aspect of the Cheetah',
   '{Aspect of the Hawk} in a fight, {Aspect of the Cheetah} out of it, {Aspect of the Monkey} with Shift when something hits you.'],
  ['Traps, Shift for Frost', '#showtooltip\n/cast [mod:shift] Frost Trap; Freezing Trap', '{Freezing Trap}, or {Frost Trap} with Shift.'],
  ['Clean Feign Death', '#showtooltip Feign Death\n/stopattack\n/petfollow\n/cast Feign Death', 'Stops your attacks, calls your pet back and {Feign Death}, so nothing pulls you back into the fight.'],
 ],
 'ROGUE': [
  ['Ambush or Backstab', '#showtooltip\n/cast [stance:1] Ambush; Backstab', '{Ambush} from {Stealth}, {Backstab} once you are out.'],
  ['Cheap Shot or Sinister Strike', '#showtooltip\n/cast [stance:1] Cheap Shot; Sinister Strike', '{Cheap Shot} from {Stealth}, {Sinister Strike} once you are out.'],
  ['Stealth that stays on', '#showtooltip Stealth\n/cast !Stealth', 'Pressing it again never takes you out of {Stealth}.'],
  ['Sap on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Sap', '{Sap} the enemy under your mouse without changing your target.'],
  ['Kick on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Kick', '{Kick} the enemy under your mouse, else your target.'],
  ['Blind on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Blind', '{Blind} the enemy under your mouse, else your target.'],
  ['Vanish for real', '#showtooltip Vanish\n/stopattack\n/cast Vanish', 'Stops your auto attack before {Vanish}, so a swing does not pull you out of it.'],
 ],
 'PRIEST': [
  ['Shield on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Power Word: Shield', '{Power Word: Shield} the friend under your mouse, else your target.'],
  ['Renew on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Renew', '{Renew} on the friend under your mouse, else your target.'],
  ['Flash Heal on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Flash Heal', '{Flash Heal} on the friend under your mouse, else your target.'],
  ['Dispel, friend or foe', '#showtooltip\n/cast [@mouseover,exists,nodead][] Dispel Magic', '{Dispel Magic} removes a bad spell from a friend or a good one from an enemy: whoever is under your mouse.'],
  ['Penance, friend or foe', '#showtooltip\n/cast [@mouseover,exists,nodead][] Penance', '{Penance} heals a friend or hits an enemy: whoever is under your mouse, else your target.'],
  ['Inner Focus and Greater Heal', '#showtooltip Greater Heal\n/cast Inner Focus\n/cast ' + MO_HELP + ' Greater Heal', '{Inner Focus} then {Greater Heal} in one press, on the friend under your mouse.'],
  ['Shackle on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Shackle Undead', '{Shackle Undead} the undead enemy under your mouse.'],
 ],
 'SHAMAN': [
  ['Healing Wave on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Healing Wave', '{Healing Wave} on the friend under your mouse, else your target.'],
  ['Lesser Healing Wave on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Lesser Healing Wave', '{Lesser Healing Wave} on the friend under your mouse, else your target.'],
  ['Chain Heal on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Chain Heal', '{Chain Heal} starting on the friend under your mouse.'],
  ['Cheap interrupt', '#showtooltip Earth Shock\n/cast ' + MO_HARM + ' Earth Shock(Rank 1)', 'Rank 1 {Earth Shock} costs little mana and still interrupts: the enemy under your mouse, else your target.'],
  ['Shocks by key', '#showtooltip\n/cast [mod:shift] Frost Shock; [mod:ctrl] Earth Shock; Flame Shock', '{Flame Shock}, {Frost Shock} with Shift, {Earth Shock} with Ctrl.'],
  ['Totems down, Shift to take back', '#showtooltip\n/cast [mod:shift] Totemic Recall; Call of the Elements', '{Call of the Elements} puts down the totems on your Totem Bar, {Totemic Recall} with Shift takes them back for mana.'],
  ["Nature's Swiftness heal", "#showtooltip Healing Wave\n/cast Nature's Swiftness\n/cast " + MO_HELP + ' Healing Wave', "{Nature's Swiftness} then an instant {Healing Wave} on the friend under your mouse."],
  ['Purge on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Purge', '{Purge} the enemy under your mouse, else your target.'],
 ],
 'MAGE': [
  ['Polymorph on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Polymorph', '{Polymorph} the enemy under your mouse without changing your target.'],
  ['Counterspell on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Counterspell', '{Counterspell} the enemy under your mouse, else your target.'],
  ['Blink out of a cast', '#showtooltip Blink\n/stopcasting\n/cast Blink', 'Stops what you are casting and {Blink}s at once.'],
  ['Ice Block on and off', '#showtooltip Ice Block\n/cancelaura Ice Block\n/cast Ice Block', 'Press for {Ice Block}, press again to leave it early.'],
  ['Presence of Mind Pyroblast', '#showtooltip Pyroblast\n/cast Presence of Mind\n/cast Pyroblast', '{Presence of Mind} then an instant {Pyroblast} in one press.'],
  ['Wards, Shift for Fire', '#showtooltip\n/cast [mod:shift] Fire Ward; Frost Ward', '{Frost Ward}, or {Fire Ward} with Shift.'],
 ],
 'WARLOCK': [
  ['Fear on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Fear', '{Fear} the enemy under your mouse without changing your target.'],
  ['Banish on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Banish', '{Banish} the demon or elemental under your mouse.'],
  ['Death Coil on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Death Coil', '{Death Coil} the enemy under your mouse, else your target.'],
  ['Bane, Shift for Elements', '#showtooltip\n/cast [mod:shift,@mouseover,harm,nodead][mod:shift] Curse of the Elements; [@mouseover,harm,nodead][] Bane of Agony',
   '{Bane of Agony}, or {Curse of the Elements} with Shift: on the enemy under your mouse, else your target.'],
  ["Your demon's big button", '#showtooltip\n/cast [pet:Voidwalker] Sacrifice; [pet:Succubus] Seduction; [pet:Felhunter] Spell Lock; Fire Shield',
   '{Sacrifice} with the Voidwalker, {Seduction} with the Succubus, {Spell Lock} with the Felhunter, {Fire Shield} with the Imp.', ['Summon Felhunter', 'Summon Succubus']],
  ['Seduce your mouseover', '#showtooltip Seduction\n/cast ' + MO_HARM + ' Seduction', 'Your Succubus casts {Seduction} on the enemy under your mouse, else your target.', ['Summon Succubus']],
  ['Spell Lock your mouseover', '#showtooltip Spell Lock\n/cast ' + MO_HARM + ' Spell Lock', 'Your Felhunter casts {Spell Lock} on the enemy under your mouse, else your target.', ['Summon Felhunter']],
  ['Fast demon swap', '#showtooltip\n/cast Fel Domination\n/cast [mod:shift] Summon Succubus; [mod:ctrl] Summon Felhunter; Summon Voidwalker',
   '{Fel Domination} then a fast {Summon Voidwalker}, {Summon Succubus} with Shift, {Summon Felhunter} with Ctrl.'],
  ['Pet attacks your mouseover', '/petattack [@mouseover,harm,nodead][]', 'Your demon attacks the enemy under your mouse, else your target.'],
 ],
 'DRUID': [
  ['Rejuvenation on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Rejuvenation', '{Rejuvenation} on the friend under your mouse, else your target.'],
  ['Regrowth from any form', '#showtooltip Regrowth\n/cancelform [form]\n/cast ' + MO_HELP + ' Regrowth', 'Leaves Bear or Cat Form and casts {Regrowth} on the friend under your mouse.'],
  ['Remove Curse on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Remove Curse', '{Remove Curse} from the friend under your mouse.'],
  ['Abolish Poison on mouseover', '#showtooltip\n/cast ' + MO_HELP + ' Abolish Poison', '{Abolish Poison} on the friend under your mouse.'],
  ['Innervate a friend or yourself', '#showtooltip\n/cast [@mouseover,help,nodead][help][@player] Innervate', '{Innervate} the friend under your mouse, your friendly target, or you.'],
  ['Rebirth on mouseover', '#showtooltip\n/cast [@mouseover,help,dead][] Rebirth', '{Rebirth} the dead friend under your mouse.'],
  ['Hibernate on mouseover', '#showtooltip\n/cast ' + MO_HARM + ' Hibernate', '{Hibernate} the beast or dragonkin under your mouse.'],
  ['Travel by the ground under you', '#showtooltip\n/cast [swimming] Aquatic Form; [outdoors] Travel Form; Cat Form', '{Aquatic Form} in water, {Travel Form} outdoors, {Cat Form} indoors.'],
  ["Nature's Swiftness heal", "#showtooltip Healing Touch\n/cast Nature's Swiftness\n/cast " + MO_HELP + ' Healing Touch', "{Nature's Swiftness} then an instant {Healing Touch} on the friend under your mouse."],
 ],
}
CLASSES = ['WARRIOR', 'PALADIN', 'HUNTER', 'ROGUE', 'PRIEST', 'SHAMAN', 'MAGE', 'WARLOCK', 'DRUID']


TAL = {}   # class -> {talent spell name: [talent tree 1-3, points needed in that tree]}


def known(c):
    """name -> [level, icon, new in Forever]; talent spells also go in TAL[c]"""
    out = {}; TAL[c] = {}
    d = json.load(open(os.path.join(ROOT, 'public/class-spells/data/%s.json' % c.lower())))
    for s in d['s']:
        out[s[0]] = [min(r[1] for r in s[4]), s[2], s[3] == 'n']
    for tc in json.load(open(os.path.join(SRC, 'talent-planner/data.json')))['classes']:
        if tc['id'] != c: continue
        for ti, tab in enumerate(tc['tabs']):
            for n in tab['nodes']:
                if n.get('cast') == 'Passive': continue
                TAL[c][n['n']] = [ti + 1, (n['r'] - 1) * 5]
                lv = 10 + (n['r'] - 1) * 5
                if n['n'] not in out or out[n['n']][0] > lv: out[n['n']] = [lv, n['ic'], out.get(n['n'], [0, 0, False])[2]]
    if c == 'WARLOCK':
        g = json.load(open(os.path.join(SRC, 'pet-spells/grimoires-1.60.1.71139.json')))
        lv = {}
        for x in g['grimoires']: lv[x['spell']] = min(lv.get(x['spell'], 99), x['reqLevel'])
        for x in g['base']: lv[x['name']] = 1
        for k, v in lv.items(): out.setdefault(k, [v, PET_IC.get(k, 'inv_misc_questionmark'), False])
    for k, v in dict(BASE['*'], **BASE.get(c, {})).items(): out.setdefault(k, [1, v, False])
    return out


def spells_in(text):
    """every spell or item name a macro casts or uses"""
    out = []
    for line in text.split('\n'):
        m = re.match(r'/(cast|use|cancelaura)\s+(.*)$', line.strip())
        if not m: continue
        for part in m.group(2).split(';'):
            name = re.sub(r'\[[^\]]*\]', '', part).strip().lstrip('!')
            name = re.sub(r'\(Rank \d+\)$', '', name).strip()
            if name: out.append(name)
    for m in re.finditer(r'^#showtooltip (.+)$', text, re.M): out.append(m.group(1).strip())
    return out


def main():
    res, bad = {}, []
    for c in CLASSES:
        k, rows = known(c), []
        for m in M[c]:
            title, text, what = m[:3]
            need = m[3] if len(m) > 3 else []
            names = spells_in(text) + re.findall(r'\{([^}]+)\}', what) + need
            for n in names:
                if n not in k and n not in ITEMS: bad.append('%s "%s": %s' % (c, title, n))
            if len(text) > 255: bad.append('%s "%s": %d characters (the game takes 255)' % (c, title, len(text)))
            cast = [n for n in spells_in(text) if n in k]
            lv = max([k[n][0] for n in names if n in k] or [1])
            new = any(k[n][2] for n in names if n in k)
            first = cast[0] if cast else names[0] if names else None
            icons = {n: (k[n][1] if n in k else ITEMS[n]) for n in set(re.findall(r'\{([^}]+)\}', what)) if n in k or n in ITEMS}
            tal = [[n] + TAL[c][n] for n in dict.fromkeys(names) if n in TAL[c]]   # talents it needs: [name, tree, points in that tree]
            rows.append([title, k[first][1] if first in k else ITEMS.get(first, PET_ONLY.get(c, 'inv_misc_questionmark')), lv, 1 if new else 0, text, what, icons, tal])
        rows.sort(key=lambda r: (r[2], r[0]))
        res[c] = rows
    if bad:
        print('not WoW Forever spell names:\n  ' + '\n  '.join(bad)); sys.exit(1)
    json.dump(res, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('macros:', sum(len(v) for v in res.values()), '->', OUT)


if __name__ == '__main__':
    main()
