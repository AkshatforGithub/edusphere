"use client";
import { useEffect, useState } from "react";

type Video = { provider: string; id?: string; url: string; duration_s: number };

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Stand-in player for the mock streaming provider: plays back at 20x so a demo can watch it finish. */
export default function MockPlayer({ video, title }: { video: Video; title: string }) {
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setT((x) => {
        if (x + 20 >= video.duration_s) {
          setPlaying(false);
          return video.duration_s;
        }
        return x + 20;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, video.duration_s]);

  const pct = (t / video.duration_s) * 100;
  return (
    <div className="rounded-2xl overflow-hidden bg-forest-dark text-paper">
      <div className="aspect-video relative grid place-items-center bg-[radial-gradient(circle_at_30%_20%,#2d6a4f,#1f3b2f_60%)]">
        <div className="absolute top-4 left-5 text-[11px] uppercase tracking-[0.14em] text-[#c9d8c9]">{video.provider} · {video.id}</div>
        <div className="text-center px-6">
          <div className="font-serif text-2xl md:text-3xl mb-4">{title}</div>
          <button onClick={() => (t >= video.duration_s ? (setT(0), setPlaying(true)) : setPlaying(!playing))}
            aria-label={playing ? "Pause" : "Play"}
            className="w-16 h-16 rounded-full bg-gold text-forest-dark text-2xl grid place-items-center mx-auto hover:scale-105 transition">
            {playing ? "❚❚" : "▶"}
          </button>
        </div>
      </div>
      <div className="px-5 py-3 flex items-center gap-4 text-sm">
        <span className="tabular-nums">{fmt(t)}</span>
        <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden"><div className="h-full bg-gold" style={{ width: `${pct}%` }} /></div>
        <span className="tabular-nums text-[#c9d8c9]">{fmt(video.duration_s)}</span>
      </div>
    </div>
  );
}
