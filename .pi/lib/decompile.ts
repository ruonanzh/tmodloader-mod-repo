// Adapted from sts2-mod-repo/.pi/lib/proc.ts. Pi may load several copies of this module.
const chainSlot = Symbol.for("tmodloader-mod-repo.dump.chains");
const host = globalThis as typeof globalThis & {
  [chainSlot]?: Map<string, Promise<unknown>>;
};
const chains = (host[chainSlot] ??= new Map<string, Promise<unknown>>());
export function serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  chains.set(key, next);
  const cleanup = () => {
    if (chains.get(key) === next) chains.delete(key);
  };
  next.then(cleanup, cleanup);
  return next;
}
