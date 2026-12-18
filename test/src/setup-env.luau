local consoleSpiesModule = require(script.Parent.test["console-spies"])
local consoleSpies, spyOnConsole = consoleSpiesModule.consoleSpies, consoleSpiesModule.spyOnConsole
local envTestUtils = require(script.Parent.test["env-utils"])

local jestGlobals = require(game:GetService("ReplicatedStorage").TS.rbxts_include.node_modules["@rbxts"]["jest-globals"].src)
local expect, afterEach, jest = jestGlobals.expect, jestGlobals.afterEach, jestGlobals.jest

expect.extend({
	toMatchMockCallsSnapshot = function(self, received, ...)
		if not jest.isMockFunction(received) then
			error("`toMatchMockCallsSnapshot` can only be used on mocked functions")
		end

		local calls = received.mock.calls
		received:mockClear()
		return expect.toMatchSnapshot(self, calls, ...)
	end,
})

local console = {
	print = jest.globalEnv.print,
	warn = jest.globalEnv.warn,
}

afterEach(function()
	for method in consoleSpies do
		local spy = consoleSpies[method]

		if #spy.mock.calls > 0 then
			local calls = spy.mock.calls
			spy:mockRestore()

			if not envTestUtils.silenceConsole then
				for _, args in calls do
					console[method](unpack(args))
				end
			end

			consoleSpies[method] = spyOnConsole(method)
		end
	end
end)
