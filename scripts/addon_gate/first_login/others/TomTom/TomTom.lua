-- A stand-in for TomTom's screen at login, for play.py only. Not TomTom's code: place and size read from its
-- 4.5.0 files (modules/coord_block.lua: a 100 x 30 box, 100 below the middle, on at first). Its arrow shows only with a waypoint.
TomTom = { AddWaypoint = function() end }
local ev = CreateFrame("Frame"); ev:RegisterEvent("PLAYER_LOGIN")
ev:SetScript("OnEvent", function()
	local b = CreateFrame("Button", "TomTomBlock", UIParent); b:SetSize(100, 30); b:SetPoint("CENTER", UIParent, "CENTER", 0, -100)
	local bg = b:CreateTexture(nil, "BACKGROUND"); bg:SetAllPoints(b); bg:SetColorTexture(0, 0, 0, 0.4)
	for _, e in ipairs({ { "TOPLEFT", "TOPRIGHT", 0, 1.5 }, { "BOTTOMLEFT", "BOTTOMRIGHT", 0, 1.5 }, { "TOPLEFT", "BOTTOMLEFT", 1.5, 0 }, { "TOPRIGHT", "BOTTOMRIGHT", 1.5, 0 } }) do
		local l = b:CreateTexture(nil, "BORDER"); l:SetColorTexture(1, 0.8, 0, 0.8); l:SetPoint(e[1]); l:SetPoint(e[2]); if e[4] > 0 then l:SetHeight(e[4]) else l:SetWidth(e[3]) end
	end
	local t = b:CreateFontString(nil, "OVERLAY", "GameFontNormal"); t:SetPoint("CENTER")
	local p = C_Map.GetPlayerMapPosition(C_Map.GetBestMapForUnit("player"), "player"); t:SetText(("%.2f, %.2f"):format(p.x * 100, p.y * 100))
end)
