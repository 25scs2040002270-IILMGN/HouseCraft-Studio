import "fake-indexeddb/auto";

if (typeof globalThis.PointerEvent === "undefined" && typeof MouseEvent !== "undefined") {
  globalThis.PointerEvent = MouseEvent as unknown as typeof PointerEvent;
}
