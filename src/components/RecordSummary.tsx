import type { RecordEvaluation } from "../types/nfl";

interface RecordSummaryProps {
  evaluation: RecordEvaluation;
}

export function RecordSummary({ evaluation }: RecordSummaryProps) {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-slate-800 gap-2">
        <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
          Weekly Performance Record
        </span>
        <span className="font-mono text-sm text-slate-300">
          Formula:{" "}
          <span className="text-emerald-400 font-bold">Won</span> -{" "}
          <span className="text-rose-400 font-bold">Loss</span> -{" "}
          <span className="text-emerald-300 font-bold">Winning</span> -{" "}
          <span className="text-rose-300 font-bold">Losing</span> -{" "}
          <span className="text-slate-400 font-bold">Unplayed</span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
        <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-lg p-2.5">
          <span className="block text-2xl font-black text-emerald-400">
            {evaluation.won}
          </span>
          <span className="text-xs font-semibold text-emerald-300 uppercase tracking-wide">
            Won
          </span>
        </div>

        <div className="bg-rose-950/40 border border-rose-800/60 rounded-lg p-2.5">
          <span className="block text-2xl font-black text-rose-400">
            {evaluation.loss}
          </span>
          <span className="text-xs font-semibold text-rose-300 uppercase tracking-wide">
            Loss
          </span>
        </div>

        <div className="bg-emerald-900/20 border border-emerald-700/40 rounded-lg p-2.5">
          <span className="block text-2xl font-black text-emerald-300">
            {evaluation.winning}
          </span>
          <span className="text-xs font-semibold text-emerald-300/80 uppercase tracking-wide">
            Winning (Live)
          </span>
        </div>

        <div className="bg-rose-900/20 border border-rose-700/40 rounded-lg p-2.5">
          <span className="block text-2xl font-black text-rose-300">
            {evaluation.losing}
          </span>
          <span className="text-xs font-semibold text-rose-300/80 uppercase tracking-wide">
            Losing (Live)
          </span>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-slate-800/60 border border-slate-700 rounded-lg p-2.5">
          <span className="block text-2xl font-black text-slate-300">
            {evaluation.unplayed}
          </span>
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
            Unplayed
          </span>
        </div>
      </div>
    </section>
  );
}
