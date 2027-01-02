# @plasius/voice

[![npm version](https://img.shields.io/npm/v/@plasius/voice.svg)](https://www.npmjs.com/package/@plasius/voice)
[![Build Status](https://img.shields.io/github/actions/workflow/status/Plasius-LTD/voice/ci.yml?branch=main&label=build&style=flat)](https://github.com/Plasius-LTD/voice/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/codecov/c/github/Plasius-LTD/voice)](https://codecov.io/gh/Plasius-LTD/voice)
[![License](https://img.shields.io/github/license/Plasius-LTD/voice)](./LICENSE)
[![Code of Conduct](https://img.shields.io/badge/code%20of%20conduct-yes-blue.svg)](./CODE_OF_CONDUCT.md)
[![Security Policy](https://img.shields.io/badge/security%20policy-yes-orange.svg)](./SECURITY.md)
[![Changelog](https://img.shields.io/badge/changelog-md-blue.svg)](./CHANGELOG.md)

Apache-2.0. ESM + CJS builds. TypeScript types included.

---

## Overview

`@plasius/voice` is a React hook and provider for adding speech recognition and voice controls to your applications. It wraps the Web Speech API with a stateful interface, controls (mute, volume, push-to-talk), and an intent registration system for mapping spoken commands to actions.

Web Speech recognition is not available in every browser and can also fail when a browser-side recognition service is disabled. For production use, configure a remote recognition fallback that records microphone audio with `MediaRecorder` and posts it to your own server-side speech-to-text endpoint. Keep provider secrets on the server; the package only sends captured audio to the endpoint or client you provide.

---

## Installation

```bash
npm install @plasius/voice
```

---

## Demo

```bash
npm run build
node demo/example.mjs
```

For browser voice navigation testing, run the MUD test bed:

```bash
npm run build
npm run demo:mud
```

Open the printed localhost URL, approve microphone access, and use commands
such as `west`, `take key`, `east`, `take lantern`, `unlock gate`, `north`, and
`light lantern`. See `demo/README.md` for the local demo scaffolds.

---

## Usage Example

### One-line hook (intents + controls)

If you prefer a single hook, `useVoice` bundles intents and controls and leaves starting/stopping explicit (no auto-start by default):

```ts
import { useEffect, useState } from "react";
import { useVoice } from "@plasius/voice";

export function VoicePanel() {
  const { intents, control, start, stop } = useVoice({
    intents: { origin: "App" }, // set autoStart: true to opt into immediate listening
    control: { enableGlobalKeyboard: false },
  });
  const [muted, setMuted] = useState(
    () => intents.getState?.().muted ?? false
  );

  useEffect(() => intents.subscribeToKey?.("muted", setMuted), [intents]);

  useEffect(() => {
    // Explicit start; hook defaults to autoStart: false
    start();
    return () => stop();
  }, [start, stop]);

  return (
    <div>
      <button
        onClick={() => {
          const next = !muted;
          setMuted(next);
          control.setMuted(next);
        }}
      >
        {muted ? "Unmute" : "Mute"}
      </button>
      <button {...control.pttButtonProps}>Push to Talk</button>
      <div>Transcript: {intents.transcript}</div>
    </div>
  );
}
```

### Using separate hooks

```ts
import { useEffect, useState } from "react";
import { VoiceProvider, useVoiceControl, useVoiceIntents } from "@plasius/voice";

function VoiceControls() {
  const { subscribeToKey, getState } = useVoiceIntents();
  const { setMuted, setVolume, pttButtonProps } = useVoiceControl();

  const [muted, setMutedState] = useState(() => getState?.().muted ?? false);
  const [volume, setVolumeState] = useState(() => getState?.().volume ?? 1);
  const [listening, setListening] = useState(
    () => getState?.().listening ?? false
  );

  useEffect(() => {
    const unsubMuted = subscribeToKey?.("muted", setMutedState);
    const unsubVolume = subscribeToKey?.("volume", setVolumeState);
    const unsubListening = subscribeToKey?.("listening", setListening);
    return () => {
      unsubMuted?.();
      unsubVolume?.();
      unsubListening?.();
    };
  }, [subscribeToKey]);

  return (
    <div>
      <button onClick={() => setMuted(!muted)}>{muted ? "Unmute" : "Mute"}</button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.1"
        value={volume}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          setVolumeState(v);
          setVolume(v);
        }}
      />
      <button {...pttButtonProps}>Push to Talk</button>
      <div>Listening: {listening ? "Yes" : "No"}</div>
    </div>
  );
}

function VoiceTranscript() {
  const { transcript, partial, error, subscribeToKey, getState } = useVoiceIntents({
    origin: "Transcript",
    autoStart: true,
  });
  const [listening, setListening] = useState(
    () => getState?.().listening ?? false
  );

  useEffect(() => subscribeToKey?.("listening", setListening), [subscribeToKey]);

  return (
    <div>
      <div>Listening: {listening ? "Yes" : "No"}</div>
      <div>Transcript: {transcript}</div>
      <div>Partial: {partial}</div>
      {error && <div style={{ color: "red" }}>Error: {error}</div>}
    </div>
  );
}

export default function App() {
  return (
    <VoiceProvider options={{ origin: "App", lang: "en-GB", interim: true }}>
      <h1>My Voice-Enabled App</h1>
      <VoiceControls />
      <VoiceTranscript />
    </VoiceProvider>
  );
}
```

### Local and remote speech recognition fallback

Use `engineConfig.localRecognition` and `engineConfig.remoteRecognition` from `useVoiceControl` or `useVoice`. In `auto` mode, the package prefers a configured local recognizer, then Web Speech, then remote recognition when lower tiers are unavailable or fail.

The local recognizer is an adapter contract. Host apps can wire it to Apple Speech, Android `SpeechRecognizer`, Windows `SpeechRecognizer`, a WebGPU/WebAssembly model, or another native bridge without adding those dependencies to `@plasius/voice`.

```ts
import { useVoice, type LocalSpeechRecognitionClient } from "@plasius/voice";

const localClient: LocalSpeechRecognitionClient = async ({ audio, lang, signal }) => {
  return nativeSpeechBridge.transcribe({ audio, lang, signal });
};

export function VoicePanel({ voiceFallbackEnabled }: { voiceFallbackEnabled: boolean }) {
  const { intents, control, start, stop } = useVoice({
    intents: { origin: "Search", lang: "en-GB", interim: true },
    control: {
      enableGlobalKeyboard: false,
      engineConfig: {
        mode: "auto",
        localRecognition: {
          enabled: true,
          executionTarget: "native",
          adapterName: "apple-speech",
          client: localClient,
        },
        remoteRecognition: {
          enabled: voiceFallbackEnabled,
          endpoint: "/api/voice/speech-to-text",
          fieldName: "audio",
          metadata: { source: "search-panel" },
        },
      },
    },
  });

  return (
    <section>
      <button onClick={start}>Start</button>
      <button onClick={stop}>Stop</button>
      <button {...control.pttButtonProps}>Push to Talk</button>
      <output>{intents.partial || intents.transcript}</output>
    </section>
  );
}
```

For WebGPU local recognizers, keep recognition out of the rendering hot path. `executionTarget: "webgpu"` automatically requires `navigator.gpu`; by default it also skips the local recognizer when `gpuPolicy.isRenderingActive()` returns true and limits single recordings to 4000ms unless you override it.

```ts
localRecognition: {
  enabled: webGpuVoiceEnabled,
  executionTarget: "webgpu",
  client: webGpuTranscriber,
  gpuPolicy: {
    isRenderingActive: () => renderer.isFrameBudgetTight(),
    maxRecordingMs: 2500,
  },
}
```

The endpoint receives `multipart/form-data` with `audio`, `lang`, `interim`, `continuous`, `sessionId`, and `mimeType` fields. Return JSON with `transcript` or `text`:

```json
{ "transcript": "show black running shoes" }
```

For non-browser shells, hosted webviews, or a custom speech vendor SDK, pass a `client` instead of an endpoint:

```ts
import type { RemoteSpeechRecognitionClient } from "@plasius/voice";

const client: RemoteSpeechRecognitionClient = async ({ audio, lang, signal }) => {
  const response = await mySpeechSdk.transcribe({ audio, lang, signal });
  return { transcript: response.text };
};
```

### Consumer upgrade guidance

Consumers that already use `useVoice` can add fallback recognition by passing
`control.engineConfig`. This keeps intents and recognition controls on one
shared store.

Consumers that use `VoiceProvider` and `useVoiceIntents` directly should also
mount `useVoiceControl` against the same `globalStore`, or switch to `useVoice`,
otherwise they only register intents and dispatch start/stop requests. The
recognition engine is owned by `useVoiceControl`.

```ts
import {
  createGlobalVoiceStore,
  useVoiceControl,
  useVoiceIntents,
} from "@plasius/voice";

const voiceStore = createGlobalVoiceStore();

export function VoiceConsumer() {
  const intents = useVoiceIntents({
    origin: "Game",
    continuous: true,
    globalStore: voiceStore,
  });
  const control = useVoiceControl({
    globalStore: voiceStore,
    engineConfig: {
      mode: "auto",
      remoteRecognition: {
        enabled: true,
        endpoint: "/api/voice/speech-to-text",
      },
    },
  });

  return <button {...control.pttButtonProps}>{intents.partial || "Talk"}</button>;
}
```

### Registering Intents

Call `useCartVoiceIntent(addItem)` at the top level of your cart component.
Pass a callback that returns `true` when it adds the item and `false` otherwise.
A matching registered handler runs in place of the generic `activate` callback.

```ts
import { useEffect } from "react";
import { useVoiceIntents } from "@plasius/voice";

export function useCartVoiceIntent(addItem: () => boolean) {
  const { registerVoiceIntents, unregisterVoiceIntents } = useVoiceIntents({
    origin: "CartPage",
  });

  useEffect(() => {
    registerVoiceIntents("CartPage", [
      {
        name: "cart.addItem",
        patterns: [/add to (cart|basket|bag)/i],
        handler: () => addItem(),
      },
    ]);

    return () => unregisterVoiceIntents("CartPage", ["cart.addItem"]);
  }, [addItem, registerVoiceIntents, unregisterVoiceIntents]);
}
```

The effect removes only `cart.addItem` when the callback changes or the component
unmounts. Use `"*"` as the registration origin for global commands.

For focused surfaces such as the Player System, add a runtime scope to each
registration and pass the active routing context to `useVoiceIntents`. Pane
scopes are opt-in, and combat-safe mode fails closed unless an intent explicitly
allows itself in that mode:

```tsx
const intents = useVoiceIntents({
  origin: "player-system",
  focusedPane: "status",
  allowedCommandFamilies: ["status", "narration"],
  combatSafe: isCombatSafe,
});

intents.registerVoiceIntents("player-system", [
  {
    name: "status.read",
    patterns: ["read combat status"],
    scope: {
      focusedPanes: ["status"],
      commandFamily: "status",
      allowInCombatSafe: true,
    },
    handler: readCombatStatus,
  },
]);
```

`useVoiceControl` exposes reactive `listening`, `wantListening`, `pttActive`,
and `pttPressed` fields plus `getListeningState()`. These can drive a focused
System surface while the existing `pttButtonProps` continues to provide the
accessible push-to-talk button bindings.

Player System voice routing inherits the remotely evaluated
`harmony.player-system.audio.enabled` flag. Hosts must keep the flag disabled
until their Harmony namespace migration is complete, and disable it to roll
back focused/combat-safe voice adoption without changing package code.

### Spell casting helpers

`@plasius/voice` also exports a small helper surface for spoken spell
declarations. This keeps spell-grammar parsing close to the voice-intent layer
while letting host apps own the actual game or simulation action.

```ts
import {
  createSpellCastingIntent,
  parseSpellCastingUtterance,
  SPELL_CASTING_FEATURE_FLAG_ID,
} from "@plasius/voice";

const parsed = parseSpellCastingUtterance(
  "At the marked point, cast a class 5 stabiliser field"
);

// {
//   mode: "location",
//   target: "the marked point",
//   effect: "a class 5 stabiliser field",
//   rawUtterance: "At the marked point, cast a class 5 stabiliser field"
// }

const spellIntent = createSpellCastingIntent(async (intent, meta) => {
  if (!featureFlags[SPELL_CASTING_FEATURE_FLAG_ID]) {
    return "no-match";
  }

  await spellAuthority.queue(intent, {
    transcript: meta.rawUtterance,
    sessionId: meta.sessionId,
    lang: meta.lang,
  });
  return "success";
});
```

The helper currently recognizes two bounded command shapes:

- `On <target>, cast <effect>` for entity-directed casting.
- `At <target>, cast <effect>` for location-directed casting.

`createSpellCastingIntent(...)` returns a normal registered intent object, so it
can be mounted with `registerVoiceIntents`, `VoiceIntents`, or
`useAutoVoiceIntents`. The helper reads the original spoken transcript from
`params.utterance`, which `useVoiceIntents` now forwards to registered intent
handlers when a pattern match succeeds, while preserving the original
`sessionId`, `origin`, and `lang` metadata on the handler `meta` object.

### Auto-registering intents with a component

```tsx
import { VoiceIntents } from "@plasius/voice";

// Registers while mounted; unregisters on unmount
<VoiceIntents
  origin="CartPage"
  intents={[{
    name: "cart.addItem",
    patterns: [/add to (cart|basket|bag)/i],
    handler: async () => ({ status: "success" }),
  }]}
/>

// Or with a hook
import { useAutoVoiceIntents } from "@plasius/voice";
useAutoVoiceIntents("CartPage", [{ name: "open.menu", patterns: ["open menu"], handler: async () => ({ status: "success" }) }]);
```

---

## Portable audio turns (1.3.0)

The optional `@plasius/voice/audio-turns` entry provides dependency-free energy
turn detection and mono PCM16 WAV encoding. It imports no React or browser APIs;
importing it never opens a microphone. Version1.3.0 is published and independently
qualified; it is not available from the earlier1.2.9 release.

```ts
import { createAudioTurnDetector, encodePcmWave } from '@plasius/voice/audio-turns';

const detector = createAudioTurnDetector({
  sampleRate: 48000, pauseMs: 900, minimumSpeechMs: 180,
  onsetMs: 100, preRollMs: 240, maximumDurationMs: 12000,
});
// Replace this synthetic block with finite owned Float32 capture samples.
const samples = new Float32Array(4800); //1..8192 samples per push.
const result = detector.push(samples);
if (result.turn) {
  const wav = encodePcmWave(result.turn, {
    inputSampleRate: 48000, outputSampleRate: 16000, maximumDurationMs: 12000,
  });
  // The host owns retention, authorization and submission of wav.
}
detector.setPauseMs(1000); // Bounded250..3000ms, preserves current speech.
detector.reset(); // Drop the detector's in-flight buffers.
```

The policy is captured, inputs are copied and native shared/detached storage is
rejected with fixed `AudioTurnInputError`. Silence-only/too-short turns are
dropped. Onset offsets describe audio time for host deadlines; they do not
establish transcription completion or extend gameplay authority. A returned
turn owns its copied samples; its chunk array is frozen.

This is an RMS/noise-floor heuristic, not a human-speech or speaker-echo detector.
At an active utterance duration cap, RMS speech/silence accounting uses only
the retained final block prefix. Discarded samples cannot qualify or suppress a turn.
The host owns permission, capture/worklet lifecycle, echo cancellation, audio
focus, captions, accessibility, remote admission and disposal of delivered data.
No speech or waveform is logged. WAV conversion uses box averaging and held
samples, with no perfect anti-aliasing or neural-quality claim. See the
[audio-turn design](docs/design/audio-turns.md) for resource limits.

The owning production [CD51931360428](https://github.com/Plasius-LTD/voice/actions/runs/51931360428)
and exact-main CI51931160649 succeeded for0a4caefc. The15-file registry archive
matches sealed bytes and signed source/workflow provenance. Fresh archive and
registry installs each pass8 ESM/CJS consumers, strict NodeNext .mts/.cts without
DOM/Node ambient, legacy root imports and audit0. Chromium/WebKit each pass15
native synthetic checks per install;8 registry signatures/8 attestations verify.
Original32 WAV vectors/96 turn scenarios/288 emitted buffers per format match.
See [sanitized release evidence](docs/evidence/release-verification.json).

This qualifies the optional primitive, not physical microphone/phone/echo or
inference/cost readiness. Separate legacy Tasks36/51 remain open. Applicable
retained source/CD/tag/release/registry/staging records were reconciled, known
retired versions reserved and normal immutable-version publication enforced;
no exhaustive erased npm ledger or closure of historical readiness is claimed.
No stage, publisher token, workflow/reviewer-policy or host rollout change.

### Bounded recording prefixes (1.4.0)

The optional leaf also defines `encodePcmWavePrefix(chunks, policy)` for capture
hosts that deliberately truncate an oversized recording. It reads/copies only
the requested prefix (at most12seconds), even when a source native buffer is
longer. The complete-input `encodePcmWave` keeps its existing strict12second
input limit. Both retain the same numeric policy, PCM16 format and output bound.
Samples beyond the explicit prefix are not read/validated; all array slots still
must contain valid nonempty native unshared/undetached Float32 storage. Unknown/
accessor/sparse array fields reject, producer metadata/species are not invoked,
and no allocation follows an oversized source length. No microphone or I/O.

Version1.4.0 is published and independently qualified. Use released
artifacts only; see [ADR0007](docs/adrs/adr-0007-bounded-prefix-pcm.md). The existing
1.3.0 primitive qualification above remains separate from this new API.

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Contributor License Agreement](./legal/CLA.md)

---

## License

This project is licensed under the terms of the [Apache 2.0 license](./LICENSE).

<!-- BEGIN PLASIUS RELEASE INTEGRITY -->
## Release integrity

CI keeps the administrative contributor registry outside Git and npm package
artifacts using exact, case-normalised path checks. Reviewed CI runs on explicit
GitHub-hosted runners with package-manager caching disabled; fork PR code is
denied. Publication uses the GitHub-hosted `production` job with Node 24 and
pinned npm 11.6.2. It is token-free and proceeds only while the prepared SHA
is the exact `main` head after successful push-triggered CI. Do not dispatch CD
until the npm trusted-publisher binding is verified.
<!-- END PLASIUS RELEASE INTEGRITY -->

The owning production [CD51935343239](https://github.com/Plasius-LTD/voice/actions/runs/51935343239)
and exact-mainCI51935111808 succeeded ateb6bc067.15-file registry archive equals
sealed bytes/SHA512/signed source-workflow provenance. Fresh archive+registry each
pass12 ESM/CJS cases, strict no-ambient .mts/.cts, legacy root imports/audit0 and19
native synthetic checks per Chromium/WebKit.8 signatures/8 attestations verify.
Original32 WAV/96turn/288emitted comparisons plus24 oversized-prefix vectors per
format match in both installs. See [prefix release evidence](docs/evidence/audio-prefix-release-verification.json).
No physical mic/echo/iPhone or host/cost qualification is implied; no detector,
complete-input validation, workflow/reviewer policy or rollout was relaxed.


### Final utterance routing

`useVoiceIntents` continues exposing the accumulated `transcript` for display,
but routes only the most recent nonempty `EVT/FINAL` event. Every such event
has a distinct immutable `finalUtterance` record in `createGlobalVoiceStore`.
An explicitly final local or remote recognizer response may also contain an
advisory `reportedRecognition` on that same event: the supplied finite score,
source engine, request session identity and exact capture revision. The source
text must be unchanged and not conflict with another text field or partial
result. Missing, malformed or stale scores are omitted; they are never inferred,
carried to another event, calibrated, or used to authorize or route an intent.
The retained last event may remain visible during a later capture; its evidence
belongs only to the recorded revision and must not be interpreted as current
capture evidence. Hosts must separately establish recognition and semantic
qualification; this does not provide confidence where a recognizer has none or
restore unrecognized acoustic intent.
An optional, separately consent-scoped `createEphemeralExactFinalBoundary`
may be installed as `exactFinalCheck` for a local or remote recorded-engine
configuration. It is advisory only, does not gate or change ordinary text,
intent or delivery routing, and is not installed by default. The package
accepts only its own created handle, exact explicitly final unambiguous source,
matching recorder/source/session/capture and current host consent. The trusted
local checker independently receives original recognized bytes first and
normalized bytes second under a short abortable operation; neither the raw
text nor the check outcome is stored or emitted by voice. The metadata-only
outcome callback is not action authority. Revoke/close, capture change, mute,
permission denial, engine replacement or disposal cancel and clear package
references. JavaScript immutable strings cannot be physically scrubbed after a
trusted checker receives them; that checker must honor abortion and refrain
from storing, logging, displaying or sending the text. This is not recognition
confidence or prosody/intent qualification.

Identical spoken commands in separate final events remain separate; interim
events, retained transcript, and empty final text do not trigger dispatch.
Custom reducer-backed stores must implement this final-event record and
`captureRevision` (advanced on each new start request and engine start);
the adapter no longer interprets accumulated transcript as a command.

A registered pattern dispatches the exact matched scoped registration, even
if a nonmatching local and matching global intent use the same name. Existing
default inference remains unchanged, as do the scope checks. An asynchronous
one-shot completion can stop only its current final event, capture and routing context; a callback-only re-subscription does not invalidate the current completion.
This is not language or actor/world authorization; a host still needs its
checked speech, semantic and authoritative admission boundaries.
See [ADR0008](docs/adrs/adr-0008-final-intent-event-identity.md).
