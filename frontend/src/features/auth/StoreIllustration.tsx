// A simple store illustration drawn as SVG, in the blue style of the design.
// It is decoration only, so it is hidden from screen readers.
export default function StoreIllustration({ className }: { className?: string }) {
  // The awning has 5 stripes: blue, white, blue, white, blue.
  const stripeWidth = 25.6
  const stripes = Array.from({ length: 5 }, (_, i) => 56 + i * stripeWidth)

  return (
    <svg viewBox="0 0 240 190" className={className} aria-hidden="true">
      {/* Soft shadow on the ground */}
      <ellipse cx="120" cy="174" rx="92" ry="9" fill="#BFDBFE" opacity="0.6" />

      {/* Leaves on both sides */}
      <path d="M38 152 C18 112 28 80 52 68 C62 100 58 132 38 152Z" fill="#DBEAFE" />
      <path d="M202 152 C222 112 212 80 188 68 C178 100 182 132 202 152Z" fill="#DBEAFE" />

      {/* Shop front */}
      <rect x="62" y="58" width="116" height="108" rx="6" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2" />

      {/* Awning: dark bar on top, then striped scallops */}
      <rect x="56" y="22" width="128" height="12" rx="6" fill="#1D4ED8" />
      {stripes.map((x, i) => (
        <path
          key={x}
          d={`M${x} 34 H${x + stripeWidth} V56 A${stripeWidth / 2} ${stripeWidth / 2} 0 0 1 ${x} 56 Z`}
          fill={i % 2 === 0 ? '#2563EB' : '#FFFFFF'}
          stroke="#BFDBFE"
          strokeWidth="1"
        />
      ))}

      {/* Round window with a person */}
      <circle cx="120" cy="118" r="34" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="3" />
      <circle cx="120" cy="110" r="10" fill="#2563EB" />
      <path d="M100 142 C100 128 110 122 120 122 C130 122 140 128 140 142 Z" fill="#2563EB" />

      {/* Blue "+" badge */}
      <circle cx="148" cy="146" r="13" fill="#2563EB" stroke="#FFFFFF" strokeWidth="3" />
      <path d="M148 140 V152 M142 146 H154" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />

      {/* Base */}
      <rect x="52" y="164" width="136" height="8" rx="4" fill="#BFDBFE" />

      {/* Sparkle lines, top right */}
      <path
        d="M198 26 l6 -10 M208 38 l10 -6 M210 54 l12 -2"
        stroke="#2563EB"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}