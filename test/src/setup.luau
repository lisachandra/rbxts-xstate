-- Clear roblox-ts runtime registrations left behind by the previous spec file.
--
-- The runner gives each spec a fresh module registry, so its RuntimeLib is a new
-- instance while `_G` still maps already-imported modules to the previous one.
-- RuntimeLib refuses to hand a module to a second runtime ("Invalid module
-- access! Do you have multiple TS runtimes trying to import this?"), so clear
-- the stale map before each file and let the fresh runtime rebuild it.
for key, value in pairs(_G) do
	if
		type(value) == "table"
		and type(value.import) == "function"
		and type(value.getModule) == "function"
	then
		_G[key] = nil
	end
end

_G.NOCOLOR = true
_G.__TEST__ = true
_G.__DEV__ = true
_G.__ROACT_17_MOCK_SCHEDULER__ = true

return true
