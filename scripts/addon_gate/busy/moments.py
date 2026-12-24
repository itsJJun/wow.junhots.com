"""The busy moments of a level 20, in order. run() gets the Stage, play (seconds), look (write it down) and the walk's name."""
IT = {'ah': 21, 'merchant': 5, 'mail': 17, 'trainer': 7}


def run(s, play, look, walk):
    do, F, near = s.do, s.fire, s.near
    def away(): do('GAME.npc = nil; for k in pairs(GAME.AT) do GAME.AT[k] = nil end'); F('PLAYER_TARGET_CHANGED')
    def bags(on, one=False):
        do('G.CloseAllBags(); GAME.oneBag = %s' % ('true' if one else 'false'))
        if on: do('G.OpenAllBags()')
        F('BAG_OPEN' if on else 'BAG_CLOSED', 0)
    def both(name):   # one window per bag, then all bags in one window
        look(name + ' and bags'); bags(True, True); play(2); look(name + ' and one bag window'); bags(True)
    do('local te = G.TargetFrame; te.__shown = false')
    look('0 standing')
    near('Auctioneer Thathung', 8673); do('G.ShowUIPanel(G.AuctionHouseFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['ah']); F('AUCTION_HOUSE_SHOW'); bags(True); play(4); both('1 auction house')
    bags(False); do('G.HideUIPanel(G.AuctionHouseFrame)'); F('AUCTION_HOUSE_CLOSED'); F('PLAYER_INTERACTION_MANAGER_FRAME_HIDE', IT['ah']); away(); play(2); look('1b auction house closed')
    near('Zevrost', 3326); do('GAME.AT.trainer = "class"; G.ShowUIPanel(G.ClassTrainerFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['trainer']); F('TRAINER_SHOW'); F('TRAINER_UPDATE'); play(3); look('2 class trainer')
    do('G.HideUIPanel(G.ClassTrainerFrame)'); F('TRAINER_CLOSED'); away(); play(1)
    near('Magar', 3363); do('GAME.AT.trainer = "prof"; G.ShowUIPanel(G.ClassTrainerFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['trainer']); F('TRAINER_SHOW'); F('TRAINER_UPDATE'); play(3); look('2b tailoring trainer')
    do('G.HideUIPanel(G.ClassTrainerFrame)'); F('TRAINER_CLOSED'); away(); play(1)
    near('Barg', 3481); do('GAME.AT.vendor = true; G.ShowUIPanel(G.MerchantFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['merchant']); F('MERCHANT_SHOW'); F('MERCHANT_UPDATE'); bags(True); play(4); both('3 vendor')
    do('G.ShowUIPanel(G.CharacterFrame)'); play(2); both('3b vendor, character'); do('G.HideUIPanel(G.CharacterFrame)')
    bags(False); do('G.HideUIPanel(G.MerchantFrame)'); F('MERCHANT_CLOSED'); F('PLAYER_INTERACTION_MANAGER_FRAME_HIDE', IT['merchant']); away(); play(1)
    near('Kurgul', 3324); do('GAME.SELL[5] = 16321; GAME.AT.vendor = true; G.ShowUIPanel(G.MerchantFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['merchant']); F('MERCHANT_SHOW'); F('MERCHANT_UPDATE'); bags(True); play(3); both('3d demon trainer')
    bags(False); do('G.HideUIPanel(G.MerchantFrame); GAME.SELL[5] = nil'); F('MERCHANT_CLOSED'); F('PLAYER_INTERACTION_MANAGER_FRAME_HIDE', IT['merchant']); away(); play(1)
    do('GAME.AT.mail = true; G.ShowUIPanel(G.MailFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', IT['mail']); F('MAIL_SHOW'); F('MAIL_INBOX_UPDATE'); bags(True); play(4); both('3c mailbox')
    bags(False); do('G.HideUIPanel(G.MailFrame)'); F('MAIL_CLOSED'); away(); play(1)
    do('G.ShowUIPanel(G.CharacterFrame)'); play(2); look('4 character'); bags(True); play(1); both('4a character'); bags(False)
    do('G.PlayerSpellsFrame.SpellBookFrame.__shown = true; G.ShowUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Show()'); play(2); look('4b character and spellbook')
    do('G.HideUIPanel(G.CharacterFrame)'); play(1); look('4c spellbook'); do('G.HideUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Hide()'); play(1)
    do('GAME.TALENTS(true)'); play(2); look('4e talents'); do('GAME.TALENTS(false)'); play(1)
    do('G.ShowUIPanel(G.ProfessionsFrame)'); F('TRADE_SKILL_SHOW'); F('TRADE_SKILL_LIST_UPDATE'); play(2); look('4d tailoring window')
    do('G.ShowUIPanel(G.CharacterFrame)'); play(2); look('4f character and tailoring window'); do('G.HideUIPanel(G.CharacterFrame); G.HideUIPanel(G.ProfessionsFrame)'); F('TRADE_SKILL_CLOSE'); play(1)
    do('G.ShowUIPanel(G.WorldMapFrame)'); play(4); look('5 world map'); do('G.HideUIPanel(G.WorldMapFrame)'); play(2); look('5b world map closed')
    # Wailing Caverns, four others, a fight
    do('GAME.AT.group, GAME.AT.inst = true, true; G.PartyFrame.__shown = true; GAME.spot = { name = "Wailing Caverns", zone = "Wailing Caverns", map = 1413, x = 0.46, y = 0.36, wx = -740, wy = -2215, inst = 43 }')
    do('G.GetInstanceInfo = function() return "Wailing Caverns", "party", 1, "Normal", 5, 0, false, 43, 5 end; G.GetRealZoneText = function() return "Wailing Caverns" end')
    for e in ('GROUP_ROSTER_UPDATE', 'GROUP_JOINED', 'ZONE_CHANGED_NEW_AREA'): F(e)
    F('PLAYER_ENTERING_WORLD', False, False); play(5); look('6 dungeon')
    do('GAME.AT.fight = true; G.TargetFrame.__shown = true; G.PlayerCastingBarFrame.__shown = true'); near('Lady Anacondra', 3671); F('PLAYER_REGEN_DISABLED'); F('ENCOUNTER_START', 585, 'Lady Anacondra', 1, 5); play(4); look('6b dungeon fight')
    do('GAME.Low(true)'); F('BAG_UPDATE_DELAYED'); F('UNIT_HEALTH', 'player'); play(1); look('6b2 low health in the fight'); do('GAME.Low(false)'); F('BAG_UPDATE_DELAYED'); F('UNIT_HEALTH', 'player'); play(1)
    F('ENCOUNTER_END', 585, 'Lady Anacondra', 1, 5, 1); do('GAME.AT.fight = nil; GAME.npc = nil; G.TargetFrame.__shown = false; G.PlayerCastingBarFrame.__shown = false'); F('PLAYER_REGEN_ENABLED'); play(3)
    F('START_LOOT_ROLL', 1, 60000); play(1); look('6c after the fight')
