// Company marks for the ssych components' renderIcon slot: the real mark on a disc in the
// brand's colour. The glyphs in public/marks are single-path drawings from simple-icons
// (CC0); the marks stay the trademarks of their owners. Cash is a dollar sign.

const BRAND: Record<string, { disc: string; glyph: string }> = {
  AAPL: { disc: "color-mix(in srgb, var(--foreground) 14%, transparent)", glyph: "var(--foreground)" },
  MSFT: { disc: "#00a4ef", glyph: "white" },
  GOOGL: { disc: "#4285f4", glyph: "white" },
  AMZN: { disc: "#ff9900", glyph: "black" },
  SPOT: { disc: "#1db954", glyph: "black" },
  SNAP: { disc: "#fffc00", glyph: "black" },
  NVDA: { disc: "#76b900", glyph: "black" },
  TSLA: { disc: "#cc0000", glyph: "white" },
  META: { disc: "#0467df", glyph: "white" },
  SMCI: { disc: "#151f6d", glyph: "white" },
  NFLX: { disc: "#e50914", glyph: "white" },
};

export const stockIcon = (symbol: string, size: number) => {
  const b = BRAND[symbol.toUpperCase()];
  const box = { width: size, height: size };
  if (!b) {
    return (
      <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full bg-foreground/[0.14] font-semibold text-foreground/80" style={{ ...box, fontSize: size * 0.5 }}>
        $
      </span>
    );
  }
  const url = `url(/marks/${symbol.toLowerCase()}.svg)`;
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full" style={{ ...box, background: b.disc }}>
      <span style={{ width: "58%", height: "58%", background: b.glyph, maskImage: url, WebkitMaskImage: url, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" }} />
    </span>
  );
};
