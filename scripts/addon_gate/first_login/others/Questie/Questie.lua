-- A stand-in for Questie's screen at login, for play.py only. Not Questie's code: places and sizes read from the
-- copy on Jun's PC (Modules/Tracker/TrackerBaseFrame.lua, QuestieCompat.GetWatchFramePoint, QuestieOptionsDefaults,
-- LibDBIcon default angle 225, radius 5). Its marks on the maps, nameplates and tooltips are not drawn here.
Questie = { db = { profile = { trackerEnabled = true, enableTooltips = true, nameplateEnabled = true, showQuestsInNpcTooltip = true, minimap = { hide = false } }, global = {}, char = {} }, IsForever = true }
local f = CreateFrame("Frame", "Questie_BaseFrame", UIParent); f:Hide()
f:SetFrameStrata("MEDIUM"); f:SetFrameLevel(0)
local y = -2
local function line(t, size, x, r, g, b, gap)
	local s = f:CreateFontString(nil, "OVERLAY"); s:SetFont("Fonts\\FRIZQT__.TTF", size); s:SetTextColor(r, g, b); s:SetText(t); s:SetJustifyH("LEFT")
	s:SetPoint("TOPLEFT", f, "TOPLEFT", x, y - (gap or 0)); y = y - (gap or 0) - size - 3
	f.wide = math.max(f.wide or 0, x + s:GetStringWidth())
end
local function draw()
	local n = select(2, C_QuestLog.GetNumQuestLogEntries())
	if n == 0 then return end
	line("Questie Tracker: " .. n .. "/40", 12, 22, 1, 0.82, 0)
	line(GetZoneText(), 12, 14, 1, 0.82, 0, 4)
	for i = 1, n do
		local q = C_QuestLog.GetInfo(i)
		line("[" .. q.level .. "] " .. q.title, 10, 24, 1, 0.82, 0, 4)
		for _, o in ipairs(C_QuestLog.GetQuestObjectives(q.questID)) do line(o.text, 10, 40, 0.8, 0.8, 0.8) end
	end
	-- Questie puts it where the game's own tracker starts, and hides that one
	local p, rel, rp, x, yy = ObjectiveTrackerFrame:GetPoint()
	f:SetSize(f.wide + 12, -y + 6); f:ClearAllPoints(); f:SetPoint(p, rel, rp, x, yy); f:Show()
	ObjectiveTrackerFrame:Hide()
end
local b = CreateFrame("Button", "LibDBIcon10_Questie", Minimap); b:SetSize(31, 31); b:SetFrameStrata("MEDIUM"); b:SetFrameLevel(8)
local ic = b:CreateTexture(nil, "ARTWORK"); ic:SetTexture("Interface\\Icons\\INV_Misc_Note_06"); ic:SetSize(18, 18); ic:SetPoint("CENTER")
local ring = b:CreateTexture(nil, "OVERLAY"); ring:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder"); ring:SetSize(50, 50); ring:SetPoint("TOPLEFT")
local ev = CreateFrame("Frame"); ev:RegisterEvent("PLAYER_LOGIN")
ev:SetScript("OnEvent", function()
	local r, a = Minimap:GetWidth() / 2 + 5, math.rad(225)
	b:SetPoint("CENTER", Minimap, "CENTER", math.cos(a) * r, math.sin(a) * r)
	C_Timer.After(1, draw)
end)
