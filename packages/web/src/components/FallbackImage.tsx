import { useEffect, useState } from "react";

/**
 * An image that tries each URL in turn when one fails to load (game art hot-linked from
 * Steam/IGDB/RAWG goes missing now and then), then shows `fallback` instead of a broken icon.
 */
export function FallbackImage({
  sources,
  fallback = null,
  className,
  alt = "",
  lazy = true,
}: {
  sources: Array<string | null | undefined>;
  fallback?: React.ReactNode;
  /** A class, or one per source index (e.g. portrait cover vs. wide header). */
  className?: string | ((index: number) => string | undefined);
  alt?: string;
  lazy?: boolean;
}) {
  const urls = [...new Set(sources.filter((s): s is string => !!s))];
  const key = urls.join("\n");
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [key]);
  const src = urls[index];
  if (!src) return <>{fallback}</>;
  return (
    <img
      key={src}
      src={src}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      referrerPolicy="no-referrer"
      className={typeof className === "function" ? className(index) : className}
      onError={() => setIndex((i) => (urls[i] === src ? i + 1 : i))}
    />
  );
}
