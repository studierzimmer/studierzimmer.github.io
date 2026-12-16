import type { PortfolioAnalyticsReport } from "@/services/analyticsRepository";
import type { CSSProperties } from "react";
import QuietLoadingIndicator from "@/components/QuietLoadingIndicator";

interface Props {
  rangeDays: number; report: PortfolioAnalyticsReport | null; loading: boolean; error: string | null; onRefresh: () => void;
  className?: string; style?: CSSProperties;
}
/** Aggregate counters only: the report contains no notebook/project identity. */
export default function AdminPortfolioTraffic({ rangeDays, report, loading, error, onRefresh, className = "", style }: Props) {
  const metrics = [["VISITE / SESSIONI", report?.visits], ["VISTA NOTEBOOK", report?.bookViews], ["VISTA GRIGLIA", report?.gridViews], ["PROGETTI APERTI", report?.projectOpens], ["CAMBI NOTEBOOK", report?.notebookSelections]] as const;
  return <section className={`${className} mt-6 border border-black/20 p-4 sm:p-6`} style={style} aria-busy={loading} aria-label="Statistiche Portfolio">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-[17px]">PORTFOLIO</h2><p className="mt-2 text-[12px] text-black/55">/portfolio · /private · ultimi {rangeDays} giorni</p></div><button type="button" className="min-h-[44px] border border-black/30 px-3 text-[12px] disabled:opacity-40" disabled={loading} onClick={onRefresh}>{loading ? <QuietLoadingIndicator label="Refreshing Portfolio statistics" /> : "Aggiorna Portfolio"}</button></div>
    {error && <p className="mt-4 text-[13px] text-red-700" role="alert">{error}</p>}
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{metrics.map(([label, count]) => <article key={label} className="min-w-0 border border-black/15 p-3"><h3 className="text-[10px] leading-relaxed text-black/55">{label}</h3><p className="mt-3 text-[26px] leading-none">{count == null ? "—" : new Intl.NumberFormat("it-IT").format(count)}</p></article>)}</div>
    <p className="mt-4 max-w-3xl text-[12px] leading-relaxed text-black/55">Sessioni con consenso, non persone uniche. Dati da questa versione in poi: nessun recupero retroattivo. Sono registrate soltanto azioni generiche, mai titoli, nomi, ID o immagini dei contenuti privati. Amministratore, editing, sviluppo e browser esclusi non vengono conteggiati.</p>
    {report && <p className="mt-2 text-[11px] text-black/45">Dati dal {new Date(report.from).toLocaleDateString("it-IT")} al {new Date(report.to).toLocaleDateString("it-IT")}{loading || error ? " · ultimo report disponibile" : ""}</p>}
  </section>;
}
