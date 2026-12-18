export function getModuleByTree(root: Instance, parts: Array<string>): ModuleScript {
	let current = root;
	for (const nextPart of parts) {
		current = current.WaitForChild(nextPart) as Instance;
	}

	return current as ModuleScript;
}
