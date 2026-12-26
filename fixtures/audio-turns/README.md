# Independent audio-turn consumer

Build/pack the package with lifecycle scripts disabled into an isolated temporary
directory. Copy that archive as adapter.tgz and every committed fixture file into
that directory, then rename package.template.json to package.json. Install with
npm install --ignore-scripts --no-audit --no-fund against the public registry
without owner credentials; compare every installed archive member byte-for-byte.
Run npm audit and node --test consumer.mjs consumer.cjs. Copy consumer.mts to
consumer.cts and use the owning package's TypeScript compiler with
--project tsconfig.fixture.json. No repository source alias is permitted.

Run node browser.mjs and BROWSER_ENGINE=webkit node browser.mjs after installing
the normal Playwright WebKit binary. CHROMIUM can select a Chrome executable
instead of the default macOS path. The fixture serves only its installed optional
entry on an owned ephemeral loopback port and closes it in finally. It uses native
OfflineAudioContext-generated synthetic samples, never a microphone or model.
Record entry bytes, external request count, runtime/type/audit results and archive
SHA256. This does not qualify physical phone permission, echo rejection, playback,
speech quality or hosting cost. Approved production CD and registry/provenance/
signature/actual-consumer qualification remain required before adoption.
