# ADR0007: Explicit bounded PCM prefix conversion

Status: accepted for implementation, publication pending. Task62 / siteStory2661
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
