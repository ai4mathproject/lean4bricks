# Lean WebAssembly runtime

The downloaded Emscripten glue, Wasm compiler and packed Init library are a build of
[cauli/lean4, commit 62b6a229](https://github.com/cauli/lean4/tree/62b6a2291302d4bbeace37642a066b7510d0145c), based on
[Lean 4](https://github.com/leanprover/lean4). The reproducible mirror is
[live-codes/browser-lean at a8aed095](https://github.com/live-codes/browser-lean/tree/a8aed095534e67061e2626b94e8e69193099091d/public/lean-wasm).
The production worker and the Node harness use the fork’s documented Emscripten initialization
sequence and compiler ABI as demonstrated by [cauli/lean4-wasm-in-browser](https://github.com/cauli/lean4-wasm-in-browser).
Lean is licensed under Apache-2.0. See LICENSE-Lean and LICENSES-bundled for upstream notices.

The browser and CI load the same precompiled proof-observation macros from
`runtime/trace-module.mjs`. Regenerate them with `node scripts/build-trace-pack.mjs`
after fetching the pinned Wasm. Compiling those macros from source on every traced
proof exceeded the call stack in a constrained V8 worker, even on the first tutorial.

The bundled Wasm reports Lean 4.33.0 through `#eval Lean.versionString`. The Wasm includes Lean’s
C++ reference kernel compiled with Emscripten. The port's [kernel directory](https://github.com/cauli/lean4/tree/62b6a2291302d4bbeace37642a066b7510d0145c/src/kernel)
matches the [upstream sources at ecf55de0](https://github.com/leanprover/lean4/tree/ecf55de08b9d855e749f80c491c6f294dd307e60/src/kernel).
Its compile entry point
also powers the proof editor's cursor inspection. Lean parses the proof and reports tactic states
at source ranges; the separate whole-proof check determines course completion.

Hosts such as GitHub Pages can establish cross-origin isolation through the bundled
[coi-serviceworker v0.1.7](https://github.com/gzuidhof/coi-serviceworker/tree/7b1d2a092d0d2dd2b7270b6f12f13605de26f214).
This copy also falls back to navigation-entry state for the reload guard when session storage is unavailable. It is served under the game's own URL prefix. See LICENSE-coi-serviceworker for the MIT license.
