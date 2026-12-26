"""The first ten minutes of an orc warlock (Valley of Trials) and a human warrior (Northshire): run() as in moments.py."""


def run(s, play, look, walk):
    do, F, near = s.do, s.fire, s.near
    ORC = walk == 'orc'
    HERE_ = [0.433, 0.686] if ORC else [0.480, 0.434]
    def step(x, y, sec=6):
        a = tuple(HERE_); HERE_[:] = [x, y]
        for i in range(1, sec * 2 + 1):
            k = i / (sec * 2); do('GAME.Go(%f, %f)' % (a[0] + (x - a[0]) * k, a[1] + (y - a[1]) * k))
            for _ in range(3): s.game.Timers(0.2)
    def away(): do('GAME.npc = nil; for _, k in ipairs({ "trainer", "vendor", "reward", "loot" }) do GAME.AT[k] = nil end'); F('PLAYER_TARGET_CHANGED')
    DONE, LOG = [], []; PREY, GUID = [3101 if ORC else 6], [0]
    def put(): s.quests(LOG, DONE)
    def quest(npc, nid, q, title, ev, shot=None, reward=()):
        near(npc, nid); do('GAME.q, GAME.title = %d, "%s"; GAME.CHOICE = { %s }; GAME.AT.reward = %s; G.ShowUIPanel(G.QuestFrame)' % (q, title, ', '.join(map(str, reward)), 'true' if reward else 'nil'))
        F(ev, 0) if ev == 'QUEST_DETAIL' else F(ev); play(3)
        if shot: look(shot)
    def shut(): do('G.HideUIPanel(G.QuestFrame)'); F('QUEST_FINISHED'); away()
    def take(npc, nid, q, title, lv, ob, shot=None):
        quest(npc, nid, q, title, 'QUEST_DETAIL', shot); LOG.append((q, title, lv, ob)); put(); F('QUEST_ACCEPTED', q); F('QUEST_LOG_UPDATE'); shut(); play(2)
    def hand(npc, nid, q, title, shot=None, reward=(), xp=40):
        quest(npc, nid, q, title, 'QUEST_COMPLETE', shot, reward); DONE.append(q); LOG[:] = [r for r in LOG if r[0] != q]; put(); F('QUEST_TURNED_IN', q, xp, 0); F('QUEST_LOG_UPDATE')
        if reward: do('GAME.BAG[7] = { %d, 1 }' % reward[0]); F('BAG_UPDATE', 0); F('BAG_UPDATE_DELAYED')
        shut(); play(2)
    def fight(sec=5): do('GAME.AT.fight = true; G.TargetFrame.__shown = true'); F('PLAYER_REGEN_DISABLED'); play(sec)
    def won(): do('GAME.AT.fight = nil; G.TargetFrame.__shown = false; GAME.xp = GAME.xp + 45'); F('PLAYER_REGEN_ENABLED'); F('PLAYER_XP_UPDATE', 'player')
    def loot(shot=None):
        do('GAME.AT.loot = true; G.LootFrame:Show()'); GUID[0] += 1; do('GAME.corpse = "Creature-0-1-1-1-%d-%010d"' % (PREY[0], GUID[0])); F('LOOT_READY', False); F('LOOT_OPENED', False); play(1)
        if shot: look(shot)
        do('GAME.BAG[4] = { 4865, (GAME.BAG[4] and GAME.BAG[4][2] or 0) + 1 }; GAME.BAG[5] = { 769, (GAME.BAG[5] and GAME.BAG[5][2] or 0) + 1 }; GAME.money = GAME.money + 3; GAME.AT.loot = nil; G.LootFrame:Hide()')
        for i, (n, t) in enumerate((('Ruined Pelt', 4865), ('Chunk of Boar Meat', 769)), 1): F('LOOT_SLOT_CLEARED', i); F('CHAT_MSG_LOOT', 'You receive loot: |cffffffff|Hitem:%d::::::::1:::::|h[%s]|h|r.' % (t, n), '', '', '', 'Jun-Dan')
        F('LOOT_CLOSED'); F('BAG_UPDATE', 0); F('BAG_UPDATE_DELAYED'); F('PLAYER_MONEY'); play(2)
    def level(n):
        do('GAME.level = %d; GAME.xp = 10; G.EventToastManagerFrame.__shown = true' % n); F('PLAYER_LEVEL_UP', n, 10, 10, 0, 0, 0, 0, 0, 0); F('PLAYER_XP_UPDATE', 'player'); F('SPELLS_CHANGED'); F('QUEST_LOG_UPDATE'); play(1); look('5 level %d' % n) if n == 2 else None
        play(4); do('G.EventToastManagerFrame.__shown = false'); play(8); look('5b ten seconds later') if n == 2 else None
    do('G.TargetFrame.__shown = false')
    look('0 logs in'); play(1); do('G.ZoneTextFrame:SetWidth(%d); G.ZoneTextFrame.__shown = true' % (15 * (16 if ORC else 17))); play(1); look('0b the name of the place'); do('G.ZoneTextFrame.__shown = false'); play(18)
    def count(q, n): LOG[:] = [(a, b, c, [(o[0][0], n, o[0][2])]) if a == q else (a, b, c, o) for a, b, c, o in LOG]; put(); F('QUEST_LOG_UPDATE'); F('QUEST_WATCH_UPDATE', q); play(1)
    def train(npc, nid, shot):
        near(npc, nid); do('GAME.AT.trainer = "class"; G.ShowUIPanel(G.ClassTrainerFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', 7); F('TRAINER_SHOW'); F('TRAINER_UPDATE'); play(3); look(shot)
        do('G.HideUIPanel(G.ClassTrainerFrame)'); F('TRAINER_CLOSED'); F('SPELLS_CHANGED'); away(); play(2); look('7b trainer closed')
    def dies(field, grave):
        fight(4); do('GAME.AT.fight = nil; GAME.AT.dead = true; G.TargetFrame.__shown = false; G.StaticPopup1.__shown = true; GAME.AT.body = { GAME.spot.x, GAME.spot.y }'); F('PLAYER_REGEN_ENABLED'); F('PLAYER_DEAD'); play(2); look('4 dead')
        do('GAME.AT.dead = nil; GAME.AT.ghost = true; G.StaticPopup1.__shown = false; GAME.Go(%f, %f)' % grave); HERE_[:] = grave; F('PLAYER_ALIVE'); F('ZONE_CHANGED'); play(4); look('4b ghost')   # (which graveyard: not certain)
        step(*field, sec=8); do('G.StaticPopup1.__shown = true'); F('CORPSE_IN_RANGE'); play(1); look('4c at your body')
        do('GAME.AT.ghost = nil; GAME.AT.body = nil; G.StaticPopup1.__shown = false'); F('PLAYER_UNGHOST'); F('PLAYER_ALIVE'); play(4); look('4d alive again'); play(10); look('4e fourteen seconds later')
    def kill(q, n, field):   # first enemy, first loot, first death, then the rest and level 2
        step(*field, sec=10); play(2); look('2 at the first enemies'); fight(); look('2b first fight'); won(); count(q, 1); loot('3 first loot'); look('3b looted'); dies(field, (0.474, 0.70) if ORC else (0.49, 0.45))
        for k in (n // 2, n): fight(3); won(); count(q, k); loot()
        level(2); look('5c quest done')
    def sell(at, who):
        step(*at); near(*who); do('GAME.AT.vendor = true; G.ShowUIPanel(G.MerchantFrame); G.OpenAllBags()'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', 5); F('MERCHANT_SHOW'); F('MERCHANT_UPDATE'); play(3); look('8 first vendor')
        do('G.CloseAllBags(); G.HideUIPanel(G.MerchantFrame)'); F('MERCHANT_CLOSED'); F('PLAYER_INTERACTION_MANAGER_FRAME_HIDE', 5); away(); play(1)
    def rest():
        do('G.PlayerSpellsFrame.SpellBookFrame.__shown = true; G.ShowUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Show()'); play(2); look('7c first look at the spellbook'); do('G.HideUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Hide()'); play(1)
    # (the player does what the Guide says: the first steps of its route)
    if ORC:
        # (the routes of 26 Dec start with Kaltunk, right beside you, and Gornek for it: later the game does not offer it any more)
        step(0.433, 0.686, 1); take('Kaltunk', 10176, 4641, 'Your Place In The World', 1, []); step(0.421, 0.683); hand('Gornek', 3143, 4641, 'Your Place In The World')
        step(0.4258, 0.69); take('Ruzan', 5765, 1485, 'Vile Familiars', 4, [('Vile Familiar Head', 0, 6)], '1 first quest'); play(4); look('1b quest taken')
        kill(1485, 6, (0.438, 0.583)); step(0.4258, 0.69, 10); hand('Ruzan', 5765, 1485, 'Vile Familiars', '6 hands in', xp=355); look('6b handed in')
        take('Ruzan', 5765, 1499, 'Vile Familiars', 4, []); step(0.421, 0.683); take('Gornek', 3143, 788, 'Cutting Teeth', 2, [('Mottled Boar slain', 0, 10)]); step(0.406, 0.626); take("Hana'zua", 3287, 790, 'Sarkoth', 5, [("Sarkoth's Mangled Claw", 0, 1)]); play(4); look('6c three quests')
        step(0.452, 0.669, 10); fight(3); won(); PREY[0] = 3098; count(788, 10); level(3); look('6d level 3'); step(0.429, 0.692); hand('Zureetha Fargaze', 3145, 1499, 'Vile Familiars', xp=35); take('Zureetha Fargaze', 3145, 794, 'Burning Blade Medallion', 5, [('Burning Blade Medallion', 0, 1)]); play(4); look('6e the next quest')
        step(0.427, 0.53, 10); fight(3); won(); count(794, 1); step(0.429, 0.692, 10); hand('Zureetha Fargaze', 3145, 794, 'Burning Blade Medallion', xp=670); do('GAME.money = 215'); level(4); play(2); look('6f level 4')
        step(0.4065, 0.6852); play(2); look('6g at the trainer'); train('Nartok', 3156, '7 first trainer'); rest()
        step(0.421, 0.683); hand('Gornek', 3143, 788, 'Cutting Teeth', '7d pick a reward', (4915, 4914), 170); look('7e reward taken'); take('Gornek', 3143, 3090, 'Tainted Parchment', 1, []); play(3); do('G.OpenAllBags()'); F('BAG_OPEN', 0); play(1); look('7f looks into the bag'); do('G.CloseAllBags()'); F('BAG_CLOSED', 0)
        sell((0.426, 0.673), ('Duokna', 3158))
    else:
        step(0.482, 0.429, 2); take('Deputy Willem', 823, 783, 'A Threat Within', 1, [], '1 first quest'); play(4); look('1b quest taken'); step(0.489, 0.416); hand('Marshal McBride', 197, 783, 'A Threat Within'); take('Marshal McBride', 197, 7, 'Kobold Camp Cleanup', 2, [('Kobold Vermin slain', 0, 10)]); play(4); look('1c the next quest')
        kill(7, 10, (0.481, 0.370)); step(0.489, 0.416, 10); hand('Marshal McBride', 197, 7, 'Kobold Camp Cleanup', '6 hands in', xp=170); look('6b handed in')
        take('Marshal McBride', 197, 15, 'Investigate Echo Ridge', 3, [('Kobold Worker slain', 0, 10)]); take('Marshal McBride', 197, 3100, 'Simple Letter', 1, []); play(4); look('6c a letter to the trainer')
        step(0.502, 0.423); hand('Llane Beshere', 911, 3100, 'Simple Letter'); do('GAME.money = 215'); level(3); level(4); play(2); look('6d level 4'); train('Llane Beshere', 911, '7 first trainer'); rest()
        do('G.OpenAllBags()'); F('BAG_OPEN', 0); play(1); look('7f looks into the bag'); do('G.CloseAllBags()'); F('BAG_CLOSED', 0); sell((0.475, 0.416), ('Brother Danil', 152))
    play(10); look('9 ten minutes in')
