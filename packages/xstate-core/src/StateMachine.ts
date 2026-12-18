import isDevelopment from "./utils/polyfill/isDevelopment";
import { assign } from "./actions";
import { createActor } from "./createActor";
import { createInitEvent } from "utils/event/createInitEvent";
import { createMachineSnapshot, getPersistedSnapshot, MachineSnapshot } from "./State";
import { StateNode } from "./StateNode";
import { resolveStateValue } from "utils/state/resolveStateValue";
import { macrostep } from "utils/state/macrostep";
import { resolveActionsAndContext } from "utils/state/resolveActionsAndContext";
import { microstep } from "utils/state/microstep";
import { transitionNode } from "utils/state/transitionNode";
import { getStateNodes } from "utils/state/getStateNodes";
import { getStateNodeByPath } from "utils/state/getStateNodeByPath";
import { getInitialStateNodes } from "utils/state/getInitialStateNodes";
import { isInFinalState } from "utils/state/isInFinalState";
import { isStateId } from "utils/state/isStateId";
import { getAllStateNodes } from "utils/state/getAllStateNodes";
import { AnyActorSystem } from "./createSystem";
import {
	type ActorLogic,
	type ActorScope,
	type AnyActorLogic,
	type AnyActorRef,
	type AnyActorScope,
	type AnyEventObject,
	type DoNotInfer,
	type Equals,
	type EventDescriptor,
	type EventObject,
	type HistoryValue,
	type InternalMachineImplementations,
	type MachineConfig,
	type MachineContext,
	type MachineImplementationsSimplified,
	type MetaObject,
	type ParameterizedObject,
	type ProvidedActor,
	type Snapshot,
	type SnapshotFrom,
	type StateMachineDefinition,
	type StateValue,
	type TransitionDefinition,
	type ResolvedStateMachineTypes,
	type StateSchema,
	type SnapshotStatus,
	type AnyObject,
	type LowInfer,
	ContextFactory,
	AnyFunction,
} from "./types";
import { toStatePath } from "utils/misc/toStatePath";
import { bind } from "utils/polyfill/bind";
import { Array, Error, Object, String } from "@rbxts/luau-polyfill";
import { __ACTOR_TYPE } from "constants";
import { resolveReferencedActor } from "utils/misc/resolveReferencedActor";
import { is } from "utils/polyfill/is";

const STATE_IDENTIFIER = "#";

export class StateMachine<
	TContext extends MachineContext,
	TEvent extends EventObject,
	TChildren extends Record<string, AnyActorRef | undefined>,
	TActor extends ProvidedActor,
	TAction extends ParameterizedObject,
	TGuard extends ParameterizedObject,
	TDelay extends string,
	TStateValue extends StateValue,
	TTag extends string,
	TInput,
	TOutput,
	TEmitted extends EventObject,
	TMeta extends MetaObject,
	TConfig extends StateSchema,
> implements ActorLogic<
	MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig>,
	TEvent,
	TInput,
	AnyActorSystem,
	TEmitted
