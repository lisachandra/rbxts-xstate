import { jest } from "@rbxts/jest-globals";

type ConsoleMethod = "warn" | "print";

export function spyOnConsole(method: ConsoleMethod) {
	return jest.spyOn(jest.globalEnv, method).mockImplementation(() => undefined);
}

export const consoleSpies = {
	print: spyOnConsole("print"),
	warn: spyOnConsole("warn"),
};
