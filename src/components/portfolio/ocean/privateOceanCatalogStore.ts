import { useSyncExternalStore } from "react";
import { PRIVATE_PORTFOLIO_LAB } from "@/lib/privatePortfolioLab";
import type { PrivateCatalogEntry } from "./privateCatalog";

export interface PrivateOceanCatalogConfig {
  entries: PrivateCatalogEntry[];
  epoch: number;
  seed: string | number;
  onOpen: (entry: PrivateCatalogEntry) => void;
  onNearChange: (entry: PrivateCatalogEntry | null) => void;
  paused?: boolean;
  detailKey?: string;
  entrance?: () => number;
}
let current: PrivateOceanCatalogConfig | null = null;
const listeners = new Set<() => void>();
export function setPrivateOceanCatalog(config: PrivateOceanCatalogConfig | null): void {
  current = PRIVATE_PORTFOLIO_LAB && config && Number.isFinite(config.epoch) && Array.isArray(config.entries) ? {
    entries: [...config.entries], epoch: config.epoch, seed: config.seed, detailKey: config.detailKey,
    onOpen: config.onOpen, onNearChange: config.onNearChange, paused: Boolean(config.paused),
    entrance: typeof config.entrance === "function" ? config.entrance : undefined,
  } : null;
  // Synchronous notification lets the mounted scene conceal/dispose before a
  // queued React commit. Auth tokens/Blob URLs never belong in this store.
  [...listeners].forEach(listener => listener());
}
export function getPrivateOceanCatalog(): PrivateOceanCatalogConfig | null { return current; }
export function subscribePrivateOceanCatalog(listener: () => void): () => void { listeners.add(listener); return () => listeners.delete(listener); }
export function usePrivateOceanCatalog(): PrivateOceanCatalogConfig | null {
  return useSyncExternalStore(subscribePrivateOceanCatalog, getPrivateOceanCatalog, () => null);
}
