import type { CSSProperties } from "react";
import "./quiet-loading.css";

/** Visual loading is intentionally text-free; status remains accessible. */
export default function QuietLoadingIndicator({ progress, label = "Loading", className = "" }: { progress?: number; label?: string; className?: string }) {
  const known = typeof progress === "number" && Number.isFinite(progress);
  const value = known ? Math.max(0, Math.min(100, progress)) : undefined;
  return <span className={`quiet-loading ${known ? "is-determinate" : ""} ${className}`} role="progressbar" aria-label={label} aria-valuemin={known ? 0 : undefined} aria-valuemax={known ? 100 : undefined} aria-valuenow={value} style={known ? { "--quiet-loading-progress": value! / 100 } as CSSProperties : undefined}><span aria-hidden="true" /></span>;
}
