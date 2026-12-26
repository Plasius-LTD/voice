# ADR0006: Portable bounded audio turns

Status: Accepted; qualified in1.3.0, physical capture/adoption remains host-owned.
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
precede normal main/cd.yml/production. Preserve separate Task36/51 ownership and historical scope; their completion is
not implied by this optional primitive. No stage/token/policy invention. Registry/provenance/signatures and
actual consumers precede adoption. Physical phone/audio/cost gates stay separate.

See [design](../design/audio-turns.md). Rollback disables host admission and
disposes capture and buffers; it never routes to unchecked/paid inference.

## Verified delivery
SourcePR59/b55f90c4 exact-mainCI51903465085 passed. Current publisher was owner-
authenticated and read back without mutation. Applicable retained records81 source
commits/30 owning CD runs/40 tags/37 releases/38 registry versions and empty stages
were reconciled, including known retired1.0.1/2/3; highest observed1.2.9. No exhaustive
erased ledger was claimed or requested from an owner who did not retain it. Normal
immutable-version publication is authoritative; a collision must fail without
overwrite/unpublish/alternate-workflow fallback. This does not close legacy36/51.

Normal minorprepare51929482321/metadataPR60 produced1.3.0 at0a4caefc; exact-main
CI51931160649 and productionCD51931360428 succeeded. Existing reviewer approved
preparation and queue; the final publish approval was recorded by Codex as the
owner's explicitly authorized proxy. No reviewer/workflow policy bypass. Archive
and SBOM/source/integrity/signed provenance/registry signatures and fresh installed
consumers/native synthetic/original conformance passed. See sanitized evidence.
