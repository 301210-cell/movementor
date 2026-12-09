// MoveMentor logo: a white king inside the coach's teal speech bubble, with a gold "good move" spark.
export function LogoIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="70 80 370 370" aria-hidden="true">
      <path
        d="M140 84 H372 A64 64 0 0 1 436 148 V312 A64 64 0 0 1 372 376 H214 L128 440 L148 376 H140 A64 64 0 0 1 76 312 V148 A64 64 0 0 1 140 84 Z"
        fill="#2ec4b6"
      />
      <g fill="#ffffff">
        <rect x="246" y="108" width="20" height="54" rx="4" />
        <rect x="228" y="122" width="56" height="20" rx="4" />
        <path d="M222 204 C218 176 236 160 256 160 C276 160 294 176 290 204 Z" />
        <rect x="208" y="200" width="96" height="20" rx="8" />
        <path d="M226 220 H286 L306 300 H206 Z" />
        <rect x="190" y="298" width="132" height="28" rx="10" />
      </g>
      <path d="M378 120 L386 140 L406 148 L386 156 L378 176 L370 156 L350 148 L370 140 Z" fill="#f4b942" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoIcon size={34} />
      <span className="wordmark-text">
        Move<span className="accent">Mentor</span>
      </span>
    </span>
  );
}
