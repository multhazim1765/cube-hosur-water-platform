const globalRt = globalThis as typeof globalThis & {
  cubeSubscribers?: Map<string, Set<() => void>>;
};

function map() {
  return (globalRt.cubeSubscribers ??= new Map<string, Set<() => void>>());
}

export function addSubscriber(name: string, fn: () => void) {
  const m = map();
  if (!m.has(name)) m.set(name, new Set());
  m.get(name)!.add(fn);
}

export function removeSubscriber(name: string, fn: () => void) {
  map().get(name)?.delete(fn);
}

export function notifySubscribers(name: string) {
  map().get(name)?.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}
