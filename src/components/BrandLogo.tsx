/**
 * Tintinopedia logo: a table tennis table seen from above, one half a chessboard.
 * The ball flies across the net and back in a loop (paused for reduced motion).
 */
const SQ = 22.5;
const SQ_H = 140 / 6;
const squares: { x: number; y: number }[] = [];
for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) squares.push({ x: 10 + c * SQ, y: 30 + r * SQ_H });

export function BrandLogo({ className, animate = true, title }: { className?: string; animate?: boolean; title?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <rect x="10" y="30" width="90" height="140" fill="#F5F3EE" />
      {squares.map((s) => (
        <rect key={`${s.x}-${s.y}`} x={s.x} y={s.y} width={SQ} height={SQ_H} fill="#14213D" />
      ))}
      <rect x="100" y="30" width="90" height="140" fill="#1F4FA3" />
      <line x1="100" y1="100" x2="190" y2="100" stroke="#F5F3EE" strokeWidth="3" />
      <rect x="10" y="30" width="180" height="140" fill="none" stroke="#F5F3EE" strokeWidth="6" />
      <line x1="100" y1="18" x2="100" y2="182" stroke="#F77F00" strokeWidth="7" strokeLinecap="round" />
      <circle cx="55" cy="128" r="14" fill="#F77F00" stroke="#F5F3EE" strokeWidth="3" className={animate ? "brand-ball" : undefined} transform={animate ? undefined : "translate(90 -56)"} />
    </svg>
  );
}
