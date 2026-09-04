import type { ReactElement } from 'react'

/*
 * The Trenball mascots — bear for the pair that pays on an early bust, bull for
 * the pair that pays on a run.
 *
 * Both are inline SVG — no network, no image files — drawn entirely in
 * `currentColor` so the parent's side tone paints them and light mode needs no
 * second copy. Silhouettes are a low-opacity fill of the same colour, which
 * keeps them legible on a white card and on a near-black one.
 */

export function BearArt(): ReactElement {
  return (
    <svg
      viewBox="0 0 120 112"
      className="h-20 w-auto"
      role="img"
      aria-label="Bear, the downside of the market"
    >
      <g
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Round ears â€” the fastest way to read "bear" and not "bull". */}
        <circle cx="31" cy="34" r="14" />
        <circle cx="89" cy="34" r="14" />
        <ellipse cx="60" cy="64" rx="34" ry="31" />
        <ellipse cx="60" cy="80" rx="18" ry="13" strokeWidth="3" />
      </g>
      <g fill="currentColor">
        <circle cx="31" cy="34" r="6" fillOpacity="0.4" />
        <circle cx="89" cy="34" r="6" fillOpacity="0.4" />
        <circle cx="47" cy="58" r="4.2" />
        <circle cx="73" cy="58" r="4.2" />
        <ellipse cx="60" cy="74" rx="6.5" ry="4.5" />
      </g>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
        {/* Muzzle line and a downturned mouth. */}
        <path d="M60 78.5v5" />
        <path d="M60 83.5q-6 5-11.5 1" />
        <path d="M60 83.5q6 5 11.5 1" />
        {/* Brows low at the nose: a scowl, and it points down like the trend. */}
        <path d="M38 46l14 6" strokeWidth="4" />
        <path d="M82 46l-14 6" strokeWidth="4" />
      </g>
    </svg>
  )
}

export function BullArt(): ReactElement {
  return (
    <svg
      viewBox="0 0 120 112"
      className="h-20 w-auto"
      role="img"
      aria-label="Bull, the upside of the market"
    >
      <g
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Horns sweep out and up â€” the whole silhouette points skyward. */}
        <path d="M32 44C15 41 8 27 14 15c11 7 17 9 23 12Z" />
        <path d="M88 44c17-3 24-17 18-29-11 7-17 9-23 12Z" />
        <ellipse cx="24" cy="60" rx="10" ry="6.5" transform="rotate(-20 24 60)" strokeWidth="3" />
        <ellipse cx="96" cy="60" rx="10" ry="6.5" transform="rotate(20 96 60)" strokeWidth="3" />
        <path d="M60 32c18 0 29 12 29 28 0 15-7 25-15 30-5 3-9 5-14 5s-9-2-14-5c-8-5-15-15-15-30 0-16 11-28 29-28Z" />
        <ellipse cx="60" cy="82" rx="17" ry="12" strokeWidth="3" />
      </g>
      <g fill="currentColor">
        <circle cx="48" cy="60" r="4.2" />
        <circle cx="72" cy="60" r="4.2" />
        <ellipse cx="53" cy="81" rx="3.2" ry="4" />
        <ellipse cx="67" cy="81" rx="3.2" ry="4" />
      </g>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
        {/* Nose ring, hung off the muzzle. */}
        <circle cx="60" cy="96" r="7.5" />
        <path d="M39 50l14 5" strokeWidth="4" />
        <path d="M81 50l-14 5" strokeWidth="4" />
      </g>
    </svg>
  )
}
