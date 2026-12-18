import { defineConfig } from "@isentinel/jest-roblox";

export default defineConfig({
	extends: "../jest.shared.ts",
	test: {
		projects: [
			{
				test: {
					displayName: { color: "magenta", name: "xstate-core" },
					include: [
						"src/shared/xstate-core/**/*.spec.ts",
						"src/shared/xstate-core/**/*.spec.tsx",
					],
					// Preserves the pre-sync Jest config (`!**/graph/*.spec`); graph specs are not green yet.
					exclude: [
						"src/shared/xstate-core/graph/**/*.spec.ts",
						"src/shared/xstate-core/graph/**/*.spec.tsx",
					],
					mockDataModel: false,
					outDir: "out/shared/xstate-core",
				},
			},
			{
				test: {
					displayName: { color: "cyan", name: "xstate-react" },
					include: [
						"src/shared/xstate-react/**/*.spec.ts",
						"src/shared/xstate-react/**/*.spec.tsx",
					],
					mockDataModel: false,
					outDir: "out/shared/xstate-react",
				},
			},
		],
		setupFiles: ["./out/setup.luau"],
		setupFilesAfterEnv: ["./out/setup-env.luau"],
	},
});
