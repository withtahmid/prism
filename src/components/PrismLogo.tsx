export function PrismLogo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="pl-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#181e30" />
          <stop offset="1" stopColor="#0b0e14" />
        </linearGradient>
        <linearGradient id="pl-glass" x1="26" y1="14" x2="40" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9db4ff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#5fd4d0" stopOpacity="0.10" />
        </linearGradient>
        <linearGradient id="pl-edge" x1="20" y1="14" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a9bcff" />
          <stop offset="1" stopColor="#5fd4d0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#pl-bg)" />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="#2e3852" strokeWidth="1.5" opacity="0.7" />
      <path d="M7 38.5 L25.5 31.5" stroke="#eef1f9" strokeWidth="4.5" strokeLinecap="round" opacity="0.18" />
      <path d="M7 38.5 L25.5 31.5" stroke="#eef1f9" strokeWidth="2.2" strokeLinecap="round" opacity="0.92" />
      <g strokeWidth="2.7" strokeLinecap="round">
        <path d="M37.5 29.5 L57 14" stroke="#b48eff" />
        <path d="M37.5 29.5 L57.5 23" stroke="#7c9eff" />
        <path d="M37.5 29.5 L58 32" stroke="#5fd4d0" />
        <path d="M37.5 29.5 L57.5 41" stroke="#7fd88f" />
        <path d="M37.5 29.5 L57 50" stroke="#f2a45c" />
      </g>
      <path d="M32 11 L46.5 44.5 L17.5 44.5 Z" fill="url(#pl-glass)" stroke="url(#pl-edge)" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  )
}
