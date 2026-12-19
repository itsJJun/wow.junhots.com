"""Hand-written parts of the class leveling guides (/hunter-guide/ and the classes after it), read by scripts/class_guides.py.

Everything else on a guide page comes from the game's own files through the site's data (trainer spells and costs,
talents, racials, best ranged weapon, dungeons, pet skills, macros, stat weights), so it can't drift from the game.
What is written here is only what no game file holds: the talent order, the fight steps and the tips. The builder
checks it against the game files and stops when it breaks a rule: a talent that is not allowed at its level, a spell
used before you can learn it, a name the game doesn't have.

Markup in text: {Spell Name} shows the spell's icon and name in bold (it must be a spell of the class, a talent, a pet
ability or a racial), <b> for plain bold. Keep every line short (Jun's rule: no text walls).

Each class: spec (the talent tree split and its Gear upgrades weights key), hero (header bits), plan (talent order:
from level, to level, talent, why, and 'differ' when guides disagree), bands (fight steps by level), two (two enemies),
pack (dungeon pack), milestones (one line at a level: icon|text), tips (icon, text, source key), sources.
"""

HUNTER = {
    'spec': {'key': 'beastmastery', 'name': 'Beast Mastery', 'split': '31/20/0', 'tree': 0, 'icon': 'ability_hunter_beastwithin'},
    # header: the small icon on the class crest, one more tag (icon, label, value), the tab icons
    'hero': {'crest': 'ability_hunter_beasttaming', 'tag': ['ability_hunter_animalhandler', 'Big button', 'Summon Hawk from 25'],
             'tabs': {'rotation': 'ability_hunter_quickshot', 'gear': 'inv_weapon_bow_08'},
             'sub': 'What to do at every level on WoW Forever: your talent point, what to train, your best ranged weapon, your pet and how to fight.'},
    # 31/20/0 leveling build: lootguard's Forever 1.60.1 leveling build (13 Dec), the same as wowforever.be's 31/20/0 (7 Dec)
    # and Mobalytics' Sanctum guide. Levels where the guides disagree are marked with 'differ'. Every step is checked
    # against Forever's talent tree (points per tree, the talent above it) by the builder.
    'plan': [
        [10, 14, 'Deadly Aspects', 'Aspect of the Hawk can speed up your Auto Shot by 30%. Every guide starts here.'],
        [15, 16, 'Focused Fire', 'You and your pet deal 2% more damage while it is out.'],
        [17, 18, 'Improved Revive Pet', 'A dead pet comes back fast and cheap. Prefer moving faster? Take Pathfinding at 20–21 instead.'],
        [19, 19, 'Endurance Training', 'One point: your pet has 3% more health and armor.'],
        [20, 20, 'Bestial Swiftness', 'Your pet runs 30% faster, so it reaches the enemy before you lose time. Opens Intimidation later.'],
        [21, 24, 'Unleashed Fury', 'Your pet and hawks hit harder: up to 15%.'],
        [25, 25, 'Summon Hawk', 'Your strongest button: a hawk that dives on your target for 18 sec. Two can be out at once.', 'differ'],
        [26, 26, 'Unleashed Fury', 'Finishes it: 15% more pet and hawk damage.'],
        [27, 31, 'Ferocity', 'Your pet and hawks crit up to 10% more often.'],
        [32, 32, 'Intimidation', 'Your pet stuns the enemy for 3 sec and draws it off you.', 'differ'],
        [33, 34, 'Bestial Discipline', 'Half your mana regeneration keeps going while you fight.'],
        [35, 39, 'Frenzy', 'Your pet attacks 30% faster for 8 sec after every crit.'],
        [40, 40, 'Bestial Wrath', 'Your pet deals 50% more damage for 18 sec. Use it on tough enemies.'],
        [41, 45, 'Lethal Attacks', 'Marksmanship now: +5% crit for every attack.'],
        [46, 50, 'Careful Aim', 'Your Intellect adds to your attack power.'],
        [51, 53, 'Improved Stings', '20% more Serpent Sting damage.'],
        [54, 55, 'Rapid Killing', 'Rapid Fire comes back 2 min sooner.'],
        [56, 59, 'Mortal Shots', 'Your ranged crits hit harder.'],
        [60, 60, 'Trueshot Aura', 'More ranged attack power for you and your group.'],
    ],
    'differ': {
        'Summon Hawk': 'Guides take it at 25 (wowhandbook, conquestcapped) or 31 (lootguard). 25 is the first level the tree allows it.',
        'Intimidation': 'Guides take it at 30, 32 or 35. 32 is lootguard\'s level; the tree allows it from 30.',
    },
    'pet_note': 'Pet skills by pet level, and the beasts that know them, come from the Hunter pets page.',
    # fight steps. 'Pet' = send your pet; spells must be learned (trainer level or talent level in the plan) by 'from'.
    # A "(N)" in a note is the level that spell comes at: the builder checks it.
    'bands': [
        {'from': 1, 'to': 3, 'name': 'Starting out',
         'one': [['Auto Shot', 'pull with it'], ['Raptor Strike', 'when it reaches you'], ['Attack', 'melee to finish']],
         'notes': ['Stand still to shoot: {Auto Shot} needs you to stop for half a second.']},
        {'from': 4, 'to': 5, 'name': 'Serpent Sting',
         'one': [['Serpent Sting', 'pull with it'], ['Auto Shot', 'while it runs in'], ['Raptor Strike', 'in melee']],
         'notes': ['Turn on {Aspect of the Monkey} when you melee: it helps you dodge.']},
        {'from': 6, 'to': 9, 'name': 'Arcane Shot',
         'one': [['Hunter\'s Mark', 'mark it'], ['Serpent Sting', 'pull'], ['Arcane Shot', 'instant hit'], ['Auto Shot', 'until it reaches you'], ['Raptor Strike', 'in melee']],
         'notes': ['{Concussive Shot} (8) slows an enemy running at you, so you get more shots.']},
        {'from': 10, 'to': 17, 'name': 'Your first pet',
         'one': [['Pet', 'send it in'], ['Hunter\'s Mark', 'mark it'], ['Serpent Sting', 'after 2–3 pet hits'], ['Arcane Shot', 'on cooldown'], ['Auto Shot', 'until it dies']],
         'notes': ['Let your pet land 2–3 hits before you shoot, so the enemy stays on it.', 'Keep {Aspect of the Hawk} on in every fight.', '{Mend Pet} (12) heals your pet between fights.']},
        {'from': 18, 'to': 19, 'name': 'Multi-Shot',
         'one': [['Pet', 'send it in'], ['Hunter\'s Mark', 'mark it'], ['Serpent Sting', 'after 2–3 pet hits'], ['Arcane Shot', 'on cooldown'], ['Auto Shot', 'until it dies']],
         'notes': ['{Multi-Shot} (18) hits your target and two more. Use it when you fight two.']},
        {'from': 20, 'to': 24, 'name': 'Aimed Shot',
         'one': [['Pet', 'send it in'], ['Hunter\'s Mark', 'mark it'], ['Serpent Sting', 'long fights'], ['Aimed Shot', 'big hit'], ['Arcane Shot', 'on cooldown'], ['Auto Shot', 'until it dies']],
         'notes': ['{Aimed Shot} and {Multi-Shot} share a cooldown: one or the other.', 'Travel in {Aspect of the Cheetah}, but switch to Hawk before you pull: Cheetah dazes you when you are hit.']},
        {'from': 25, 'to': 39, 'name': 'Two hawks',
         'one': [['Pet', 'send it in'], ['Hunter\'s Mark', 'mark it'], ['Summon Hawk', 'first hawk'], ['Serpent Sting', 'long fights'], ['Summon Hawk', 'second hawk'], ['Aimed Shot', 'big hit'], ['Auto Shot', 'until it dies']],
         'notes': ['{Summon Hawk} shares a cooldown with {Arcane Shot}: keep two hawks out instead.', 'Recast a hawk only when one is about to end (18 sec each).', '{Rapid Fire} (26) on tough enemies.', '{Feign Death} (30) drops an enemy that turns on you.']},
        {'from': 40, 'to': 60, 'name': 'Bestial Wrath',
         'one': [['Pet', 'send it in'], ['Bestial Wrath', 'tough enemies'], ['Hunter\'s Mark', 'mark it'], ['Summon Hawk', 'first hawk'], ['Serpent Sting', 'long fights'], ['Summon Hawk', 'second hawk'], ['Aimed Shot', 'big hit'], ['Auto Shot', 'until it dies']],
         'notes': ['{Bestial Wrath} with {Rapid Fire} for a hard fight.', '{Volley} (40) rains arrows on a pack while you stand still.', '{Intimidation} stuns an enemy that runs at you.']},
    ],
    'two': {'from': 18,
            'early': 'You get {Multi-Shot} at 18. Until then, pull one enemy at a time.',
            'steps': [['Pet', 'on enemy 1'], ['Serpent Sting', 'on enemy 1'], ['Serpent Sting', 'on enemy 2'], ['Multi-Shot', 'hits both'], ['Arcane Shot', 'enemy 1'], ['Auto Shot', 'enemy 1, then 2']],
            'swap': [[25, 'Arcane Shot', 'Summon Hawk', 'enemy 1']],   # from 25 a hawk replaces Arcane Shot (shared cooldown)
            'late': [[20, 'Freezing Trap', 'From 20: drop {Freezing Trap} on the ground and let enemy 2 walk into it.']],
            'rules': ['Keep your pet on one enemy so it holds it.', 'Tab to the second only when the first is low.']},
    'pack': {'steps': [['Pet', "tank's target"], ['Hunter\'s Mark', "tank's target"], ['Multi-Shot', 'on cooldown'], ['Auto Shot', "tank's target"]],
             'from30': [['Explosive Trap', 34, 'at the pack'], ['Volley', 40, 'standing still']],
             'rules': ['In a group, turn off your pet\'s taunt so it doesn\'t pull enemies off the tank.', 'Let the tank hit first.', '{Feign Death} (30) if a pack turns on you.']},
    'milestones': {
        4: 'ability_hunter_quickshot|{Serpent Sting} and {Aspect of the Monkey} at your trainer.',
        6: 'ability_hunter_snipershot|{Arcane Shot} and {Hunter\'s Mark}: your first instant hit.',
        10: 'ability_hunter_beasttaming|Your first pet: {Tame Beast} and {Call Pet}. Your first talent point and {Aspect of the Hawk} too.',
        18: 'ability_upgrademoonglaive|{Multi-Shot}: hits up to three enemies.',
        20: 'inv_spear_07|{Aimed Shot}, {Aspect of the Cheetah}, {Freezing Trap} and {Disengage}. A big trainer visit.',
        25: 'ability_hunter_animalhandler|{Summon Hawk}: keep two hawks out in every fight from now on.',
        30: 'ability_rogue_feigndeath|{Feign Death}: drop an enemy that turns on you.',
        40: 'ability_druid_ferociousbite|{Bestial Wrath}, {Volley} and {Aspect of the Pack}. You can wear mail now.',
        60: 'classicon_hunter|<b>Max level!</b> Time for dungeons and gear.',
    },
    'tips': [
        ['ability_whirlwind', '<b>Stand still to shoot.</b> {Auto Shot} needs you to stop moving for half a second first.', 'blizz1015'],
        ['ability_hunter_pet_bear', '<b>No shooting up close.</b> Between melee range and 8 yards you can\'t melee or shoot. Step back or use {Raptor Strike}.', 'wfbe'],
        ['ability_hunter_aspectoftheviper', '<b>Low on mana?</b> {Aspect of the Viper} gives back 10% of your mana every 3 sec but cuts your damage by 10%. Switch back after.', 'game'],
        ['ability_hunter_beasttaming', '<b>Tame at your level or below.</b> On Forever you can\'t tame a beast above your own level.', 'blizz0924'],
        ['ability_hunter_pet_cat', '<b>Your pet shares your crit.</b> On Forever it gets your critical strike chance, so Agility helps it too.', 'blizz1015'],
        ['inv_misc_ammo_arrow_01', '<b>Carry ammo.</b> Buy arrows or bullets in every town, and keep a quiver or ammo pouch full.', 'wfbe'],
        ['spell_nature_ravenform', '<b>Hawks over Arcane Shot.</b> From 25 keep two hawks out instead of using {Arcane Shot}: they share one cooldown.', 'egt'],
        ['inv_misc_book_09', '<b>Check your trainer.</b> Most even levels add a rank. Put the newest rank on your bars.', ''],
    ],
    'sources': {
        'lootguard': ['lootguard: Beast Mastery Hunter (Forever 1.60.1, 13 Dec)', 'https://www.lootguard.de/en/forever/guides/hunter/beast-mastery'],
        'wfbe': ['wowforever.be: Beast Mastery Hunter (7 Dec)', 'https://wowforever.be/classes/hunter/beast-mastery/'],
        'egt': ['Endgame Tools: Forever Hunter (Blizzard beta notes, hotfixes)', 'https://endgametools.com/en/wow-forever/news/wow-forever-hunter'],
        'cqc': ['Conquest Capped: Forever Hunter leveling (26 Nov)', 'https://conquestcapped.com/guides/wow-forever/wow-forever-hunter-leveling/'],
        'wowhb': ['wowhandbook: Hunter leveling (client 1.60.1.71427)', 'https://wowhandbook.com/classes/hunter/leveling/'],
        'blizz1015': ['Blizzard beta notes, 15 Oct (via Endgame Tools)', 'https://endgametools.com/en/wow-forever/news/wow-forever-hunter'],
        'blizz0924': ['Blizzard beta notes, 24 Sep (via Endgame Tools)', 'https://endgametools.com/en/wow-forever/news/wow-forever-hunter'],
    },
    'updated': '16 December 2026',
}

CLASSES = {'HUNTER': HUNTER}
