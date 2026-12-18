import {
	describe,
	beforeEach,
	it,
	expect,
	afterAll,
	beforeAll,
	jest,
	test,
} from "@rbxts/jest-globals";
/*
 * import { EMPTY, interval, of } from "rxjs";
 * import { map } from "rxjs/operators";
 */
import { forwardTo, sendParent } from "@rbxts/xstate/out/actions";
import { assign } from "@rbxts/xstate/out/actions/assign";
import { raise } from "@rbxts/xstate/out/actions/raise";
import { sendTo } from "@rbxts/xstate/out/actions/send";
import { CallbackActorRef, fromCallback } from "@rbxts/xstate/out/actors/callback";
import { fromEventObservable, fromObservable } from "@rbxts/xstate/out/actors/observable";
import { PromiseActorLogic, PromiseActorRef, fromPromise } from "@rbxts/xstate/out/actors/promise";
import { fromTransition } from "@rbxts/xstate/out/actors/transition";
import {
	ActorLogic,
	ActorRef,
	ActorRefFrom,
	AnyActorRef,
	EventObject,
	Observer,
	Snapshot,
	Subscribable,
	createActor,
	createMachine,
	waitFor,
	stopChild,
	AnyObject,
} from "@rbxts/xstate";
import { setup } from "@rbxts/xstate/out/setup";
import { sleep } from "test/env-utils";
import { Error, Object, setTimeout } from "@rbxts/luau-polyfill";
import { EMPTY, interval, map, of } from "@rbxts/rx";

describe("spawning machines", () => {
	const context = {
		todoRefs: {} as Record<string, AnyActorRef>,
	};

	type TodoEvent =
		| {
				type: "ADD";
				id: number;
		  }
		| {
				type: "SET_COMPLETE";
				id: number;
		  }
		| {
				type: "TODO_COMPLETED";
		  };

	// Adaptation: https://github.com/p-org/P/wiki/PingPong-program
	type PingPongEvent = { type: "PING" } | { type: "PONG" } | { type: "SUCCESS" };

	const serverMachine = createMachine({
		types: {} as {
			events: PingPongEvent;
		},
		id: "server",
		initial: "waitPing",
		states: {
			waitPing: {
				on: {
					PING: "sendPong",
				},
			},
			sendPong: {
				entry: [sendParent({ type: "PONG" }), raise({ type: "SUCCESS" })],
				on: {
					SUCCESS: "waitPing",
				},
			},
		},
	});

	interface ClientContext {
		server?: ActorRef<Snapshot<unknown>, PingPongEvent>;
	}

	const clientMachine = createMachine({
		types: {} as { context: ClientContext; events: PingPongEvent },
		id: "client",
		initial: "init",
		context: {
			server: undefined,
		},
		states: {
			init: {
				entry: [
					assign({
						server: ({ spawn }) => spawn(serverMachine),
					}),
					raise({ type: "SUCCESS" }),
				],
				on: {
					SUCCESS: "sendPing",
				},
			},
			sendPing: {
				entry: [
					sendTo(({ context }) => context.server!, { type: "PING" }),
					raise({ type: "SUCCESS" }),
				],
				on: {
					SUCCESS: "waitPong",
				},
			},
			waitPong: {
				on: {
					PONG: "complete",
				},
			},
			complete: {
				type: "final",
			},
		},
	});

	it("should spawn machines", (_, done) => {
		const todoMachine = createMachine({
			id: "todo",
			initial: "incomplete",
			states: {
				incomplete: {
					on: { SET_COMPLETE: "complete" },
				},
				complete: {
					entry: sendParent({ type: "TODO_COMPLETED" }),
				},
			},
		});

		const todosMachine = createMachine({
			types: {} as {
				context: typeof context;
				events: TodoEvent;
			},
			id: "todos",
			context,
			initial: "active",
			states: {
				active: {
					on: {
						TODO_COMPLETED: "success",
					},
				},
				success: {
					type: "final",
				},
			},
			on: {
				ADD: {
					actions: assign({
						todoRefs: ({ context, event, spawn }) => ({
							...context.todoRefs,
							[event.id]: spawn(todoMachine),
						}),
					}),
				},
				SET_COMPLETE: {
					actions: sendTo(
						({ context, event }) => {
							return context.todoRefs[event.id];
						},
						{ type: "SET_COMPLETE" },
					),
				},
			},
		});
		const service = createActor(todosMachine);
		service.subscribe({
			complete: () => {
				done();
			},
		});
		service.start();

		service.send({ type: "ADD", id: 42 });
		service.send({ type: "SET_COMPLETE", id: 42 });
	});

	it("should spawn referenced machines", () => {
		const childMachine = createMachine({
			entry: sendParent({ type: "DONE" }),
		});

		const parentMachine = createMachine(
			{
				context: {
					ref: undefined! as AnyActorRef,
				},
				initial: "waiting",
				states: {
					waiting: {
						entry: assign({
							ref: ({ spawn }) => spawn("child"),
						}),
						on: {
							DONE: "success",
						},
					},
					success: {
						type: "final",
					},
				},
			},
			{
				actors: {
					child: childMachine,
				},
			},
		);

		const actor = createActor(parentMachine);
		actor.start();

		expect(actor.getSnapshot().value).toBe("success");
	});

	it("should allow bidirectional communication between parent/child actors", (_, done) => {
		const actor = createActor(clientMachine);
		actor.subscribe({
			complete: () => {
				done();
			},
		});
		actor.start();
	});
});

