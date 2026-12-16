/**
 * Zero-JS GPU-composited Blush Atelier atmospheric light veils.
 * Replaces the 60fps canvas repaint loop that caused compositor thrashing
 * underneath frosted-glass backdrop-blur layers.
 */
export function HeroAtmosphereCanvas() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_22%_18%,rgba(250,247,242,0.34),transparent_70%),radial-gradient(ellipse_55%_45%_at_80%_25%,rgba(184,142,141,0.28),transparent_70%),radial-gradient(ellipse_65%_50%_at_50%_55%,rgba(255,255,255,0.22),transparent_70%)]"
    />
  );
}
