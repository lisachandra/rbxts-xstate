# @rbxts/xstate-react

## 5.0.3

### Patch Changes

- [#1](https://github.com/lisachandra/rbxts-xstate/pull/1) [`e41f27a691e068afd66615841318ada0cccf8788`](https://github.com/lisachandra/rbxts-xstate/commit/e41f27a691e068afd66615841318ada0cccf8788) Thanks [@lisachandra](https://github.com/lisachandra)! - Fix `useActor` returning a fresh `send` closure on every render. The hook now memoizes the send
  closure on `[actorRef]` (the same `useCallback` idiom its `getSnapshot`/`subscribe` already use),
  so effects keyed on `[send, ...]` no longer tear down and re-fire on every snapshot-triggered
  re-render. `useMachine` is fixed transitively (it delegates to `useActor`).
