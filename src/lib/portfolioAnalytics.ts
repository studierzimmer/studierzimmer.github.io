export const PORTFOLIO_ANALYTICS_PATHS = ["/portfolio", "/private"] as const;
export const PORTFOLIO_ANALYTICS_TARGETS = {
  visit: "portfolio_visit", book_view: "portfolio_book_view", grid_view: "portfolio_grid_view", project_open: "portfolio_project_open", notebook_select: "portfolio_notebook_select",
} as const;
export type PortfolioInteraction = keyof typeof PORTFOLIO_ANALYTICS_TARGETS;
export interface PortfolioAnalyticsReport {
  from: string; to: string;
  visits: number; bookViews: number; gridViews: number; projectOpens: number; notebookSelections: number;
}
export interface PortfolioAnalyticsRow { session_id?: string | null; target_id?: string | null }
export function isPortfolioAnalyticsPath(path: string): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  return PORTFOLIO_ANALYTICS_PATHS.some((value) => value === clean);
}
export function buildPortfolioAnalyticsReport(rows: readonly PortfolioAnalyticsRow[], from: string, to: string): PortfolioAnalyticsReport {
  const sessions = new Set<string>();
  const result = { from, to, visits: 0, bookViews: 0, gridViews: 0, projectOpens: 0, notebookSelections: 0 };
  for (const row of rows) {
    if (row.target_id === PORTFOLIO_ANALYTICS_TARGETS.visit && row.session_id) sessions.add(row.session_id);
    else if (row.target_id === PORTFOLIO_ANALYTICS_TARGETS.book_view) result.bookViews++;
    else if (row.target_id === PORTFOLIO_ANALYTICS_TARGETS.grid_view) result.gridViews++;
    else if (row.target_id === PORTFOLIO_ANALYTICS_TARGETS.project_open) result.projectOpens++;
    else if (row.target_id === PORTFOLIO_ANALYTICS_TARGETS.notebook_select) result.notebookSelections++;
  }
  result.visits = sessions.size;
  return result;
}
export function portfolioAnalyticsLabel(value: string): string {
  const labels: Record<string, string> = { "/portfolio": "Portfolio", "/private": "Portfolio (private)", portfolio_visit: "Portfolio · visita", portfolio_book_view: "Portfolio · notebook", portfolio_grid_view: "Portfolio · griglia", portfolio_project_open: "Portfolio · progetto aperto", portfolio_notebook_select: "Portfolio · cambio notebook" };
  return labels[value] ?? value;
}