> {
	/** The machine's own version. */
	public version?: string;

	public schemas: unknown;

	public implementations: MachineImplementationsSimplified<TContext, TEvent>;

	/** @internal */
	public __xstatenode = true as const;

	/** @internal */
	public idMap: Map<string, StateNode<TContext, TEvent>> = new Map();

	public root: StateNode<TContext, TEvent>;

	public id: string;

	public states: StateNode<TContext, TEvent>["states"];
	public events: Array<EventDescriptor<TEvent>>;

	constructor(
		/** The raw config used to create the machine. */
		public config: MachineConfig<
			TContext,
			TEvent,
			any,
			any,
			any,
			any,
			any,
			any,
			TOutput,
			any, // TEmitted
			any // TMeta
		> & {
			schemas?: unknown;
		},
		implementations?: MachineImplementationsSimplified<TContext, TEvent>,
	) {
		this.id = config.id || "(machine)";
		this.implementations = {
			actors: implementations?.actors ?? {},
			actions: implementations?.actions ?? {},
			delays: implementations?.delays ?? {},
			guards: implementations?.guards ?? {},
		};
		this.version = this.config.version;
		this.schemas = this.config.schemas;

		this.transition = bind(true, this["transition" as never], this);
		this.getInitialSnapshot = bind(true, this["getInitialSnapshot" as never], this);
		this.getPersistedSnapshot = bind(true, this["getPersistedSnapshot" as never], this);
		this.restoreSnapshot = bind(true, this["restoreSnapshot" as never], this);
		this.start = bind(true, this["start" as never], this);

		this.root = new StateNode(config, {
			_key: this.id,
			_machine: this as never,
		});

		this.root._initialize();

		this.states = this.root.states; // TODO: remove!
		this.events = this.root.getEvents();

		if (
			isDevelopment &&
			!("output" in this.root) &&
			Object.values(this.states).some((state) => state.type === "final" && "output" in state)
		) {
			warn(
				"Missing `machine.output` declaration (top-level final state with output detected)",
			);
		}
	}

	/**
	 * Clones this state machine with the provided implementations.
	 *
	 * @param implementations - Options (`actions`, `guards`, `actors`, `delays`) to recursively
	 *   merge with the existing options.
	 * @returns A new `StateMachine` instance with the provided implementations.
	 */
	public provide(
		implementations: InternalMachineImplementations<
			ResolvedStateMachineTypes<
				TContext,
				DoNotInfer<TEvent>,
				TActor,
				TAction,
				TGuard,
				TDelay,
				TTag,
				TEmitted
			>
		>,
	): StateMachine<
		TContext,
		TEvent,
		TChildren,
		TActor,
		TAction,
		TGuard,
		TDelay,
		TStateValue,
		TTag,
		TInput,
		TOutput,
		TEmitted,
		TMeta,
		TConfig
	> {
		const { actions, guards, actors, delays } = this.implementations;

		return new StateMachine(this.config, {
			actions: { ...actions, ...implementations.actions },
			guards: { ...guards, ...implementations.guards },
			actors: { ...actors, ...implementations.actors },
			delays: { ...delays, ...implementations.delays },
		});
	}

	public resolveState(
		config: {
			value: StateValue;
			context?: TContext;
			historyValue?: HistoryValue<TContext, TEvent>;
			status?: SnapshotStatus;
			output?: TOutput;
			error?: unknown;
		} & (Equals<TContext, MachineContext> extends false ? { context: unknown } : {}),
	): MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig> {
		const resolvedStateValue = resolveStateValue(this.root, config.value);
		const nodeSet = getAllStateNodes(getStateNodes(this.root, resolvedStateValue));

		return createMachineSnapshot(
			{
				_nodes: [...nodeSet],
				context: config.context || ({} as TContext),
				children: {},
				status: isInFinalState(nodeSet, this.root) ? "done" : config.status || "active",
				output: config.output,
				error: config.error,
				historyValue: config.historyValue,
			},
			this,
		) as MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>;
	}

	/**
	 * Determines the next snapshot given the current `snapshot` and received `event`. Calculates a
	 * full macrostep from all microsteps.
	 *
	 * @param snapshot - The current snapshot.
	 * @param event - The received event.
	 */
	public transition(
		snapshot: MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>,
		event: TEvent,
		actorScope: ActorScope<typeof snapshot, TEvent, AnyActorSystem, TEmitted>,
	): MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig> {
		return macrostep(snapshot, event, actorScope, []).snapshot as typeof snapshot;
	}

	/**
	 * Determines the next state given the current `state` and `event`. Calculates a microstep.
	 *
	 * @param state - The current state.
	 * @param event - The received event.
	 */
	public microstep(
		snapshot: MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>,
		event: TEvent,
		actorScope: AnyActorScope,
	): Array<
		MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig>
	> {
		return macrostep(snapshot, event, actorScope, []).microstates;
	}

	public getTransitionData(
		snapshot: MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>,
		event: TEvent,
	): Array<TransitionDefinition<TContext, TEvent>> {
		return transitionNode(this.root, snapshot.value, snapshot, event) || [];
	}

	/**
	 * The initial state _before_ evaluating any microsteps. This "pre-initial" state is provided to
	 * initial actions executed in the initial state.
	 */
	private getPreInitialState(
		actorScope: AnyActorScope,
		initEvent: any,
		internalQueue: AnyEventObject[],
	): MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig> {
		const { context } = this.config;
		const isContextFn = !(typeIs(context, "table") && !("_isMockFunction" in context));

		const preInitial = createMachineSnapshot(
			{
				context: (!isContextFn && context ? context : ({} as TContext)) as never,
				_nodes: [this.root],
				children: {},
				status: "active",
			},
			this,
		);

		if (isContextFn && context) {
			const assignment = (object: AnyObject) =>
				(context as never as AnyFunction)({
					spawn: object.spawn,
					input: (object.event as AnyObject).input,
					self: object.self,
				} as never);
			return resolveActionsAndContext(
				preInitial,
				initEvent,
				actorScope,
				[assign(assignment)],
				internalQueue,
				undefined,
			) as SnapshotFrom<this>;
		}

		return preInitial as SnapshotFrom<this>;
	}

	/** Returns the initial `State` instance, with reference to `self` as an `ActorRef`. */
	public getInitialSnapshot(
		actorScope: ActorScope<
			MachineSnapshot<
				TContext,
				TEvent,
				TChildren,
				TStateValue,
				TTag,
				TOutput,
				TMeta,
				TConfig
			>,
			TEvent,
			AnyActorSystem,
			TEmitted
		>,
		input?: TInput,
	): MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig> {
		const initEvent = createInitEvent(input) as unknown as TEvent; // TODO: fix;
		const internalQueue: AnyEventObject[] = [];
		const preInitialState = this.getPreInitialState(actorScope, initEvent, internalQueue);
		const nextState = microstep(
			[
				{
					target: [...getInitialStateNodes(this.root)],
					source: this.root,
					reenter: true,
					actions: [],
					eventType: undefined as never,
					toJSON: undefined as never, // TODO: fix
				},
			],
			preInitialState,
			actorScope,
			initEvent,
			true,
			internalQueue,
		);

		const { snapshot: macroState } = macrostep(
			nextState,
			initEvent as EventObject,
			actorScope,
			internalQueue,
		);

		return macroState as SnapshotFrom<this>;
	}

	public start(
		snapshot: MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>,
	): void {
		Object.values(snapshot.children as Record<string, AnyActorRef>).forEach((child) => {
			if ((child.getSnapshot() as AnyObject).status === "active") {
				child.start();
			}
		});
	}

	public getStateNodeById(stateId: string): StateNode<TContext, TEvent> {
		const fullPath = toStatePath(stateId);
		const relativePath = Array.slice(fullPath, 1 + 1);
		const resolvedStateId = isStateId(fullPath[0])
			? String.slice(fullPath[0], STATE_IDENTIFIER.size() + 1)
			: fullPath[0];

		const stateNode = this.idMap.get(resolvedStateId);
		if (!stateNode) {
			throw new Error(
				`Child state node '#${resolvedStateId}' does not exist on machine '${this.id}'`,
			);
		}
		return getStateNodeByPath(stateNode, relativePath);
	}

	public getDefinition(): StateMachineDefinition<TContext, TEvent> {
		return this.root.getDefinition();
	}

	public toJSON() {
		return this.getDefinition();
	}

	public getPersistedSnapshot(
		snapshot: MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>,
		options?: unknown,
	) {
		return getPersistedSnapshot(snapshot, options);
	}

	public restoreSnapshot(
		snapshot: Snapshot<unknown>,
		_actorScope: ActorScope<
			MachineSnapshot<
				TContext,
				TEvent,
				TChildren,
				TStateValue,
				TTag,
				TOutput,
				TMeta,
				TConfig
			>,
			TEvent,
			AnyActorSystem,
			TEmitted
		>,
	): MachineSnapshot<TContext, TEvent, TChildren, TStateValue, TTag, TOutput, TMeta, TConfig> {
		const children: Record<string, AnyActorRef> = {};
		const snapshotChildren: Record<
			string,
			{
				src: string | AnyActorLogic;
				snapshot: Snapshot<unknown>;
				syncSnapshot?: boolean;
				systemId?: string;
			}
		> = snapshot["children" as never];

		Object.keys(snapshotChildren).forEach((actorId) => {
			const actorData = snapshotChildren[actorId];
			const childState = actorData.snapshot;
			const src = actorData.src;

			const logic = typeIs(src, "string") ? resolveReferencedActor(this, src) : src;

			if (!logic) {
				return;
			}

			const actorRef = createActor(logic as AnyActorLogic, {
				id: actorId,
				parent: _actorScope.self,
				syncSnapshot: actorData.syncSnapshot,
				snapshot: childState,
				src,
				systemId: actorData.systemId,
			});

			children[actorId] = actorRef;
		});

		function resolveHistoryReferencedState(
			root: StateNode<TContext, TEvent>,
			referenced: { id: string } | StateNode<TContext, TEvent>,
		): StateNode<TContext, TEvent> | undefined {
			if (referenced instanceof StateNode) {
				return referenced;
			}
			try {
				return root.machine.getStateNodeById(referenced.id);
			} catch {
				if (isDevelopment) {
					warn(`Could not resolve StateNode for id: ${referenced.id}`);
				}
				return undefined;
			}
		}

		function reviveHistoryValue(
			root: StateNode<TContext, TEvent>,
			historyValue: Record<string, ({ id: string } | StateNode<TContext, TEvent>)[]>,
		): HistoryValue<TContext, TEvent> {
			if (!historyValue || !typeIs(historyValue, "table")) {
				return {};
			}
			const revived: HistoryValue<TContext, TEvent> = {};
			for (const [key] of pairs(historyValue)) {
				const arr = historyValue[key];

				for (const item of arr) {
					const resolved = resolveHistoryReferencedState(root, item);

					if (!resolved) {
						continue;
					}

					revived[key] ??= [];
					revived[key].push(resolved);
				}
			}
			return revived;
		}

		const revivedHistoryValue = reviveHistoryValue(
			this.root,
			(snapshot as AnyObject).historyValue as any,
		);

		const restoredSnapshot = createMachineSnapshot(
			{
				...(snapshot as object),
				children,
				_nodes: [...getAllStateNodes(getStateNodes(this.root, snapshot["value" as never]))],
				historyValue: revivedHistoryValue,
			} as never,
			this,
		) as MachineSnapshot<
			TContext,
			TEvent,
			TChildren,
			TStateValue,
			TTag,
			TOutput,
			TMeta,
			TConfig
		>;

		const seen = new Set();

		function reviveContext(
			contextPart: Record<string, unknown>,
			children: Record<string, AnyActorRef>,
		) {
			if (seen.has(contextPart)) {
				return;
			}
			seen.add(contextPart);
			for (const [key, value] of pairs(contextPart)) {
				if (value && typeIs(value, "table")) {
					if ("xstate$$type" in value && value.xstate$$type === __ACTOR_TYPE) {
						contextPart[key] = children[value["id" as never]];
						continue;
					}
					reviveContext(value as typeof contextPart, children);
				}
			}
		}

		reviveContext(restoredSnapshot.context, children);

		return restoredSnapshot;
	}
}
