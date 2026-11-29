// Figures hand-drawn from the engine's own values (lib/audio/engine.ts
// PRESET_VALUES) and the export format table (192/320/1411 kbps). They anchor
// long section runs and carry facts the copy states.

export function SpeedFigure() {
  const rows: { name: string; v: number; accent?: boolean }[] = [
    { name: "Slowed + reverb", v: 0.8, accent: true },
    { name: "Nightcore", v: 1.25 },
    { name: "Sped up", v: 1.2 },
    { name: "Daycore", v: 0.85 },
    { name: "Bass boost", v: 1.0 },
  ];
  const x0 = 168;
  const w = (v: number) => ((v - 0.5) / 1.0) * 360;
  return (
    <figure className="srv-fig">
      <svg viewBox="0 0 560 200" aria-hidden="true">
        <line
          x1={x0 + 180}
          y1={22}
          x2={x0 + 180}
          y2={182}
          stroke="#6E857C"
          strokeDasharray="3 3"
        />
        <text x={x0 + 180} y={12} textAnchor="middle" fontSize="12" fill="#A9BDB4">
          1.0×
        </text>
        {rows.map((r, i) => {
          const y = 30 + i * 32;
          return (
            <g key={r.name}>
              <text x={0} y={y + 13} fontSize="13" fontWeight="600" fill="#F1ECE0">
                {r.name}
              </text>
              <rect
                x={x0}
                y={y}
                width={w(r.v)}
                height={16}
                rx={4}
                fill={r.accent ? "#F2B84B" : "#7FB6A4"}
              />
              <text x={548} y={y + 13} textAnchor="end" fontSize="12.5" fill="#A9BDB4">
                {r.v.toFixed(2)}×
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        The speed each preset applies, with the original 1.0× marked — every other dial
        stays yours to adjust.
      </figcaption>
    </figure>
  );
}

export function FormatsFigure() {
  const rows: { name: string; tag: string; kb: number; accent?: boolean }[] = [
    { name: "MP3 192 kbps", tag: "Free", kb: 192, accent: true },
    { name: "MP3 320 kbps", tag: "Pro", kb: 320 },
    { name: "WAV 1411 kbps", tag: "Pro", kb: 1411 },
  ];
  const x0 = 190;
  const maxW = 300;
  return (
    <figure className="srv-fig">
      <svg viewBox="0 0 560 150" aria-hidden="true">
        {rows.map((r, i) => {
          const y = 18 + i * 42;
          const bw = (r.kb / 1411) * maxW;
          return (
            <g key={r.name}>
              <text x={0} y={y + 14} fontSize="13" fontWeight="600" fill="#F1ECE0">
                {r.name}{" "}
                <tspan fill={r.accent ? "#F2B84B" : "#7FB6A4"}>{r.tag}</tspan>
              </text>
              <rect x={x0} y={y} width={bw} height={18} rx={4} fill={r.accent ? "#F2B84B" : "#7FB6A4"} />
              <text
                x={x0 + bw + 8}
                y={y + 14}
                fontSize="12.5"
                fill="#A9BDB4"
              >
                {r.kb} kbps
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        Data one second of audio takes at each export, drawn to scale: the free MP3
        192 kbps download beside Pro&rsquo;s 320 kbps and WAV.
      </figcaption>
    </figure>
  );
}
