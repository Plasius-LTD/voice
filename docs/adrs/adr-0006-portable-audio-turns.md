# ADR0006: Portable bounded audio turns

Status: Accepted for source implementation, pending qualified release.
Date:2026-12-26. Task58; site Story2661/Feature2637/Epic2636.
Inherited flag: hearthward.family-playtest.enabled, disabled; host speech
capability and authorization remain mandatory.

## Decision

Add optional dependency-free audio-turns ESM/CJS runtime to @plasius/voice.
Reuse the existing owning package rather than copy an energy detector/WAV
encoder into private applications. Preserve root React/recognition APIs and
runtime dependencies. Explicit policy bounds data ownership, onset, pre-roll,
pause and recording duration; encoding owns a bounded mono PCM16 RIFF result.

The host owns microphone permission, capture/worklet/device/audio focus,
retention, speech checking, remote admission, accessible presentation and
gameplay deadline authority. A local audio onset is not model completion. No
provider, queue, retry, timer or microphone is opened by this primitive.

## Consequences and qualification

Energy segmentation is a heuristic, not human-speech/echo recognition. Box
conversion is cheap, not neural or perfect anti-aliasing. Copied finite native
blocks and bounded compaction avoid producer reuse and tiny-block growth.
Independent archive consumers/types/native browser synthetic audio, existing
full tests/changed LCOV>=80%, quality/security/docs and exact-source/main CI
precede normal main/cd.yml/production. Preserve Task36/51 source/release holds;
no new stage/token/version/policy invention. Registry/provenance/signatures and
actual consumers precede adoption. Physical phone/audio/cost gates stay separate.

See [design](../design/audio-turns.md). Rollback disables host admission and
disposes capture and buffers; it never routes to unchecked/paid inference.
