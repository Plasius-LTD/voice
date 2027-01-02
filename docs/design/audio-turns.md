# Portable audio turns

Tracking: voice Task58, site Story2661/Feature2637/Epic2636. Inherited
hearthward.family-playtest.enabled remains disabled; the host evaluates its
remote flag and speech capability. This package supplies no authority or rollout.

Existing React/MediaRecorder recognition supplies intent routing and recorder
chunks; it does not supply this synchronous energy/PCM primitive. The optional
self-contained audio-turns entry preserves root APIs and runtime dependencies.

Detector policy is an exact own-data plain/null-prototype record. Rates8..192kHz,
pause250..3000ms, onset100..500ms, pre-roll0..500ms, minimum100..3000ms and
duration1000..12000ms are integers. Minimum>=onset and duration>=minimum.
Copy finite native Float32 blocks1..8192 before mutating state; use native buffer
and length getters so own metadata cannot conceal shared/detached buffers.

RMS must exceed max(.009,noise*3). Quiet idle samples update the captured noise
floor;100ms is an explicit host choice, not a hidden onset default. Retain whole
pre-roll blocks around the configured window, at least the onset window, and
hard-bound idle samples to ceil(rate*max(preRoll,onset)/1000)+8192. Compact2048
small chunks into owned storage; active samples never exceed the duration cap.
If onset pre-roll exceeds the duration cap, discard the oldest prefix so the
newly detected speech survives. Count voiced samples only within retained audio.
The encoder captures array length once before any allocation/element access.
The normal block boundaries preserve the original prototype behaviour; tiny
block compaction is a resource safeguard, not a timing source. Silence/pause or
maximum audio duration ends a turn. Too little voiced audio drops it.

reset discards in-flight sample references but preserves learned noise; the
caller can construct a new detector to reset that estimate. setPauseMs validates
before updating and does not reset an active utterance. Output chunks are owned
copies; the array is frozen. Host ownership starts on delivery. No background
timer, browser capture, logging, networking, model or callback is invoked.

The encoder validates a dense own-data array<=4096 chunks, each finite native
Float32 and total<=12 seconds at the input rate. It copies input before
conversion. Output rate8..48kHz and duration1..12000ms bound allocation to at
most1,152,044 bytes. It truncates to the requested duration, performs original
box-average/held-sample conversion and clips to PCM16 little-endian. Empty input
produces a44-byte header. Zero-length chunks and shared/detached storage reject.
It is not a neural resampler or proof of anti-aliasing quality.

Tests cover silence/onset/pre-roll/pause changes/minimum/duration/reset, tiny
blocks, input mutation/atomic rejection/storage and RIFF/PCM/rate conversion.
Independent archive ESM/CJS/types/native browser synthetic audio checks precede
adoption. Real microphone/audio focus/physical phone and speech quality are
separate. No live prototype/native/Analyst configuration is changed by extraction.

Separate Task36 readiness and51 historical publisher/version work retain their owners.
README's current trusted-publisher verification precedes approved main/cd.yml/
production; no stage/token/settings bypass or speculative version allocation.
Qualified registry/provenance/signatures/consumer evidence precedes adoption.
Rollback disables host admission, disposes capture and drops detector/output
buffers; it never silently submits through a fallback provider.

## Qualified1.3.0
Owning exact-main CI51931160649/productionCD51931360428 succeeded at0a4caefc.
15-file archive0fe9414ef6c43cd7e45fe7cacaa715add9630f4fd103057d8e98addb0271befe
and5-component SBOM were independently digest/source checked. Registry bytes/
SHA512/tag/source/workflow provenance and8 signatures/8 attestations pass.
Archive+registry each8 actual ESM/CJS consumers, strict no-ambient .mts/.cts,
legacy roots/audit0 and15 native synthetic checks per Chromium/WebKit pass;7703
bytes/0external. Original32 WAV/96 scenarios/288 emitted buffers per format match
in each install. See ../evidence/release-verification.json. No physical mic/echo/
phone/latency or cost qualification, model/service change or hosted admission.

## Explicit bounded prefix (1.4.0,Task62)
encodePcmWavePrefix shares the encoder core with strict encodePcmWave. It inspects
at most4096 dense own-data slots, captures array count once, validates native
nonempty unshared/undetached buffer/length/offset through native getters, and
copies only the requested prefix. Source length never controls output/copy size;
total copied frames<=floor(inputRate*durationMs/1000), duration<=12000ms. The
maximum retained PCM copy is2304000floats and output<=1152044bytes. Samples
outside the prefix are intentionally unread/unvalidated; metadata for every slot
is still validated. No producer iterator, species or own metadata getter is used.
Existing complete-input12second validation, detector8192frame/rate bounds and
root APIs remain unchanged. This is not permission to capture or upload longer
recordings; host retention/authorization remains mandatory. Release qualification
precedes consumption, no private generic truncation algorithm or workflow bypass.

## Qualified prefix release
103 source tests; changed runtime74/74lines,18/18functions,95/102branches, whole
86.71%lines. Owning exact-mainCI51935111808/productionCD51935343239 succeeded at
eb6bc067.15-file archivef9cc9fa72eeca7d04af64ed500be304b1548cc8e8ca7daa59ea5383489e32471
and5-component SBOM independently source/digest checked. Anonymous registry bytes/
SHA512/tag/source-workflow SLSA provenance and8signatures/8attestations verify.
Archive+registry each12 actual ESM/CJS cases, strict no-ambient declarations,
legacy roots/audit0 and19 native synthetic checks per Chromium/WebKit pass;8666
bytes/0external. Original32WAV/96turn/288emitted plus24 oversized-prefix vectors
per format match in both installs. No physical capture/echo/iPhone or cost proof.
See ../evidence/audio-prefix-release-verification.json.

### Retained final-block energy accounting (Task72)

When an active turn reaches its configured maximum within an incoming block,
only its retained prefix contributes to RMS/voiced/silence accounting. A loud
discarded suffix cannot satisfy the minimum retained speech duration; a quiet
discarded suffix cannot suppress qualifying retained speech. Existing finite
input validation still checks the whole bounded incoming block before any state
mutation. Idle/pre-roll/onset behavior, pause/minimum/maximum policy and exact
retained PCM bytes are unchanged. Synthetic loud/quiet discarded-tail controls
and an ordinary positive capped turn exercise this correction, not microphone,
STT, echo or physical-device performance.
