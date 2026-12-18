/* oxlint-disable typescript-js/naming-convention, typescript/no-unsafe-type-assertion, unused-imports/no-unused-vars -- Oxlint config file */
import {
	GLOB_EXCLUDE,
	GLOB_MARKDOWN,
	GLOB_MARKDOWN_CODE,
	GLOB_SRC,
	GLOB_TESTS,
	GLOB_TS,
	GLOB_TSX,
	GLOB_YAML,
} from "@isentinel/eslint-config";
import type { Rules } from "@isentinel/eslint-config";
import { isentinel } from "@isentinel/eslint-config/oxlint";

import type { Linter } from "eslint";

// Mutable DummyRule tuple: `as const` is rejected by type-check (TS2322).
const noRestrictedSyntaxRule: ["error", ...Array<{ message: string; selector: string }>] = [
	"error",
	{
		message:
			"Use 'iterate' utility instead of 'pairs'. It enforces use of generalized iteration in Luau.\nIf you're working with mixed tables, refactor your code.",
		selector: "CallExpression[callee.name=/i?pairs/]",
	},
	{
		message: "Use 'delete' keyword instead of setting to 'undefined'.",
		selector:
			"ExpressionStatement[expression.type='AssignmentExpression'][expression.left.type='MemberExpression'][expression.right.type='Identifier'][expression.right.name='undefined']",
	},
	{
		message: "All function return tuples should have labels.",
		selector:
			"FunctionDeclaration > TSTypeAnnotation > TSTupleType > :not(TSNamedTupleMember):not(:has(TSNamedTupleMember))",
	},
	{
		message: "Use `for (const index of $range(...))`.",
		selector: "ForStatement",
	},
	{
		message:
			"Use 'includes' instead of '.find()[0] !== undefined' or '.find()[0] === undefined' patterns.",
		selector:
			"BinaryExpression:matches([operator='!=='], [operator='===']):has(Identifier[name='undefined']):has(:matches(CallExpression[callee.property.name='find'], ElementAccessExpression > CallExpression[callee.property.name='find']))",
	},
];

type ExtractRuleEntry<T> =
	T extends Linter.RuleEntry<infer _U> ? Extract<T, [unknown, ...Array<unknown>]>[1] : never;
type TSNamingConvention = ExtractRuleEntry<Rules["ts/naming-convention"]>;
type SelectorNamingConventionMap = {
	[K in Extract<Extract<TSNamingConvention, { selector: string }>["selector"], string>]: Array<
		Omit<Extract<TSNamingConvention, { selector: K }>, "selector">
	>;
};

const defaultNamingConvention = {
	default: [
		{ format: ["camelCase", "PascalCase"], modifiers: ["exported"] },
		{ format: ["camelCase"], leadingUnderscore: "allowSingleOrDouble" },
	],
	enumMember: [{ format: ["PascalCase"] }],
	function: [{ format: ["camelCase", "PascalCase"] }],
	import: [{ format: ["camelCase", "PascalCase"] }],
	interface: [
		{
			custom: { match: false, regex: "^I[A-Z]" },
			format: ["PascalCase"],
		},
	],
	memberLike: [{ format: null }],
	parameterProperty: [{ format: ["camelCase", "PascalCase"] }],
	property: [{ format: null }],
	typeLike: [{ format: ["PascalCase", "camelCase", "UPPER_CASE"] }],
	typeParameter: [{ format: ["PascalCase", "camelCase", "UPPER_CASE"] }],
	typeProperty: [{ format: null }],
	variableLike: [
		{
			format: ["PascalCase", "camelCase", "UPPER_CASE"],
			leadingUnderscore: "allowSingleOrDouble",
		},
	],
} satisfies Partial<SelectorNamingConventionMap>;

function transformNamingConventionMap(
	namingConventionMap: Partial<SelectorNamingConventionMap>,
): Rules["ts/naming-convention"] {
	const transformedRules: Array<TSNamingConvention> = [];
	for (const [selector, rules] of Object.entries(namingConventionMap) as Array<
		[keyof SelectorNamingConventionMap, undefined | Array<Record<string, unknown>>]
	>) {
		if (rules === undefined) {
			continue;
		}

		for (const rule of rules) {
			transformedRules.push({ selector: [selector], ...rule } as TSNamingConvention);
		}
	}

	return ["warn", ...transformedRules] as unknown as Rules["ts/naming-convention"];
}

