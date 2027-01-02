import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor, render } from "@testing-library/react";

const trackSpy = vi.fn();
const uuidSpy = vi.fn(() => "session-test");

vi.stubGlobal("crypto", { randomUUID: uuidSpy });

vi.mock("@plasius/nfr", () => ({
  track: (...args: any[]) => trackSpy(...args),
}));

async function loadModules() {
  vi.doMock("../src/stores/global.store.js", async () => {
    const actual = await vi.importActual<any>("../src/stores/global.store.js");
    const store = actual.createGlobalVoiceStore({
      permission: "granted",
      transcript: "",
      partial: "",
      wantListening: false,
      listening: false,
    });
    return { ...actual, globalVoiceStore: store };
  });

  const intents = await import("../src/components/useVoiceIntents.js");
  const storeModule = await import("../src/stores/global.store.js");
  return { ...intents, store: storeModule.globalVoiceStore };
}

describe("useVoiceIntents", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    uuidSpy.mockClear();
  });

  it("prefers registered handlers over activate callbacks", async () => {
    const { useVoiceIntents, getRegisteredIntentNames, store } = await loadModules();
    const activate = vi.fn();
    const handler = vi.fn().mockReturnValue("success");

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({ origin: "shop", lang: "en-US", activate })
    );

    act(() =>
      result.current.registerVoiceIntents("shop", [
        { name: "cart.addItem", patterns: ["add to cart"], handler },
      ])
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "add to cart two" } });
    });

    await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          utterance: "add to cart two",
        },
      })
    );
    expect(activate).not.toHaveBeenCalled();
    expect(getRegisteredIntentNames("shop")).toContain("cart.addItem");
    expect(trackSpy).toHaveBeenCalledWith("ui.voice", expect.objectContaining({
      phase: "intent",
      intent: "cart.addItem",
    }));
    unmount();
  });

  it("routes each final utterance once, never replays accumulated commands or interim text", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const journal = vi.fn().mockReturnValue("success");
    const cancel = vi.fn().mockReturnValue("success");
    const activate = vi.fn().mockReturnValue("no-match");
    const { result } = renderHook(() => useVoiceIntents({ origin: "world", continuous: true, activate }));
    act(() => result.current.registerVoiceIntents("world", [
      { name: "journal.open", patterns: ["open journal"], handler: journal },
      { name: "action.cancel", patterns: ["cancel"], handler: cancel },
    ]));
    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open journal" } });
      store.dispatch({ type: "EVT/PARTIAL", payload: { text: "cancel" } });
    });
    expect(journal).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    act(() => {
      store.dispatch({ type: "EVT/FINAL", payload: { text: "cancel" } });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "cancel" } });
      store.dispatch({ type: "EVT/FINAL", payload: { text: " " } });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "I am only describing the weather" } });
      store.dispatch({ type: "INT/SET_VOLUME", payload: { volume: 0.5 } });
    });
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
    expect(journal).toHaveBeenCalledTimes(1);
    for (const call of cancel.mock.calls) {
      expect(call[0]).toEqual(expect.objectContaining({ params: { utterance: "cancel" } }));
    }
    expect(activate).toHaveBeenCalledTimes(1);
    expect(store.getState().transcript).toBe("open journal cancel cancel I am only describing the weather");
  });

  it("does not reinterpret retained transcript when a new hook mounts", async () => {
    const { useVoiceIntents, store } = await loadModules();
    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open journal" } });
      store.dispatch({ type: "EVT/END" });
    });
    const journal = vi.fn().mockReturnValue("success");
    const { result } = renderHook(() => useVoiceIntents({ origin: "world" }));
    act(() => {
      result.current.registerVoiceIntents("world", [{ name: "journal.open", patterns: ["open journal"], handler: journal }]);
      store.dispatch({ type: "INT/SET_VOLUME", payload: { volume: 0.5 } });
    });
    expect(journal).not.toHaveBeenCalled();
    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open journal" } });
    });
    await waitFor(() => expect(journal).toHaveBeenCalledTimes(1));
    expect(journal).toHaveBeenCalledWith(expect.objectContaining({params:{utterance:"open journal"}}));
  });

  it("dispatches the actual matched scope, not an unmatched same-name local handler", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const local = vi.fn().mockReturnValue("success");
    const global = vi.fn().mockReturnValue("success");
    const foreign = vi.fn().mockReturnValue("success");
    const { result } = renderHook(() => useVoiceIntents({ origin: "world", continuous: true, focusedPane: "map" }));
    act(() => {
      result.current.registerVoiceIntents("world", [{ name: "panel.open", patterns: ["open local"], scope: {focusedPanes:["map"]}, handler:local }]);
      result.current.registerVoiceIntents("elsewhere", [{ name: "panel.open", patterns: ["open shared"], handler:foreign }]);
      result.current.registerGlobalIntents([{ name: "panel.open", patterns: ["open shared"], handler:global }]);
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open shared" } });
    });
    await waitFor(() => expect(global).toHaveBeenCalledTimes(1));
    expect(local).not.toHaveBeenCalled(); expect(foreign).not.toHaveBeenCalled();
    act(() => store.dispatch({ type: "EVT/FINAL", payload: { text: "open local" } }));
    await waitFor(() => expect(local).toHaveBeenCalledTimes(1));
    expect(global).toHaveBeenCalledTimes(1);expect(foreign).not.toHaveBeenCalled();
  });

  it("cannot let a previous one-shot completion stop a newer capture", async () => {
    const { useVoiceIntents, store } = await loadModules();
    let finish!: (result: "success") => void;
    const handler = vi.fn(() => new Promise<"success">(resolve => { finish = resolve; }));
    const { result } = renderHook(() => useVoiceIntents({ origin: "world" }));
    act(() => {
      result.current.registerVoiceIntents("world", [{ name: "journal.open", patterns: ["open journal"], handler }]);
      result.current.start();
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open journal" } });
    });
    expect(handler).toHaveBeenCalledTimes(1);
    act(() => {
      store.dispatch({ type: "EVT/END" });
      result.current.start();
      store.dispatch({ type: "EVT/START" });
    });
    await act(async () => {finish("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(true);
  });

  it("does not stop capture on a completion from an obsolete focus or unmounted hook", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const finishes: Array<(result: "success") => void> = [];
    const handler = vi.fn(() => new Promise<"success">(resolve => finishes.push(resolve)));
    const { result,rerender,unmount } = renderHook(({pane}) => useVoiceIntents({ origin: "world", focusedPane:pane }), {initialProps:{pane:"map"}});
    act(() => {
      result.current.registerVoiceIntents("world", [{ name:"journal.open", patterns:["open journal"], handler }]);
      result.current.start();
      store.dispatch({type:"EVT/START"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    rerender({pane:"journal"});
    await act(async()=>{finishes[0]!("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(true);
    act(()=>store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}}));
    expect(finishes).toHaveLength(2);
    unmount();
    await act(async()=>{finishes[1]!("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(true);
  });

  it("keeps the final post-end flush and ignores a final before capture", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const handler = vi.fn().mockReturnValue("success");
    const { result } = renderHook(() => useVoiceIntents({origin:"world",continuous:true}));
    act(() => {
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]);
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).not.toHaveBeenCalled();
    act(() => {
      result.current.start();
      store.dispatch({type:"EVT/START"});
      result.current.stop();
      store.dispatch({type:"EVT/END"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({params:{utterance:"open journal"}}));
  });

  it("does not let a previous final completion stop a newer final in the same capture", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const finishes: Array<(result:"success")=>void>=[];
    const handler=vi.fn(()=>new Promise<"success">(resolve=>finishes.push(resolve)));
    const {result}=renderHook(()=>useVoiceIntents({origin:"world"}));
    act(()=>{
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]);
      result.current.start();store.dispatch({type:"EVT/START"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(finishes).toHaveLength(2);
    await act(async()=>{finishes[0]!("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(true);
    await act(async()=>{finishes[1]!("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(false);
  });

  it("does not use a replaced matching registration or stale final after reentrant telemetry", async () => {
    const {useVoiceIntents,store}=await loadModules();
    const old=vi.fn().mockReturnValue("success"),replacement=vi.fn().mockReturnValue("success");
    const activate=vi.fn().mockReturnValue("no-match");
    const {result}=renderHook(()=>useVoiceIntents({origin:"world",continuous:true,activate}));
    act(()=>{
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler:old}]);
      store.dispatch({type:"EVT/START"});
    });
    trackSpy.mockImplementationOnce(()=>{}).mockImplementationOnce(()=>{
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler:replacement}]);
    });
    act(()=>store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}}));
    expect(old).not.toHaveBeenCalled();expect(replacement).not.toHaveBeenCalled();expect(activate).not.toHaveBeenCalled();
    trackSpy.mockImplementationOnce(()=>{}).mockImplementationOnce(()=>store.dispatch({type:"REQ/START"}));
    act(()=>store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}}));
    expect(replacement).not.toHaveBeenCalled();expect(activate).not.toHaveBeenCalled();
  });

  it("still completes a current one-shot capture across ordinary callback rerenders", async () => {
    const {useVoiceIntents,store}=await loadModules();
    let finish!:(result:"success")=>void;
    const handler=vi.fn(()=>new Promise<"success">(resolve=>{finish=resolve;}));
    const {result,rerender}=renderHook(({activate})=>useVoiceIntents({origin:"world",activate}),{initialProps:{activate:()=>false}});
    act(()=>{
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]);
      result.current.start();store.dispatch({type:"EVT/START"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).toHaveBeenCalledTimes(1);
    rerender({activate:()=>false});
    await act(async()=>{finish("success");await Promise.resolve();});
    expect(store.getState().wantListening).toBe(false);
  });

  it("attaches to an already-listening capture and accepts its END then FINAL without replay", async () => {
    const {useVoiceIntents,store}=await loadModules();
    act(()=>{
      store.dispatch({type:"EVT/START"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    const handler=vi.fn().mockReturnValue("success");
    const {result}=renderHook(()=>useVoiceIntents({origin:"world",continuous:true}));
    act(()=>result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]));
    expect(handler).not.toHaveBeenCalled();
    // The remote engine ends the capture before its submitted STT final arrives.
    act(()=>{
      store.dispatch({type:"EVT/END"});
      store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({sessionId:"session-test",params:{utterance:"open journal"}}));
    expect(store.getState().transcript).toBe("open journal open journal");
  });

  it("fails closed on an attached active capture when a session ID cannot be generated", async () => {
    const {useVoiceIntents,store}=await loadModules();
    act(()=>store.dispatch({type:"EVT/START"}));
    const handler=vi.fn().mockReturnValue("success");
    vi.stubGlobal("crypto",undefined);
    try {
      const {result,unmount}=renderHook(()=>useVoiceIntents({origin:"world",continuous:true}));
      act(()=>result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]));
      expect(result.current.sessionId).toBeNull();
      expect(store.getState().lastError).toMatch(/randomUUID/);
      act(()=>{
        store.dispatch({type:"EVT/END"});
        store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
      });
      expect(handler).not.toHaveBeenCalled();
      unmount();
    } finally {
      vi.stubGlobal("crypto",{randomUUID:uuidSpy});
    }
  });

  it("switches to an already-listening store and accepts its END then FINAL without replay", async () => {
    const {useVoiceIntents,store}=await loadModules();
    const {createGlobalVoiceStore}=await import("../src/stores/global.store.js");
    const second=createGlobalVoiceStore({permission:"granted"});
    act(()=>{
      second.dispatch({type:"EVT/START"});
      second.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    const handler=vi.fn().mockReturnValue("success");
    const {result,rerender}=renderHook(({globalStore})=>useVoiceIntents({origin:"world",globalStore,continuous:true}),{initialProps:{globalStore:store}});
    act(()=>result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]));
    rerender({globalStore:second});
    expect(handler).not.toHaveBeenCalled();
    act(()=>{
      second.dispatch({type:"EVT/END"});
      second.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({sessionId:"session-test",params:{utterance:"open journal"}}));
    expect(second.getState().transcript).toBe("open journal open journal");
    expect(store.getState().transcript).toBe("");
  });

  it("does not replay a final from a new injected store and starts a distinct capture", async () => {
    const {useVoiceIntents,store}=await loadModules();
    const {createGlobalVoiceStore}=await import("../src/stores/global.store.js");
    const second=createGlobalVoiceStore({permission:"granted"});
    const handler=vi.fn().mockReturnValue("success");
    const {result,rerender}=renderHook(({globalStore})=>useVoiceIntents({origin:"world",globalStore,continuous:true}),{initialProps:{globalStore:store}});
    act(()=>{
      result.current.registerVoiceIntents("world",[{name:"journal.open",patterns:["open journal"],handler}]);
      store.dispatch({type:"EVT/START"});store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
      second.dispatch({type:"EVT/START"});second.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});second.dispatch({type:"EVT/END"});
    });
    expect(handler).toHaveBeenCalledTimes(1);
    rerender({globalStore:second});
    act(()=>second.dispatch({type:"INT/SET_VOLUME",payload:{volume:0.5}}));
    expect(result.current.sessionId).toBeNull();expect(handler).toHaveBeenCalledTimes(1);
    act(()=>{second.dispatch({type:"EVT/START"});second.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});});
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("matches a global regular-expression registration with no local origin", async () => {
    const {useVoiceIntents,store}=await loadModules();
    const handler=vi.fn().mockReturnValue("success");
    const foreign=vi.fn().mockReturnValue("success");
    const {result}=renderHook(()=>useVoiceIntents({continuous:true}));
    act(()=>{
      result.current.registerVoiceIntents("foreign",[{name:"journal.open",patterns:[/open journal/],handler:foreign}]);
      result.current.registerGlobalIntents([{name:"journal.open",patterns:[/^open journal$/i],handler}]);
      store.dispatch({type:"EVT/START"});store.dispatch({type:"EVT/FINAL",payload:{text:"open journal"}});
    });
    expect(handler).toHaveBeenCalledTimes(1);expect(foreign).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({origin:undefined,params:{utterance:"open journal"}}));
  });

  it("advances capture revisions when migrating from optional legacy state fields", async () => {
    await loadModules();
    const {createGlobalVoiceStore}=await import("../src/stores/global.store.js");
    const oldRequestStore=createGlobalVoiceStore({captureRevision:undefined});
    oldRequestStore.dispatch({type:"REQ/START"});
    expect(oldRequestStore.getState().captureRevision).toBe(1);
    const oldEngineStore=createGlobalVoiceStore({captureRevision:undefined});
    oldEngineStore.dispatch({type:"EVT/START"});
    expect(oldEngineStore.getState().captureRevision).toBe(1);
  });

  it("falls back to activate callback and stops when not continuous", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const activate = vi.fn().mockResolvedValue("no-match");
    const redact = vi.fn((t: string) => t.replace(/secret/i, "[redacted]"));

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({ origin: "page", interim: false, activate, redact })
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "search for secret shoes" } });
    });

    await waitFor(() => expect(activate).toHaveBeenCalledWith(
      "search.query",
      expect.objectContaining({ origin: "page" })
    ));

    await waitFor(() => expect(store.getState().wantListening).toBe(false));
    expect(redact).toHaveBeenCalled();
    expect(trackSpy).toHaveBeenCalledWith("ui.voice", expect.objectContaining({
      phase: "final",
      transcript: "search for [redacted] shoes",
    }));
    expect(uuidSpy).toHaveBeenCalled();
    result.current.unregisterVoiceIntents("page");
    unmount();
  });

  it("does not auto-start by default", async () => {
    const { useVoiceIntents, store } = await loadModules();

    renderHook(() => useVoiceIntents({ lang: "en-US" }));

    expect(store.getState().wantListening).toBe(false);
    expect(trackSpy).not.toHaveBeenCalledWith(
      "ui.voice",
      expect.objectContaining({ phase: "start" })
    );
  });

  it("auto-starts when enabled", async () => {
    const { useVoiceIntents, store } = await loadModules();

    renderHook(() => useVoiceIntents({ origin: "page", autoStart: true }));

    await waitFor(() => expect(store.getState().wantListening).toBe(true));
    expect(trackSpy).toHaveBeenCalledWith(
      "ui.voice",
      expect.objectContaining({ phase: "start", origin: "page" })
    );
  });

  it("falls back to global registered handlers when no origin-scoped handler exists", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const activate = vi.fn();
    const globalHandler = vi.fn().mockReturnValue("success");

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({ origin: "profile", lang: "en-US", activate })
    );

    act(() =>
      result.current.registerGlobalIntents([
        { name: "cart.addItem", patterns: ["add to cart"], handler: globalHandler },
      ])
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "add to cart three" } });
    });

    await waitFor(() => expect(globalHandler).toHaveBeenCalledTimes(1));
    expect(activate).not.toHaveBeenCalled();
    expect(trackSpy).toHaveBeenCalledWith("ui.voice", expect.objectContaining({
      phase: "intent",
      intent: "cart.addItem",
    }));
    unmount();
  });

  it("supports partial unregister while preserving other registered intents", async () => {
    const { useVoiceIntents, getRegisteredIntentNames } = await loadModules();

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({ origin: "shop", lang: "en-US" })
    );

    act(() =>
      result.current.registerVoiceIntents("shop", [
        { name: "cart.addItem", patterns: ["add"], handler: vi.fn() },
        { name: "cart.removeItem", patterns: ["remove"], handler: vi.fn() },
      ])
    );
    act(() =>
      result.current.registerGlobalIntents([
        { name: "help.open", patterns: ["help"], handler: vi.fn() },
      ])
    );

    expect(getRegisteredIntentNames("shop")).toEqual(
      expect.arrayContaining(["cart.addItem", "cart.removeItem", "help.open"])
    );

    act(() => result.current.unregisterVoiceIntents("shop", ["cart.removeItem"]));

    expect(getRegisteredIntentNames("shop")).toEqual(
      expect.arrayContaining(["cart.addItem", "help.open"])
    );
    expect(getRegisteredIntentNames("shop")).not.toEqual(
      expect.arrayContaining(["cart.removeItem"])
    );

    unmount();
  });

  it("lets non-spell cast commands fall through to more specific registered intents", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const { createSpellCastingIntent } = await import("../src/spellCasting.js");
    const genericCastHandler = vi.fn().mockReturnValue("success");

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({ origin: "arena", lang: "en-US" })
    );

    act(() =>
      result.current.registerVoiceIntents("arena", [
        createSpellCastingIntent(vi.fn().mockReturnValue("success")),
        {
          name: "spell.cast.fireball",
          patterns: ["cast fireball"],
          handler: genericCastHandler,
        },
      ])
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "cast fireball at goblin" } });
    });

    await waitFor(() => expect(genericCastHandler).toHaveBeenCalledTimes(1));
    expect(genericCastHandler).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          utterance: "cast fireball at goblin",
        },
      })
    );
    unmount();
  });

  it("routes only commands for the focused pane and allowed command families", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const statusHandler = vi.fn().mockReturnValue("success");
    const missionHandler = vi.fn().mockReturnValue("success");

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({
        origin: "player-system",
        focusedPane: "status",
        allowedCommandFamilies: ["status"],
      })
    );

    act(() =>
      result.current.registerVoiceIntents("player-system", [
        {
          name: "status.read",
          patterns: ["read status"],
          scope: { focusedPanes: ["status"], commandFamily: "status" },
          handler: statusHandler,
        },
        {
          name: "mission.open",
          patterns: ["open mission"],
          scope: { focusedPanes: ["missions"], commandFamily: "mission" },
          handler: missionHandler,
        },
      ])
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open mission" } });
    });

    await waitFor(() => expect(missionHandler).not.toHaveBeenCalled());

    act(() => {
      store.dispatch({ type: "EVT/FINAL", payload: { text: "read status" } });
    });

    await waitFor(() => expect(statusHandler).toHaveBeenCalledTimes(1));
    unmount();
  });

  it("fails closed to intents explicitly allowed in combat-safe mode", async () => {
    const { useVoiceIntents, store } = await loadModules();
    const safeHandler = vi.fn().mockReturnValue("success");
    const unsafeHandler = vi.fn().mockReturnValue("success");

    const { result, unmount } = renderHook(() =>
      useVoiceIntents({
        origin: "player-system",
        focusedPane: "status",
        combatSafe: true,
      })
    );

    act(() =>
      result.current.registerVoiceIntents("player-system", [
        {
          name: "status.combat",
          patterns: ["read combat status"],
          scope: {
            focusedPanes: ["status"],
            commandFamily: "status",
            allowInCombatSafe: true,
          },
          handler: safeHandler,
        },
        {
          name: "mission.open",
          patterns: ["open mission"],
          scope: { focusedPanes: ["status"], commandFamily: "mission" },
          handler: unsafeHandler,
        },
      ])
    );

    act(() => {
      store.dispatch({ type: "EVT/START" });
      store.dispatch({ type: "EVT/FINAL", payload: { text: "open mission" } });
    });
    await waitFor(() => expect(unsafeHandler).not.toHaveBeenCalled());

    act(() => {
      store.dispatch({ type: "EVT/FINAL", payload: { text: "read combat status" } });
    });
    await waitFor(() => expect(safeHandler).toHaveBeenCalledTimes(1));
    unmount();
  });
});

