// Simple line icons for navigation and controls.
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const Icon = {
  home: () => (<svg {...base}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>),
  play: () => (<svg {...base}><path d="M9 4h6l-1 4h-4z" /><path d="M8 8h8l1 12H7z" /><path d="M5 20h14" /></svg>),
  puzzle: () => (<svg {...base}><path d="M10 3h4v3a2 2 0 1 0 4 0V5h3v6h-2a2 2 0 1 0 0 4h2v6h-6v-2a2 2 0 1 0-4 0v2H5v-6h2a2 2 0 1 0 0-4H5V5h5z" /></svg>),
  learn: () => (<svg {...base}><path d="M2 8l10-5 10 5-10 5z" /><path d="M6 10v5c3 3 9 3 12 0v-5" /></svg>),
  review: () => (<svg {...base}><circle cx="11" cy="11" r="7" /><path d="M21 21l-5-5" /><path d="M8 11h6M11 8v6" /></svg>),
  stats: () => (<svg {...base}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>),
  settings: () => (<svg {...base}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>),
  friend: () => (<svg {...base}><circle cx="8" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M2 20c0-3.5 2.7-6 6-6s6 2.5 6 6M14 15c3.5-1 7 1 7 5" /></svg>),
  flip: () => (<svg {...base}><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" /></svg>),
  first: () => (<svg {...base}><path d="M6 5v14M18 6l-7 6 7 6z" /></svg>),
  prev: () => (<svg {...base}><path d="M15 6l-6 6 6 6" /></svg>),
  next: () => (<svg {...base}><path d="M9 6l6 6-6 6" /></svg>),
  last: () => (<svg {...base}><path d="M18 5v14M6 6l7 6-7 6z" /></svg>),
  flag: () => (<svg {...base}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>),
  handshake: () => (<svg {...base}><path d="M3 12l4-4 4 2 3-2 3 1 4 4-4 4-3-1-3 2-4-2z" /></svg>),
  undo: () => (<svg {...base}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>),
  lock: () => (<svg {...base} width={18} height={18}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>),
  check: () => (<svg {...base} width={18} height={18}><path d="M5 12l5 5 9-10" /></svg>),
  speaker: () => (<svg {...base} width={16} height={16}><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>),
  bulb: () => (<svg {...base} width={18} height={18}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>),
  retry: () => (<svg {...base} width={18} height={18}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>),
  eye: () => (<svg {...base} width={18} height={18}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>),
  close: () => (<svg {...base} width={18} height={18}><path d="M6 6l12 12M18 6L6 18" /></svg>),
};