// Kept referenced so the FIXME below can be re-enabled without restoring dead code.
void defaultNamingConvention;
void transformNamingConventionMap;

export default isentinel(
	{
		ignores: (originals) => [
			...originals,
			...GLOB_EXCLUDE,
			GLOB_MARKDOWN_CODE,
			".husky/install.mjs",
			"scripts/**",
			".agents/**",
			".diracrules/**",
			"**/out/**",
			"**/coverage/**",
			"**/.jest-roblox/**",
			".workspace-links/**",
			"**/pnpm-lock.yaml",
		],
		jsPlugins: [
			{
				name: "typescript-js",
				specifier: "@typescript-eslint/eslint-plugin",
			},
		],
		name: "project/options",
		options: {
			typeAware: true,
		},
		react: true,
		roblox: true,
		rules: {
			"arrow-style/arrow-return-style": "off",
			"comment-length/limit-multi-line-comments": "off",
			"comment-length/limit-single-line-comments": "off",
			"eslint-js/id-length": "off",
			"eslint-js/no-restricted-syntax": noRestrictedSyntaxRule,
			"eslint/max-lines": "off",
			"eslint/max-lines-per-function": "off",
			"eslint/no-empty-pattern": "off",
			"typescript/no-floating-promises": "off",
			"typescript/no-unused-expressions": "off",
			"eslint/no-console": "off",
			"jsdoc/convert-to-jsdoc-comments": "off",
			"no-inline-comments": "off",
			"perfectionist/sort-array-includes": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-classes": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-decorators": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-enums": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-exports": "warn",
			"perfectionist/sort-heritage-clauses": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-imports": [
				"warn",
				{
					customGroups: [
						{ elementNamePattern: "^react$", groupName: "react" },
						{ elementNamePattern: "^@", groupName: "scoped" },
					],
					groups: [
						"react",
						"scoped",
						["type-builtin", "type-external", "value-builtin", "value-external"],
						[
							"type-internal",
							"value-internal",
							"type-parent",
							"type-sibling",
							"type-index",
							"value-parent",
							"value-sibling",
							"value-index",
						],
						"unknown",
					],
					newlinesBetween: 1,
				},
			],
			"perfectionist/sort-interfaces": [
				"warn",
				{
					type: "natural",
					customGroups: [{ elementNamePattern: "^(?:type)$", groupName: "top" }],
					groups: ["top", "unknown"],
					ignoreCase: false,
					order: "asc",
					partitionByNewLine: true,
				},
			],
			"perfectionist/sort-intersection-types": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-jsx-props": [
				"warn",
				{
					type: "natural",
					customGroups: [
						{
							elementNamePattern: "^(?:key|children|ref|templateChildren)$",
							groupName: "react",
						},
					],
					groups: ["react", "unknown"],
					ignoreCase: false,
					order: "asc",
					partitionByNewLine: true,
				},
			],
			"perfectionist/sort-maps": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-modules": "off",
			"perfectionist/sort-named-exports": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-named-imports": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-object-types": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			"perfectionist/sort-objects": [
				"warn",
				{
					type: "natural",
					customGroups: [{ elementNamePattern: "^(?:type)$", groupName: "top" }],
					groups: ["top", "unknown"],
					ignoreCase: false,
					order: "asc",
					partitionByNewLine: true,
				},
			],
			"perfectionist/sort-sets": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-switch-case": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-union-types": [
				"warn",
				{ type: "line-length", ignoreCase: false, order: "asc" },
			],
			"perfectionist/sort-variable-declarations": [
				"warn",
				{ type: "natural", ignoreCase: false, order: "asc", partitionByNewLine: true },
			],
			// Mean of previously flagged non-sandcastle functions was ~24.14; keep outliers for source refactors.
			"sonar/cognitive-complexity": ["warn", 24],
			"sonar/no-commented-code": "warn",
			"sonar/no-dead-store": "warn",
			"sonar/no-duplicate-string": "off",
			"sonar/no-empty-collection": "off",
			"sonar/no-nested-conditional": "off",
			"style/multiline-comment-style": ["warn", "starred-block"],
			"style/spaced-comment": ["warn", "always", { exceptions: ["!native", "!optimize 2"] }],
			"unicorn/filename-case": ["error", { case: "camelCase" }],
			"unicorn/no-immediate-mutation": "off",
			"unicorn/no-keyword-prefix": "off",
			"unicorn/no-useless-undefined": "off",
		},
		test: {
			jest: true,
		},
		typescript: {
			tsconfigPath: "./tsconfig.json",
		},
	},
	// Global overrides to disable rules not in original config
	{
		files: [GLOB_TS, GLOB_TSX],
		name: "project/global-overrides",
		rules: {
			// FIXME: "typescript-js/naming-convention": transformNamingConventionMap(defaultNamingConvention),
			"better-max-params/better-max-params": "off",
			"eslint/max-lines": "off",
			"eslint/max-lines-per-function": "off",
			"eslint/no-console": "off",
			"eslint/no-empty-function": "off",
			"eslint/no-lone-blocks": "off",
			"eslint/prefer-const": "off",
			"flawless/arrow-return-style": "off",
			"flawless/max-lines-per-function": "off",
			"flawless/prefer-expect-assertions-count": "off",
			"flawless/prefer-parameter-destructuring": "off",
			"oxc/no-barrel-file": "off",
			"react-jsx/no-useless-fragment": "off",
			"roblox/no-any": "off",
			"roblox/no-unsupported-syntax": "off",
			"roblox/no-user-defined-lua-tuple": "off",
			"typescript/max-params": "off",
			"typescript/no-empty-function": "off",
			"typescript/no-magic-numbers": "off",
			"typescript/no-require-imports": "off",
			"typescript/triple-slash-reference": "off",
			"typescript/unbound-method": "off",
			"unicorn-js/name-replacements": "off",
			"unicorn-js/no-break-in-nested-loop": "off",
			"unicorn-js/no-declarations-before-early-exit": "off",
			"unicorn-js/no-negated-array-predicate": "off",
			"unicorn-js/no-unreadable-for-of-expression": "off",
			"unicorn-js/no-unreadable-new-expression": "off",
		},
	},
	/*
	 * Target overrides: keep the previous ESLint rule contract (rules not
	 * enabled in the port's pre-template config). The template's @isentinel
	 * preset enables a much wider rule set than this codebase has adopted.
	 */
	{
		files: [GLOB_TS, GLOB_TSX],
		name: "project/target-legacy-overrides",
		rules: {
			"antfu/top-level-function": "off",
			"de-morgan/no-negated-conjunction": "off",
			"eslint-js/no-undef-init": "off",
			"eslint/curly": "off",
			"eslint/max-depth": "off",
			"eslint/no-cond-assign": "off",
			"eslint/no-else-return": "off",
			"eslint/no-lonely-if": "off",
			"eslint/no-new": "off",
			"eslint/no-return-assign": "off",
			"eslint/no-self-compare": "off",
			"eslint/no-unmodified-loop-condition": "off",
			"eslint/no-unneeded-ternary": "off",
			"eslint/no-unsafe-optional-chaining": "off",
			"eslint/no-useless-catch": "off",
			"eslint/no-useless-computed-key": "off",
			"eslint/no-useless-rename": "off",
			"eslint/no-useless-return": "off",
			"eslint/object-shorthand": "off",
			"eslint/prefer-template": "off",
			"flawless/no-shared-mocks": "off",
			"flawless/prefer-destructuring-assignment": "off",
			"flawless/react-namespace": "off",
			"import/consistent-type-specifier-style": "off",
			"import/default": "off",
			"import/first": "off",
			"import/newline-after-import": "off",
			"import/no-nodejs-modules": "off",
			"jest-js/consistent-test-it": "off",
			"jest-js/expect-expect": "off",
			"jest-js/no-alias-methods": "off",
			"jest-js/no-identical-title": "off",
			"jest-js/prefer-expect-assertions": "off",
			"jest-js/prefer-to-be": "off",
			"jest-js/prefer-to-have-been-called": "off",
			"jest-js/prefer-to-have-been-called-times": "off",
			"jest-js/require-top-level-describe": "off",
			"jest-js/valid-title": "off",
			"oxc/branches-sharing-code": "off",
			"oxc/missing-throw": "off",
			"oxc/no-map-spread": "off",
			"perfectionist/sort-array-includes": "off",
			"perfectionist/sort-classes": "off",
			"perfectionist/sort-decorators": "off",
			"perfectionist/sort-enums": "off",
			"perfectionist/sort-exports": "off",
			"perfectionist/sort-heritage-clauses": "off",
			"perfectionist/sort-imports": "off",
			"perfectionist/sort-interfaces": "off",
			"perfectionist/sort-intersection-types": "off",
			"perfectionist/sort-jsx-props": "off",
			"perfectionist/sort-maps": "off",
			"perfectionist/sort-named-exports": "off",
			"perfectionist/sort-named-imports": "off",
			"perfectionist/sort-object-types": "off",
			"perfectionist/sort-objects": "off",
			"perfectionist/sort-sets": "off",
			"perfectionist/sort-switch-case": "off",
			"perfectionist/sort-union-types": "off",
			"perfectionist/sort-variable-declarations": "off",
			"promise/catch-or-return": "off",
			"react-naming-convention/ref-name": "off",
			"react-perf/jsx-no-new-function-as-prop": "off",
			"react-perf/jsx-no-new-object-as-prop": "off",
			"react-x/globals": "off",
			"react-x/no-unstable-default-props": "off",
			"react-x/rules-of-hooks": "off",
			"react-x/set-state-in-render": "off",
			"react-x/static-components": "off",
			"react-x/use-state": "off",
			"small-rules/array-type-generic": "off",
			"small-rules/no-commented-code": "off",
			"small-rules/no-loop-iterable-mutation": "off",
			"small-rules/no-recursive": "off",
			"small-rules/no-trivial-assertions": "off",
			"small-rules/prefer-early-return": "off",
			"small-rules/prefer-singular-enums": "off",
			"small-rules/require-async-suffix": "off",
			"sonar/constructor-for-side-effects": "off",
			"sonar/destructuring-assignment-syntax": "off",
			"sonar/no-collapsible-if": "off",
			"sonar/no-identical-functions": "off",
			"sonar/no-nested-incdec": "off",
			"sonar/no-redundant-jump": "off",
			"sonar/no-unthrown-error": "off",
			"sonar/no-unused-collection": "off",
			"sonar/no-useless-catch": "off",
			"sonar/prefer-promise-shorthand": "off",
			"sonar/use-type-alias": "off",
			"style/jsx-self-closing-comp": "off",
			"style/lines-between-class-members": "off",
			"style/padding-line-between-statements": "off",
			"style/quotes": "off",
			"typescript/array-type": "off",
			"typescript/ban-ts-comment": "off",
			"typescript/consistent-generic-constructors": "off",
			"typescript/consistent-indexed-object-style": "off",
			"typescript/consistent-type-definitions": "off",
			"typescript/consistent-type-exports": "off",
			"typescript/consistent-type-imports": "off",
			"typescript/dot-notation": "off",
			"typescript/explicit-function-return-type": "off",
			"typescript/explicit-member-accessibility": "off",
			"typescript/no-confusing-void-expression": "off",
			"typescript/no-deprecated": "off",
			"typescript/no-extraneous-class": "off",
			"typescript/no-import-type-side-effects": "off",
			"typescript/no-inferrable-types": "off",
			"typescript/no-non-null-assertion": "off",
			"typescript/no-redundant-type-constituents": "off",
			"typescript/no-unnecessary-condition": "off",
			"typescript/no-unnecessary-template-expression": "off",
			"typescript/no-unnecessary-type-arguments": "off",
			"typescript/no-unnecessary-type-assertion": "off",
			"typescript/no-unnecessary-type-parameters": "off",
			"typescript/no-unsafe-argument": "off",
			"typescript/no-unsafe-assignment": "off",
			"typescript/no-unsafe-call": "off",
			"typescript/no-unsafe-member-access": "off",
			"typescript/no-unsafe-return": "off",
			"typescript/no-unsafe-type-assertion": "off",
			"typescript/no-useless-default-assignment": "off",
			"typescript/non-nullable-type-assertion-style": "off",
			"typescript/only-throw-error": "off",
			"typescript/prefer-function-type": "off",
			"typescript/prefer-nullish-coalescing": "off",
			"typescript/prefer-optional-chain": "off",
			"typescript/prefer-readonly": "off",
			"typescript/prefer-reduce-type-parameter": "off",
			"typescript/promise-function-async": "off",
			"typescript/restrict-template-expressions": "off",
			"typescript/strict-boolean-expressions": "off",
			"typescript/strict-void-return": "off",
			"typescript/use-unknown-in-catch-callback-variable": "off",
			"unicorn-js/no-duplicate-loops": "off",
			"unicorn-js/no-lonely-if": "off",
			"unicorn-js/no-return-array-push": "off",
			"unicorn-js/no-unsafe-property-key": "off",
			"unicorn-js/no-unused-properties": "off",
			"unicorn-js/no-useless-recursion": "off",
			"unicorn-js/operator-assignment": "off",
			"unicorn-js/prefer-continue": "off",
			"unicorn-js/prefer-hoisting-branch-code": "off",
			"unicorn-js/prefer-simple-condition-first": "off",
			"unicorn-js/prefer-simplified-conditions": "off",
			"unicorn-js/prefer-then-catch": "off",
			"unicorn/catch-error-name": "off",
			"unicorn/consistent-function-scoping": "off",
			"unicorn/filename-case": "off",
			"unicorn/no-array-for-each": "off",
			"unicorn/no-static-only-class": "off",
			"unicorn/no-unreadable-array-destructuring": "off",
			"unicorn/prefer-logical-operator-over-ternary": "off",
			"unicorn/prefer-optional-catch-binding": "off",
			"unicorn/prefer-ternary": "off",
			"unicorn/switch-case-braces": "off",
			"unused-imports/no-unused-imports": "off",
			"unused-imports/no-unused-vars": "off",
			"typescript/no-empty-object-type": [
				"error",
				{
					allowInterfaces: "with-single-extends",
					allowObjectTypes: "always",
				},
			],
		},
	},
	// Test file overrides
	{
		files: GLOB_TESTS,
		name: "project/test-react-overrides",
		rules: {
			"eslint/max-lines-per-function": "off",
			"id-length": "off",
			"jest-js/expect-expect": "off",
			"jest-js/max-expects": "off",
			"jest-js/no-conditional-expect": "off",
			"jest-js/no-conditional-in-test": "off",
			"jest-js/no-disabled-tests": "warn",
			"jest-js/no-duplicate-hooks": "off",
			"jest-js/no-hooks": "off",
			"jest-js/prefer-called-with": "off",
			"jest-js/prefer-ending-with-an-expect": "off",
			"jest-js/prefer-spy-on": "off",
			"jest-js/prefer-strict-equal": "off",
			"jest-js/require-hook": "off",
			"jest-js/unbound-method": "off",
			"max-classes-per-file": "off",
			"react-x/exhaustive-deps": "off",
			"react-x/immutability": "off",
		},
	},

	// Markdown/YAML overrides — disable rules that don't work on these file types
	{
		files: [GLOB_MARKDOWN, GLOB_YAML],
		name: "project/markdown-yaml-overrides",
		rules: {
			"perfectionist/sort-modules": "off",
			"unicorn/filename-case": "off",
			"unicorn/no-useless-undefined": "off",
		},
	},
	{
		files: [`!src/${GLOB_SRC}, ${GLOB_SRC}`],
		name: "project/non-roblox",
		rules: {
			"eslint-js/id-length": "off",
			"eslint-js/no-restricted-syntax": "off",
			"roblox/lua-truthiness": "off",
			"roblox/misleading-lua-tuple-checks": "off",
			"roblox/no-any": "off",
			"roblox/no-array-pairs": "off",
			"roblox/no-enum-merging": "off",
			"roblox/no-export-assignment-let": "off",
			"roblox/no-for-in": "off",
			"roblox/no-function-expression-name": "off",
			"roblox/no-get-set": "off",
			"roblox/no-implicit-self": "off",
			"roblox/no-invalid-identifier": "off",
			"roblox/no-namespace-merging": "off",
			"roblox/no-null": "off",
			"roblox/no-object-math": "off",
			"roblox/no-post-fix-new": "off",
			"roblox/no-preceding-spread-element": "off",
			"roblox/no-private-identifier": "off",
			"roblox/no-undeclared-scope": "off",
			"roblox/no-unsupported-syntax": "off",
			"roblox/no-user-defined-lua-tuple": "off",
			"roblox/no-value-typeof": "off",
			"roblox/prefer-get-players": "off",
			"roblox/prefer-task-library": "off",
			"roblox/size-method": "off",
		},
	},
);
