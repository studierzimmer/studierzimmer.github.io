/** Browser-only draft attachments are never an online source of portfolio media. */
const localHostname = typeof location === "undefined" ? "" : location.hostname.replace(/^\[|\]$/g, "");
export const PRIVATE_LOCAL_DRAFTS = import.meta.env.DEV &&
  (localHostname === "localhost" || localHostname === "::1" || /^127\.(?:\d{1,3}\.){2}\d{1,3}$/.test(localHostname));

// Enables the presentation, not access. The remote repository still checks
// the Portfolio session before reading its manifest or serving private files.
export const PRIVATE_PORTFOLIO_LAB = PRIVATE_LOCAL_DRAFTS || import.meta.env.VITE_PRIVATE_PORTFOLIO_REMOTE === "true";
