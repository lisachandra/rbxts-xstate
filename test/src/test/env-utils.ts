import { setTimeout } from "@rbxts/luau-polyfill";

import { consoleSpies } from "./console-spies";

export const silenceConsole = true;

export function clearConsoleMocks() {
	for (const [, spy] of pairs(consoleSpies)) {
		spy.mockClear();
	}
}

export async function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, ms);
	});
}
