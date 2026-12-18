return {
	testMatch = { "**/*.spec" },
	testPathIgnorePatterns = { "/node_modules/", "/dist/", "/out/", "graph/" },
	mockDataModel = false,
	clearMocks = true,
	testTimeout = 300000,
	displayName = "xstate-core",
}
