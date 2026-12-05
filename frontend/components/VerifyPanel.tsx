"use client";

import { sepoliaTxUrl, type RoundTimeline } from "@/lib/events";

type Props = {
  path: readonly boolean[]; // 6 booleans, true = RIGHT was safe
  imposterSeat: number;
  timeline: RoundTimeline;
};

export function VerifyPanel({ path, imposterSeat, timeline }: Props) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
      <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">Verify fairness</div>
      <p className="mt-2 text-xs text-[#a9bcd9]">
        Generated onchain with encrypted randomness. Nobody, including the creator, could see it before the end.
      </p>

      <div className="mt-4">
        <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">Safe path</div>
        <ol className="mt-2 grid grid-cols-6 gap-2">
          {path.map((right, i) => (
            <li key={i} className="rounded-md border border-white/10 bg-black/30 p-2 text-center">
              <div className="text-[10px] text-[#8ea3c2]">Row {i + 1}</div>
              <div className="mt-1 text-xs font-medium">{right ? "RIGHT" : "LEFT"}</div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">Imposter</div>
          <div className="mt-1 text-sm font-medium">Seat #{imposterSeat}</div>
        </div>
        <div className="flex flex-col items-end gap-1 text-right text-[11px]">
          {timeline.createdTx ? <TxLink label="created" url={sepoliaTxUrl(timeline.createdTx)} /> : null}
          {timeline.startedTx ? <TxLink label="started" url={sepoliaTxUrl(timeline.startedTx)} /> : null}
          {timeline.finishedTx ? <TxLink label="finished" url={sepoliaTxUrl(timeline.finishedTx)} /> : null}
        </div>
      </div>
    </div>
  );
}

function TxLink({ label, url }: { label: string; url?: string }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-[#7fd3e8] underline-offset-2 hover:underline">
      {label} ↗
    </a>
  );
}
