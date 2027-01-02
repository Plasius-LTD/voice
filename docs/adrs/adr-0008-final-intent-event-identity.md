# ADR0008: Route individual final voice events without replay

Status: Accepted design; Task voice#69, follow-up to voice#7 under site Story#2661, Feature
#2637, Epic#2636. Inherit `hearthward.family-playtest.enabled` (disabled);
no host permission or rollout changes.

The public store retains accumulated transcript for display. Routing previously
used that accumulated string and per-hook previous text. A later unrelated
utterance could match an old command, and mounting against retained history
could replay it. A matched global registration also lost its identity during
name-only lookup, allowing a different origin registration with the same name
to run. An old asynchronous one-shot completion could stop newer capture.

Preserve accumulated transcript and existing registered pattern/default
resolution. Add an optional per-final-event record to the existing shared
store, including only the latest nonempty finalized utterance, rather than
interpreting history or interim updates. Consume by immutable event identity
within a hook's current store subscription; initialize from the current record
when mounting/switching stores, not from retained text. Distinct identical
utterances are distinct final events. Bind a registration match to the exact
matched handler, preserving local-over-global precedence when both match and
scope filtering; existing named handler fallback and scope checks for default inference remain unchanged. Do not build new language inference,
correct negation, infer unseen spells, or widen authorization.

Fence the asynchronous completion side effect (one-shot REQ/STOP) by the
local session generation, originating final event and routing-context lifetime (not ordinary callback-only re-subscription).
New capture/start, newer final event, context replacement or unmount cannot
be stopped by an old handler completion. Preserve the engine's stop/flush
semantics (final event may follow EVT/END). Capture and host/provider
cancellation/admission remain owned by their existing adapters. Do not change
90% binding, 250ms Analyst deadline or casting checks. No model/provider calls.

Requirements-first tests cover sequential and repeated final events, no
interim or retained history replay, origin/global pattern identity, focus
changes, late asynchronous completion and positive one-shot/continuous control.
Verify installed package usage, strict types, coverage and standard CI.

## Evidence

Five requirements-first cases reproduced on the pre-fix v1.4.1 source:
accumulated command replay, retained-history replay at mount, wrong same-name
origin handler, and stale completion after a new capture or changed focus.
Nine added adapter cases pass, including exact post-end final flush, no
pre-capture dispatch, distinct repeated events, newer final completion, and
registration replacement/reentrant capture controls, and positive callback-only re-subscription.

An independent installed-package React consumer using synthetic store events
compared registry v1.4.1 against a locally packed candidate in ESM and CJS.
For five final utterances, baseline incorrectly invoked the local handler for
a global pattern, then reopened the prior journal four times (including two
separate cancellation utterances and an unrelated observation). Candidate
invokes the global handler, journal handler, and each cancellation once,
and no registered handler for the unrelated observation. Both display the same
accumulated transcript. Strict independent .mts/.cts consumers both compile.
No microphone, model, voice provider or actual world action was used.

This is per-dispatcher routing, not a claim of authoritative actor admission
or multi-provider arbitration; applications must maintain their existing single
active capture dispatcher and authenticated engine/host boundaries.