describe("VoiceIntents component", () => {
  it("registers and unregisters intents when toggled", async () => {
    const registerVoiceIntents = vi.fn();
    const unregisterVoiceIntents = vi.fn();
    const useVoiceIntentsMock = vi.fn(() => ({
      registerVoiceIntents,
      unregisterVoiceIntents,
    }));

    vi.doMock("../src/components/useVoiceIntents.js", async () => {
      const actual = await vi.importActual<any>("../src/components/useVoiceIntents.js");
      return {
        ...actual,
        useVoiceIntents: useVoiceIntentsMock,
      };
    });

    const { VoiceIntents } = await import("../src/components/voiceIntents.js");
    const { VoiceProvider } = await import("../src/components/voiceProvider.js");

    const intents = [
      { name: "hello", patterns: [/hello/], handler: vi.fn() },
    ];

    const { unmount, rerender } = render(
      <VoiceProvider>
        <VoiceIntents
          origin="demo"
          intents={intents}
          enabled
          focusedPane="status"
          combatSafe
          allowedCommandFamilies={["status"]}
        />
      </VoiceProvider>
    );

    expect(registerVoiceIntents).toHaveBeenCalledWith("demo", intents);
    expect(useVoiceIntentsMock).toHaveBeenCalledWith({
      focusedPane: "status",
      combatSafe: true,
      allowedCommandFamilies: ["status"],
    });

    rerender(
      <VoiceProvider>
        <VoiceIntents origin="demo" intents={intents} enabled={false} />
      </VoiceProvider>
    );
    expect(unregisterVoiceIntents).toHaveBeenCalledWith("demo", ["hello"]);

    unmount();
  });
});
