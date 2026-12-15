import { PORTFOLIO_ANALYTICS_TARGETS, type PortfolioInteraction } from "@/lib/portfolioAnalytics";
import { trackAnalyticsEvent } from "@/services/analyticsTracker";

/** Fixed action only: no content/path/ID arguments. Central consent, exclusion
 * and async send-race protections remain unchanged. */
export async function trackPortfolioInteraction(action: PortfolioInteraction, ownerOrAuthPending = false): Promise<boolean> {
  if (ownerOrAuthPending || !Object.prototype.hasOwnProperty.call(PORTFOLIO_ANALYTICS_TARGETS, action)) return false;
  return trackAnalyticsEvent({ eventName: "navigation_click", path: "/portfolio", targetType: "interface", targetId: PORTFOLIO_ANALYTICS_TARGETS[action] });
}
