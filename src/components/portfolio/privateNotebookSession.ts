export interface PrivateNotebookMemory {
  epoch: number;
  selectedId: string;
  pages: Record<string, number>;
  gridPage: number;
}

let currentEpoch: number | null = null;
const sections = new Map<string, PrivateNotebookMemory>();

/** Document-memory only: never store capabilities, media URLs or public keys.
 * A lock/unlock/expiry changes the nonsecret epoch; a refresh reloads this module. */
export function getPrivateNotebookMemory(epoch: number, sectionId = "portfolio-notebooks"): PrivateNotebookMemory {
  if (currentEpoch !== epoch) {
    sections.clear();
    currentEpoch = epoch;
  }
  let memory = sections.get(sectionId);
  if (!memory) {
    memory = { epoch, selectedId: "portfolio-default", pages: Object.create(null), gridPage: 0 };
    sections.set(sectionId, memory);
  }
  return memory;
}
