-- A stand-in for Guidelime's screen at login, for play.py only. Not Guidelime's code: places, sizes and colours read
-- from 6.022 on Jun's PC (Guidelime.lua defaults, MainWindow.lua, Map.lua): a 350 x 400 window at the right edge's middle,
-- half black, frame level 998; a 64 arrow 20 under the top; the LibDBIcon button at 225. The step words are samples.
local ev = CreateFrame("Frame"); ev:RegisterEvent("PLAYER_LOGIN")
ev:SetScript("OnEvent", function()
	local f = CreateFrame("Frame", "GuidelimeStandIn", UIParent); f:SetFrameLevel(998); f:SetSize(350, 400); f:SetPoint("RIGHT", UIParent, "RIGHT", 0, 0)
	local bg = f:CreateTexture(nil, "BACKGROUND"); bg:SetPoint("TOPLEFT", 4, -4); bg:SetPoint("BOTTOMRIGHT", -4, 4); bg:SetColorTexture(0, 0, 0, 0.5)
	for _, e in ipairs({ { "TOPLEFT", "TOPRIGHT", 0, 2 }, { "BOTTOMLEFT", "BOTTOMRIGHT", 0, 2 }, { "TOPLEFT", "BOTTOMLEFT", 2, 0 }, { "TOPRIGHT", "BOTTOMRIGHT", 2, 0 } }) do
		local l = f:CreateTexture(nil, "BORDER"); l:SetColorTexture(0.6, 0.6, 0.6, 0.9); l:SetPoint(e[1]); l:SetPoint(e[2]); if e[4] > 0 then l:SetHeight(e[4]) else l:SetWidth(e[3]) end
	end
	local function text(t, x, y, r, g, b) local s = f:CreateFontString(nil, "OVERLAY"); s:SetFont("Fonts\\FRIZQT__.TTF", 14); s:SetText(t); s:SetTextColor(r, g, b); s:SetPoint("TOPLEFT", x, y) end
	text("A leveling guide", 118, -8, 0.4, 0.7, 1); text("16-20 The Barrens", 112, -25, 1, 1, 1)
	for i, t in ipairs({ "Go to 45.3, 28.4", "Accept Kolkar Leaders", "Kill Kolkar until Kodobane falls", "Turn in Harpy Raiders", "Grind to 6,000 / 21,300 xp", "Fly to Thunder Bluff", "Train your spells", "Buy a bag", "Go to 44.8, 59.1" }) do
		text(t, 40, -56 - (i - 1) * 34, 0.9, 0.9, 0.9)
		local c = f:CreateTexture(nil, "ARTWORK"); c:SetColorTexture(0.5, 0.5, 0.5, 0.9); c:SetSize(16, 16); c:SetPoint("TOPLEFT", 14, -55 - (i - 1) * 34)
		local d = f:CreateTexture(nil, "OVERLAY"); d:SetColorTexture(0.05, 0.05, 0.05, 1); d:SetSize(13, 13); d:SetPoint("CENTER", c)
	end
	local a = CreateFrame("Frame", "GuidelimeArrow", UIParent); a:SetSize(64, 64); a:SetPoint("TOP", UIParent, "TOP", 0, -20); a:SetAlpha(0.8)
	local t = a:CreateTexture(nil, "OVERLAY"); t:SetAtlas("minimaparrow"); t:SetVertexColor(0.5, 1, 0.2, 1); t:SetAllPoints(a)
	local b = CreateFrame("Button", "LibDBIcon10_Guidelime", Minimap); b:SetSize(31, 31); b:SetFrameStrata("MEDIUM"); b:SetFrameLevel(8)
	local ic = b:CreateTexture(nil, "ARTWORK"); ic:SetTexture("Interface\\Icons\\INV_Misc_Note_01"); ic:SetSize(18, 18); ic:SetPoint("CENTER")
	local ring = b:CreateTexture(nil, "OVERLAY"); ring:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder"); ring:SetSize(50, 50); ring:SetPoint("TOPLEFT")
	local r, an = Minimap:GetWidth() / 2 + 5, math.rad(225); b:SetPoint("CENTER", Minimap, "CENTER", math.cos(an) * r, math.sin(an) * r)
end)
