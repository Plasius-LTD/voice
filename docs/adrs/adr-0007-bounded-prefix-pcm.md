# ADR0007: Explicit bounded PCM prefix conversion

Status: accepted; published/qualified in1.4.0, host/physical qualification separate. Task62 / siteStory2661
+2644 / Feature2637/Epic2636, inherited host flag remains disabled0%.

The complete-input encoder deliberately rejects more than12seconds of supplied
PCM. Some capture adapters historically truncate oversized recordings. Preserve
that strict API and add encodePcmWavePrefix in the same optional leaf, sharing
encoder internals rather than duplicating a generic conversion in private hosts.
The earlier diagnosis that ordinary one-second buffers were rejected was wrong;
this is explicit prefix compatibility, not a detector frame-limit relaxation.

Capture at most4096 own-data array slots once before allocation. Validate native
buffer/length/offset, reject shared/detached/empty/forged storage, and copy only
the requested prefix<=12seconds. Never allocate based on full oversized source
length, invoke producer metadata/iterators/species or retain source buffers.
Finite samples are required inside that prefix; outside samples are not read.
Output remains<=1152044bytes. No I/O/recording/logging/permission/provider/root
dependency or detector8192frame/8..192kHz policy changes.

Tests fail first; full changed LCOV/quality/security/docs, independent packed
ESM/CJS/types/native synthetic checks and original truncation conformance precede
reviewed source/main CI and normal main/cd.yml/production OIDC. Verify registry/
archive/SBOM/source/provenance/signatures before adoption. No stage/token/gate or
reviewer-policy bypass. Legacy36/51, physical phone/audio and hosted cost/checked
speech qualification remain separate.

## Verified delivery
SourcePR63/head183fbacd passed sourceCI51934317402, CodeQL/patch and exact-head
automated review without findings. Normal merge3517ee81/mainCI51934595241 passed.
Normal minorprepare51934938248/metadataPR64 produced1.4.0 ateb6bc067; exact-main
CI51935111808/productionCD51935343239 passed. Required prepare/queue/final approval
was recorded by Codex as the owner's explicitly authorized proxy after each
qualified stage. No reviewer/workflow/publisher-policy change or bypass.

Sealed archive/SBOM/registry bytes/source/SHA512/provenance/signatures and fresh
installed cases/types/legacy roots/native synthetic/original comparisons pass;
see ../evidence/audio-prefix-release-verification.json. No private candidate
adoption or phone/echo/cost claim; separate legacy readiness36/51 remains open.
