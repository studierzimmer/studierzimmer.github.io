export interface PrivateNotebookMemory {
  epoch: number;
  selectedId: string;
  pages: Record<string, number>;
}

let memory: PrivateNotebookMemory | null = null;

/** Document-memory only: never store capabilities, media URLs or public keys.
 * A lock/unlock/expiry changes the nonsecret epoch; a refresh reloads this module. */
export function getPrivateNotebookMemory(epoch: number): PrivateNotebookMemory {
  if (!memory || memory.epoch !== epoch) memory = { epoch, selectedId: "portfolio-default", pages: Object.create(null) };
  return memory;
}
