export function TickerLogo({ ticker, size = "md" }: { ticker: string; size?: "sm" | "md" }) {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) return null;
  const px = size === "sm" ? 16 : 32;
  const dims = size === "sm" ? "h-4 w-4 rounded" : "h-8 w-8 rounded-lg";
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}`}
      alt=""
      width={px}
      height={px}
      className={`ticker-mark shrink-0 object-contain ${dims}`}
      onError={(event) => event.currentTarget.remove()}
    />
  );
}