const aaa = "dadasda";

describe("spawning promises", () => {
	it("should be able to spawn a promise", (_, done) => {
		const promiseMachine = createMachine({
			types: {} as {
				context: { promiseRef?: PromiseActorRef<string> };
			},
			id: "promise",
			initial: "idle",
			context: {
				promiseRef: undefined,
			},
			states: {
				idle: {
					entry: assign({
						promiseRef: ({ spawn }) => {
							const ref = spawn(
								fromPromise(
									() =>
										new Promise<string>((res) => {
											res("response");
										}),
								),
								{ id: "my-promise" },
							);

							return ref;
						},
					}),
					on: {
						"xstate.done.actor.my-promise": {
							target: "success",
							guard: ({ event }) =>
								(event as never as AnyObject).output === "response",
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const promiseService = createActor(promiseMachine);
		promiseService.subscribe({
			complete: () => {
				done();
			},
		});

		promiseService.start();
	});

	it("should be able to spawn a referenced promise", (_, done) => {
		const promiseMachine = setup({
			actors: {
				somePromise: fromPromise(() => Promise.resolve("response")),
			},
		}).createMachine({
			types: {} as {
				context: { promiseRef?: PromiseActorRef<string> };
			},
			id: "promise",
			initial: "idle",
			context: {
				promiseRef: undefined,
			},
			states: {
				idle: {
					entry: assign({
						promiseRef: ({ spawn }) => spawn("somePromise", { id: "my-promise" }),
					}),
					on: {
						"xstate.done.actor.my-promise": {
							target: "success",
							guard: ({ event }) =>
								(event as never as AnyObject).output === "response",
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const promiseService = createActor(promiseMachine);
		promiseService.subscribe({
			complete: () => {
				done();
			},
		});

		promiseService.start();
	});
});

describe("spawning callbacks", () => {
	it("should be able to spawn an actor from a callback", (_, done) => {
		const callbackMachine = createMachine({
			types: {} as {
				context: {
					callbackRef?: CallbackActorRef<{ type: "START" }>;
				};
			},
			id: "callback",
			initial: "idle",
			context: {
				callbackRef: undefined,
			},
			states: {
				idle: {
					entry: assign({
						callbackRef: ({ spawn }) =>
							spawn(
								fromCallback<{ type: "START" }>(({ sendBack, receive }) => {
									receive((event) => {
										if (event.type === "START") {
											setTimeout(() => {
												sendBack({ type: "SEND_BACK" });
											}, 10);
										}
									});
								}),
							),
					}),
					on: {
						START_CB: {
							actions: sendTo(({ context }) => context.callbackRef!, {
								type: "START",
							}),
						},
						SEND_BACK: "success",
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const callbackService = createActor(callbackMachine);
		callbackService.subscribe({
			complete: () => {
				done();
			},
		});

		callbackService.start();
		callbackService.send({ type: "START_CB" });
	});

	it("should not deliver events sent to the parent after the callback actor gets stopped", () => {
		const [spy] = jest.fn();

		let sendToParent: () => void;

		const machine = createMachine({
			initial: "a",
			states: {
				a: {
					invoke: {
						src: fromCallback(({ sendBack }) => {
							sendToParent = () =>
								sendBack({
									type: "FROM_CALLBACK",
								});
						}),
					},
					on: {
						NEXT: "b",
					},
				},
				b: {},
			},
			on: {
				FROM_CALLBACK: {
					actions: spy,
				},
			},
		});

		const actorRef = createActor(machine).start();
		actorRef.send({ type: "NEXT" });

		sendToParent!();

		expect(spy).never.toHaveBeenCalled();
	});
});

// TODO: RXJS
describe.skip("spawning observables", () => {
	it("should spawn an observable", (_, done) => {
		const observableLogic = fromObservable(() => interval(10));
		const observableMachine = createMachine({
			id: "observable",
			initial: "idle",
			context: {
				observableRef: undefined! as ActorRefFrom<typeof observableLogic>,
			},
			states: {
				idle: {
					entry: assign({
						observableRef: ({ spawn }) => {
							const ref = spawn(observableLogic, {
								id: "int",
								syncSnapshot: true,
							});

							return ref;
						},
					}),
					on: {
						"xstate.snapshot.int": {
							target: "success",
							guard: ({ event }) =>
								(event as never as { snapshot: { context: number } }).snapshot
									.context === 5,
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const observableService = createActor(observableMachine);
		observableService.subscribe({
			complete: () => {
				done();
			},
		});

		observableService.start();
	});

	it("should spawn a referenced observable", (_, done) => {
		const observableMachine = createMachine(
			{
				id: "observable",
				initial: "idle",
				context: {
					observableRef: undefined! as AnyActorRef,
				},
				states: {
					idle: {
						entry: assign({
							observableRef: ({ spawn }) =>
								spawn("interval", { id: "int", syncSnapshot: true }),
						}),
						on: {
							"xstate.snapshot.int": {
								target: "success",
								guard: ({ event }) =>
									(event as never as { snapshot: { context: number } }).snapshot
										.context === 5,
							},
						},
					},
					success: {
						type: "final",
					},
				},
			},
			{
				actors: {
					interval: fromObservable(() => interval(10)),
				},
			},
		);

		const observableService = createActor(observableMachine);
		observableService.subscribe({
			complete: () => {
				done();
			},
		});

		observableService.start();
	});

	it(`should read the latest snapshot of the event's origin while handling that event`, (_, done) => {
		const observableLogic = fromObservable(() => interval(10));
		const observableMachine = createMachine({
			id: "observable",
			initial: "idle",
			context: {
				observableRef: undefined! as ActorRefFrom<typeof observableLogic>,
			},
			states: {
				idle: {
					entry: assign({
						observableRef: ({ spawn }) => {
							const ref = spawn(observableLogic, {
								id: "int",
								syncSnapshot: true,
							});

							return ref;
						},
					}),
					on: {
						"xstate.snapshot.int": {
							target: "success",
							guard: ({ context, event }) => {
								return (
									(event.snapshot as AnyObject).context === 1 &&
									context.observableRef.getSnapshot().context === 1
								);
							},
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const observableService = createActor(observableMachine);
		observableService.subscribe({
			complete: () => {
				done();
			},
		});

		observableService.start();
	});

	it("should notify direct child listeners with final snapshot before it gets stopped", async () => {
		const intervalActor = fromObservable(() => interval(10));

		const parentMachine = createMachine(
			{
				types: {} as {
					actors: {
						src: "interval";
						id: "childActor";
						logic: typeof intervalActor;
					};
				},
				initial: "active",
				states: {
					active: {
						invoke: {
							id: "childActor",
							src: "interval",
							onSnapshot: {
								target: "success",
								guard: ({ event }) => {
									return event.snapshot.context === 3;
								},
							},
						},
					},
					success: {
						type: "final",
					},
				},
			},
			{
				actors: {
					interval: intervalActor,
				},
			},
		);

		const actorRef = createActor(parentMachine);
		actorRef.start();

		await waitFor(actorRef, (state) => state.matches("active"));

		const [spy] = jest.fn();

		actorRef.getSnapshot().children.childActor!.subscribe((data) => {
			spy(data.context);
		});

		await waitFor(actorRef, (state) => state.status !== "active");

		expect(spy).toHaveBeenCalledWith(3);
	});

	it("should not notify direct child listeners after it gets stopped", async () => {
		const intervalActor = fromObservable(() => interval(10));

		const parentMachine = createMachine(
			{
				types: {} as {
					actors: {
						src: "interval";
						id: "childActor";
						logic: typeof intervalActor;
					};
				},
				initial: "active",
				states: {
					active: {
						invoke: {
							id: "childActor",
							src: "interval",
							onSnapshot: {
								target: "success",
								guard: ({ event }) => {
									return event.snapshot.context === 3;
								},
							},
						},
					},
					success: {
						type: "final",
					},
				},
			},
			{
				actors: {
					interval: intervalActor,
				},
			},
		);

		const actorRef = createActor(parentMachine);
		actorRef.start();

		await waitFor(actorRef, (state) => state.matches("active"));

		const [spy] = jest.fn();

		actorRef.getSnapshot().children.childActor!.subscribe((data) => {
			spy(data);
		});

		await waitFor(actorRef, (state) => state.status !== "active");
		spy.mockClear();

		// wait for potential next event from the interval actor
		await sleep(15);

		expect(spy).never.toHaveBeenCalled();
	});
});

// TODO: RXJS
describe.skip("spawning event observables", () => {
	it("should spawn an event observable", (_, done) => {
		const eventObservableLogic = fromEventObservable(() =>
			interval(10).pipe(map((val) => ({ type: "COUNT", val }))),
		);
		const observableMachine = createMachine({
			id: "observable",
			initial: "idle",
			context: {
				observableRef: undefined! as ActorRefFrom<typeof eventObservableLogic>,
			},
			states: {
				idle: {
					entry: assign({
						observableRef: ({ spawn }) => {
							const ref = spawn(eventObservableLogic, { id: "int" });

							return ref;
						},
					}),
					on: {
						COUNT: {
							target: "success",
							guard: ({ event }) => (event as never as AnyObject).val === 5,
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const observableService = createActor(observableMachine);
		observableService.subscribe({
			complete: () => {
				done();
			},
		});

		observableService.start();
	});

	it("should spawn a referenced event observable", (_, done) => {
		const observableMachine = createMachine(
			{
				id: "observable",
				initial: "idle",
				context: {
					observableRef: undefined! as AnyActorRef,
				},
				states: {
					idle: {
						entry: assign({
							observableRef: ({ spawn }) => spawn("interval", { id: "int" }),
						}),
						on: {
							COUNT: {
								target: "success",
								guard: ({ event }) => (event as never as AnyObject).val === 5,
							},
						},
					},
					success: {
						type: "final",
					},
				},
			},
			{
				actors: {
					interval: fromEventObservable(() =>
						interval(10).pipe(map((val) => ({ type: "COUNT", val }))),
					),
				},
			},
		);

		const observableService = createActor(observableMachine);
		observableService.subscribe({
			complete: () => {
				done();
			},
		});

		observableService.start();
	});
});

describe("communicating with spawned actors", () => {
	it("should treat an interpreter as an actor", (_, done) => {
		const existingMachine = createMachine({
			types: {
				events: {} as {
					type: "ACTIVATE";
					origin: AnyActorRef;
				},
			},
			initial: "inactive",
			states: {
				inactive: {
					on: { ACTIVATE: "active" },
				},
				active: {
					entry: sendTo(({ event }) => event.origin, { type: "EXISTING.DONE" }),
				},
			},
		});

		const existingService = createActor(existingMachine).start();

		const parentMachine = createMachine({
			types: {} as {
				context: { existingRef?: typeof existingService };
			},
			initial: "pending",
			context: {
				existingRef: undefined,
			},
			states: {
				pending: {
					entry: assign({
						// No need to spawn an existing service:
						existingRef: existingService,
					}),
					on: {
						"EXISTING.DONE": "success",
					},
					after: {
						100: {
							actions: sendTo(
								({ context }) => context.existingRef!,
								({ self: itself }) => ({
									type: "ACTIVATE",
									origin: itself,
								}),
							),
						},
					},
				},
				success: {
					type: "final",
				},
			},
		});

		const parentService = createActor(parentMachine);
		parentService.subscribe({
			complete: () => {
				done();
			},
		});

		parentService.start();
	});
});

describe("actors", () => {
	it("should only spawn actors defined on initial state once", () => {
		let count = 0;

		const startMachine = createMachine({
			types: {} as { context: { items: number[]; refs: defined[] } },
			id: "start",
			initial: "start",
			context: {
				items: [0, 1, 2, 3],
				refs: [],
			},
			states: {
				start: {
					entry: assign({
						refs: ({ context, spawn }) => {
							count++;
							const c = context.items.map((item) =>
								spawn(fromPromise(() => new Promise((res) => res(item)))),
							);

							return c;
						},
					}),
				},
			},
		});

		const actor = createActor(startMachine);
		actor.subscribe(() => {
			expect(count).toEqual(1);
		});
		actor.start();
	});

	it("should spawn an actor in an initial state of a child that gets invoked in the initial state of a parent when the parent gets started", () => {
		let spawnCounter = 0;

		interface TestContext {
			promise?: ActorRefFrom<PromiseActorLogic<string>>;
		}

		const child = createMachine({
			types: {} as { context: TestContext },
			initial: "bar",
			context: {},
			states: {
				bar: {
					entry: assign({
						promise: ({ spawn }) => {
							return spawn(
								fromPromise(() => {
									spawnCounter++;
									return Promise.resolve("answer");
								}),
							);
						},
					}),
				},
			},
		});

		const parent = createMachine({
			initial: "foo",
			states: {
				foo: {
					invoke: {
						src: child,
						onDone: "end",
					},
				},
				end: { type: "final" },
			},
		});
		createActor(parent).start();

		expect(spawnCounter).toBe(1);
	});

	// https://github.com/statelyai/xstate/issues/2565
	it("should only spawn an initial actor once when it synchronously responds with an event", () => {
		let spawnCalled = 0;
		const anotherMachine = createMachine({
			initial: "hello",
			states: {
				hello: {
					entry: sendParent({ type: "ping" }),
				},
			},
		});

		const testMachine = createMachine({
			types: {} as { context: { ref?: ActorRefFrom<typeof anotherMachine> } },
			initial: "testing",
			context: ({ spawn }) => {
				spawnCalled++;

				// throw in case of an infinite loop
				expect(spawnCalled).toBe(1);

				return {
					ref: spawn(anotherMachine),
				};
			},
			states: {
				testing: {
					on: {
						ping: {
							target: "done",
						},
					},
				},
				done: {},
			},
		});

		const service = createActor(testMachine).start();

		expect(service.getSnapshot().value).toEqual("done");
	});

	it("should spawn null actors if not used within a service", () => {
		const nullActorMachine = createMachine({
			types: {} as { context: { ref?: PromiseActorRef<number> } },
			initial: "foo",
			context: { ref: undefined },
			states: {
				foo: {
					entry: assign({
						ref: ({ spawn }) => spawn(fromPromise(() => Promise.resolve(42))),
					}),
				},
			},
		});

		// expect(createActor(nullActorMachine).getSnapshot().context.ref!.id).toBe('null'); // TODO: identify null actors
		expect(
			createActor(nullActorMachine).getSnapshot().context.ref!["send" as never],
		).toBeDefined();
	});

	it("should stop multiple inline spawned actors that have no explicit ids", () => {
		const [cleanup1] = jest.fn();
		const [cleanup2] = jest.fn();

		const parent = createMachine({
			context: ({ spawn }) => ({
				ref1: spawn(fromCallback(() => cleanup1)),
				ref2: spawn(fromCallback(() => cleanup2)),
			}),
		});
		const actorRef = createActor(parent).start();

		expect(Object.keys(actorRef.getSnapshot().children)).toHaveLength(2);

		actorRef.stop();

		expect(cleanup1).toBeCalledTimes(1);
		expect(cleanup2).toBeCalledTimes(1);
	});

	it("should stop multiple referenced spawned actors that have no explicit ids", () => {
		const [cleanup1] = jest.fn();
		const [cleanup2] = jest.fn();

		const parent = createMachine(
			{
				context: ({ spawn }) => ({
					ref1: spawn("child1"),
					ref2: spawn("child2"),
				}),
			},
			{
				actors: {
					child1: fromCallback(() => cleanup1),
					child2: fromCallback(() => cleanup2),
				},
			},
		);
		const actorRef = createActor(parent).start();

		expect(Object.keys(actorRef.getSnapshot().children)).toHaveLength(2);

		actorRef.stop();

		expect(cleanup1).toBeCalledTimes(1);
		expect(cleanup2).toBeCalledTimes(1);
	});

	describe("with actor logic", () => {
		it("should work with a transition function logic", (_, done) => {
			const countLogic = fromTransition((count: number, event: { type: string }) => {
				if (event.type === "INC") {
					return count + 1;
				} else if (event.type === "DEC") {
					return count - 1;
				}
				return count;
			}, 0);

			const countMachine = createMachine({
				types: {} as {
					context: { count: ActorRefFrom<typeof countLogic> | undefined };
				},
				context: {
					count: undefined,
				},
				entry: assign({
					count: ({ spawn }) => spawn(countLogic),
				}),
				on: {
					INC: {
						actions: forwardTo(({ context }) => context.count!),
					},
				},
			});

			const countService = createActor(countMachine);
			countService.subscribe((state) => {
				if (state.context.count?.getSnapshot().context === 2) {
					done();
				}
			});
			countService.start();

			countService.send({ type: "INC" });
			countService.send({ type: "INC" });

			expect(countService.getSnapshot().context.count?.getSnapshot().context).toBe(2);
		});

		it("should work with a promise logic (fulfill)", (_, done) => {
			const countMachine = createMachine({
				types: {} as {
					context: {
						count: ActorRefFrom<PromiseActorLogic<number>> | undefined;
					};
				},
				context: {
					count: undefined,
				},
				entry: assign({
					count: ({ spawn }) =>
						spawn(
							fromPromise(
								() =>
									new Promise<number>((res) => {
										setTimeout(() => res(42));
									}),
							),
							{ id: "test" },
						),
				}),
				initial: "pending",
				states: {
					pending: {
						on: {
							"xstate.done.actor.test": {
								target: "success",
								guard: ({ event }) => (event as never as AnyObject).output === 42,
							},
						},
					},
					success: {
						type: "final",
					},
				},
			});

			const countService = createActor(countMachine);
			countService.subscribe({
				complete: () => {
					done();
				},
			});
			countService.start();
		});

		it("should work with a promise logic (reject)", (_, done) => {
			const errorMessage = "An error occurred";
			const countMachine = createMachine({
				types: {} as {
					context: { count: ActorRefFrom<PromiseActorLogic<number>> };
				},
				context: ({ spawn }) => ({
					count: spawn(
						fromPromise(
							() =>
								new Promise<number>((_, rej) => {
									setTimeout(() => rej(errorMessage), 1);
								}),
						),
						{ id: "test" },
					),
				}),
				initial: "pending",
				states: {
					pending: {
						on: {
							"xstate.error.actor.test": {
								target: "success",
								guard: ({ event }) => {
									return (event as never as AnyObject).error === errorMessage;
								},
							},
						},
					},
					success: {
						type: "final",
					},
				},
			});

			const countService = createActor(countMachine);
			countService.subscribe({
				complete: () => {
					done();
				},
			});
			countService.start();
		});

		it("actor logic should have reference to the parent", (_, done) => {
			const pongLogic: ActorLogic<Snapshot<undefined>, EventObject> = {
				transition(state, event, { self: itself }) {
					if (event.type === "PING") {
						itself._parent?.send({ type: "PONG" });
					}

					return state;
				},
				getInitialSnapshot() {
					return {
						status: "active",
						output: undefined,
						error: undefined,
						trace: undefined,
					};
				},
				getPersistedSnapshot(s) {
					return s;
				},
			};

			const pingMachine = createMachine({
				types: {} as {
					context: { ponger: ActorRefFrom<typeof pongLogic> | undefined };
				},
				initial: "waiting",
				context: {
					ponger: undefined,
				},
				entry: assign({
					ponger: ({ spawn }) => spawn(pongLogic),
				}),
				states: {
					waiting: {
						entry: sendTo(({ context }) => context.ponger!, { type: "PING" }),
						invoke: {
							id: "ponger",
							src: pongLogic,
						},
						on: {
							PONG: "success",
						},
					},
					success: {
						type: "final",
					},
				},
			});

			const pingService = createActor(pingMachine);
			pingService.subscribe({
				complete: () => {
					done();
				},
			});
			pingService.start();
		});
	});

	it("should be able to spawn callback actors in (lazy) initial context", (_, done) => {
		const machine = createMachine({
			types: {} as { context: { ref: CallbackActorRef<EventObject> } },
			context: ({ spawn }) => ({
				ref: spawn(
					fromCallback(({ sendBack }) => {
						sendBack({ type: "TEST" });
					}),
				),
			}),
			initial: "waiting",
			states: {
				waiting: {
					on: { TEST: "success" },
				},
				success: {
					type: "final",
				},
			},
		});

		const actor = createActor(machine);
		actor.subscribe({
			complete: () => {
				done();
			},
		});
		actor.start();
	});

	it("should be able to spawn machines in (lazy) initial context", (_, done) => {
		const childMachine = createMachine({
			entry: sendParent({ type: "TEST" }),
		});

		const machine = createMachine({
			types: {} as { context: { ref: ActorRefFrom<typeof childMachine> } },
			context: ({ spawn }) => ({
				ref: spawn(childMachine),
			}),
			initial: "waiting",
			states: {
				waiting: {
					on: { TEST: "success" },
				},
				success: {
					type: "final",
				},
			},
		});

		const actor = createActor(machine);
		actor.subscribe({
			complete: () => {
				done();
			},
		});
		actor.start();
	});

	// https://github.com/statelyai/xstate/issues/2507
	it("should not crash on child machine sync completion during self-initialization", () => {
		const childMachine = createMachine({
			initial: "idle",
			states: {
				idle: {
					always: [
						{
							target: "stopped",
						},
					],
				},
				stopped: {
					type: "final",
				},
			},
		});

		const parentMachine = createMachine(
			{
				types: {} as {
					context: { child: ActorRefFrom<typeof childMachine> | undefined };
				},
				context: {
					child: undefined,
				},
				entry: "setup",
			},
			{
				actions: {
					setup: assign({
						child: ({ spawn }) => spawn(childMachine),
					}),
				},
			},
		);
		const service = createActor(parentMachine);

		expect(() => {
			service.start();
		}).never.toThrow();
	});

	it("should not crash on child promise-like sync completion during self-initialization", () => {
		const promiseLogic = fromPromise(
			() => ({ then: (fn: any) => (fn as Callback)(undefined) }) as any,
		);
		const parentMachine = createMachine({
			types: {} as {
				context: { child: ActorRefFrom<typeof promiseLogic> | undefined };
			},
			context: {
				child: undefined,
			},
			entry: assign({
				child: ({ spawn }) => spawn(promiseLogic),
			}),
		});
		const service = createActor(parentMachine);

		expect(() => {
			service.start();
		}).never.toThrow();
	});

	it("should not crash on child observable sync completion during self-initialization", () => {
		const createEmptyObservable = (): Subscribable<any> => ({
			subscribe(observer) {
				(observer as Observer<any>).complete?.();

				return { unsubscribe() {} };
			},
		});

		const emptyObservableLogic = fromObservable(createEmptyObservable);

		const parentMachine = createMachine({
			types: {} as {
				context: { child: ActorRefFrom<typeof emptyObservableLogic> | undefined };
			},
			context: {
				child: undefined,
			},
			entry: assign({
				child: ({ spawn }) => spawn(emptyObservableLogic),
			}),
		});
		const service = createActor(parentMachine);

		expect(() => {
			service.start();
		}).never.toThrow();
	});

	it("should receive done event from an immediately completed observable when self-initializing", () => {
		const emptyObservable = fromObservable(() => EMPTY);

		const parentMachine = createMachine({
			types: {
				context: {} as {
					child: ActorRefFrom<typeof emptyObservable> | undefined;
				},
			},
			context: {
				child: undefined,
			},
			entry: assign({
				child: ({ spawn }) => spawn(emptyObservable, { id: "myactor" }),
			}),
			initial: "init",
			states: {
				init: {
					on: {
						"xstate.done.actor.myactor": "done",
					},
				},
				done: {},
			},
		});
		const service = createActor(parentMachine);

		service.start();

		expect(service.getSnapshot().value).toBe("done");
	});

	it("should not restart a completed observable", () => {
		let subscriptionCount = 0;
		const machine = createMachine({
			invoke: {
				id: "observable",
				src: fromObservable(() => {
					subscriptionCount++;
					return of(42);
				}),
			},
		});

		const actor = createActor(machine).start();
		const persistedState = actor.getPersistedSnapshot();

		createActor(machine, {
			snapshot: persistedState,
		}).start();

		// Will be 2 if the observable is resubscribed
		expect(subscriptionCount).toBe(1);
	});

	it("should not restart a completed event observable", () => {
		let subscriptionCount = 0;
		const machine = createMachine({
			invoke: {
				id: "observable",
				src: fromEventObservable(() => {
					subscriptionCount++;
					return of({ type: "TEST" });
				}),
			},
		});

		const actor = createActor(machine).start();
		const persistedState = actor.getPersistedSnapshot();

		createActor(machine, {
			snapshot: persistedState,
		}).start();

		// Will be 2 if the event observable is resubscribed
		expect(subscriptionCount).toBe(1);
	});

	it("should be able to restart a spawned actor within a single macrostep", () => {
		const actual: string[] = [];
		let invokeCounter = 0;

		const machine = createMachine({
			types: {} as {
				context: {
					actorRef: CallbackActorRef<EventObject>;
				};
			},
			initial: "active",
			context: ({ spawn }) => {
				const localId = ++invokeCounter;

				return {
					actorRef: spawn(
						fromCallback(() => {
							actual.push(`start ${localId}`);
							return () => {
								actual.push(`stop ${localId}`);
							};
						}),
						{ id: "callback-1" },
					),
				};
			},
			states: {
				active: {
					on: {
						update: {
							actions: [
								stopChild(({ context }) => {
									return context.actorRef;
								}),
								assign({
									actorRef: ({ spawn }) => {
										const localId = ++invokeCounter;

										return spawn(
											fromCallback(() => {
												actual.push(`start ${localId}`);
												return () => {
													actual.push(`stop ${localId}`);
												};
											}),
											{ id: "callback-2" },
										);
									},
								}),
							],
						},
					},
				},
			},
		});

		const service = createActor(machine).start();

		actual.clear();

		service.send({
			type: "update",
		});

		expect(actual).toEqual(["stop 1", "start 2"]);
	});

	it("should be able to restart a named spawned actor within a single macrostep when stopping by a ref", () => {
		const actual: string[] = [];
		let invokeCounter = 0;

		const machine = createMachine({
			types: {} as {
				context: {
					actorRef: CallbackActorRef<EventObject>;
				};
			},
			initial: "active",
			context: ({ spawn }) => {
				const localId = ++invokeCounter;

				return {
					actorRef: spawn(
						fromCallback(() => {
							actual.push(`start ${localId}`);
							return () => {
								actual.push(`stop ${localId}`);
							};
						}),
						{ id: "my_name" },
					),
				};
			},
			states: {
				active: {
					on: {
						update: {
							actions: [
								stopChild(({ context }) => context.actorRef),
								assign({
									actorRef: ({ spawn }) => {
										const localId = ++invokeCounter;

										return spawn(
											fromCallback(() => {
												actual.push(`start ${localId}`);
												return () => {
													actual.push(`stop ${localId}`);
												};
											}),
											{ id: "my_name" },
										);
									},
								}),
							],
						},
					},
				},
			},
		});

		const service = createActor(machine).start();

		actual.clear();

		service.send({
			type: "update",
		});

		expect(actual).toEqual(["stop 1", "start 2"]);
	});

	it("should be able to restart a named spawned actor within a single macrostep when stopping by static name", () => {
		const actual: string[] = [];
		let invokeCounter = 0;

		const machine = createMachine({
			types: {} as {
				context: {
					actorRef: CallbackActorRef<EventObject>;
				};
			},
			initial: "active",
			context: ({ spawn }) => {
				const localId = ++invokeCounter;

				return {
					actorRef: spawn(
						fromCallback(() => {
							actual.push(`start ${localId}`);
							return () => {
								actual.push(`stop ${localId}`);
							};
						}),
						{ id: "my_name" },
					),
				};
			},
			states: {
				active: {
					on: {
						update: {
							actions: [
								stopChild("my_name"),
								assign({
									actorRef: ({ spawn }) => {
										const localId = ++invokeCounter;

										return spawn(
											fromCallback(() => {
												actual.push(`start ${localId}`);
												return () => {
													actual.push(`stop ${localId}`);
												};
											}),
											{ id: "my_name" },
										);
									},
								}),
							],
						},
					},
				},
			},
		});

		const service = createActor(machine).start();

		actual.clear();

		service.send({
			type: "update",
		});

		expect(actual).toEqual(["stop 1", "start 2"]);
	});

	it("should be able to restart a named spawned actor within a single macrostep when stopping by resolved name", () => {
		const actual: string[] = [];
		let invokeCounter = 0;

		const machine = createMachine({
			types: {} as {
				context: {
					actorRef: CallbackActorRef<EventObject>;
				};
			},
			initial: "active",
			context: ({ spawn }) => {
				const localId = ++invokeCounter;
				actual.push(`start ${localId}`);

				return {
					actorRef: spawn(
						fromCallback(() => {
							return () => {
								actual.push(`stop ${localId}`);
							};
						}),
						{ id: "my_name" },
					),
				};
			},
			states: {
				active: {
					on: {
						update: {
							actions: [
								stopChild(() => "my_name"),
								assign({
									actorRef: ({ spawn }) => {
										const localId = ++invokeCounter;

										return spawn(
											fromCallback(() => {
												actual.push(`start ${localId}`);
												return () => {
													actual.push(`stop ${localId}`);
												};
											}),
											{ id: "my_name" },
										);
									},
								}),
							],
						},
					},
				},
			},
		});

		const service = createActor(machine).start();

		actual.clear();

		service.send({
			type: "update",
		});

		expect(actual).toEqual(["stop 1", "start 2"]);
	});

	it("should be possible to pass `self` as input to a child machine from within the context factory", () => {
		const [spy] = jest.fn();

		const child = createMachine({
			types: {} as {
				context: {
					parent: AnyActorRef;
				};
				input: {
					parent: AnyActorRef;
				};
			},
			context: ({ input }) => ({
				parent: input.parent,
			}),
			entry: sendTo(({ context }) => context.parent, { type: "GREET" }),
		});

		const machine = createMachine({
			context: ({ spawn, self: itself }) => {
				return {
					childRef: spawn(child, { input: { parent: itself } }),
				};
			},
			on: {
				GREET: {
					actions: spy,
				},
			},
		});

		createActor(machine).start();

		expect(spy).toHaveBeenCalledTimes(1);
	});

	it("catches errors from spawned promise actors", () => {
		expect.assertions(1);

		const machine = createMachine({
			on: {
				event: {
					actions: assign(({ spawn }) => {
						spawn(
							fromPromise(async () => {
								throw new Error("uh oh");
							}),
						);
					}),
				},
			},
		});

		const actor = createActor(machine);
		actor.subscribe({
			error: (err) => {
				expect((err as Error).message).toBe("uh oh");
			},
		});
		actor.start();
		actor.send({ type: "event" });
	});

	it("same-position invokes should not leak between machines", async () => {
		const [spy] = jest.fn();

		const sharedActors = {};

		const m1 = createMachine(
			{
				invoke: {
					src: fromPromise(async () => "foo"),
					onDone: {
						actions: ({ event }) => spy(event.output),
					},
				},
			},
			{ actors: sharedActors },
		);

		createMachine(
			{
				invoke: { src: fromPromise(async () => 100) },
			},
			{ actors: sharedActors },
		);

		createActor(m1).start();

		await sleep(1);

		expect(spy).toHaveBeenCalledTimes(1);
		expect(spy).toHaveBeenCalledWith("foo");
	});

	it("inline invokes should not leak into provided actors object", async () => {
		const actors = {};

		const machine = createMachine(
			{
				invoke: {
					src: fromPromise(async () => "foo"),
				},
			},
			{ actors },
		);

		createActor(machine).start();

		expect(actors).toEqual({});
	});
});
