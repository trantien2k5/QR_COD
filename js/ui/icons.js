/* Thư viện SVG icon phong cách SF Symbols (mỏng, sắc nét, đồng bộ iOS) */

const base = (size, path, sw = 1.9) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const icons = {
  uploadPhoto: (s = 20) =>
    base(s, `<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.6"/><path d="M21 15l-4.5-4.5a2 2 0 0 0-2.8 0L6 18"/>`),
  folder: (s = 20) =>
    base(s, `<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.2h7.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>`),
  paste: (s = 19) =>
    base(s, `<rect x="8" y="2" width="8" height="4" rx="1.5"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>`),
  play: (s = 18) =>
    base(s, `<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>`),
  check: (s = 16) =>
    base(s, `<path d="M20 6L9 17l-5-5"/>`, 2.3),
  checkCircle: (s = 18) =>
    base(s, `<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>`),
  warning: (s = 18) =>
    base(s, `<path d="M12 3.5l9.5 16.5H2.5L12 3.5z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none"/>`),
  close: (s = 16) =>
    base(s, `<path d="M18 6L6 18M6 6l12 12"/>`, 2.2),
  chevronRight: (s = 16) =>
    base(s, `<path d="M9 6l6 6-6 6"/>`, 2.1),
  chevronDown: (s = 14) =>
    base(s, `<path d="M6 9l6 6 6-6"/>`, 2.2),
  search: (s = 16) =>
    base(s, `<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>`, 2),
  arrowRight: (s = 16) =>
    base(s, `<path d="M5 12h14M13 6l6 6-6 6"/>`, 2.1),
  refresh: (s = 16) =>
    base(s, `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`, 2),
  copy: (s = 16) =>
    base(s, `<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`),
  download: (s = 18) =>
    base(s, `<path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>`),
  upload: (s = 18) =>
    base(s, `<path d="M12 15V3m0 0L8 7m4-4l4 4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>`),
  trash: (s = 18) =>
    base(s, `<path d="M3 6h18M8 6V4a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 4v2m3 0l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>`),
  database: (s = 18) =>
    base(s, `<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.66 3.58 3 8 3s8-1.34 8-3v-13"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/>`),
  shield: (s = 15) =>
    base(s, `<path d="M12 3l7.5 3.2v5.3c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6.2L12 3z"/><path d="M9 12l2 2 4-4"/>`),
  qr: (s = 28) =>
    base(s, `<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3v1.5M14 19.5h1.5V21"/>`),
  bolt: (s = 16) =>
    base(s, `<polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/>`),
  // Tab bar icons
  tabOrders: (s = 22) =>
    base(s, `<rect x="3.5" y="4" width="17" height="16" rx="3.5"/><path d="M8 9h8M8 13h5M8 16.5h3"/>`, 1.8),
  tabLog: (s = 22) =>
    base(s, `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3.2 2"/>`, 1.8),
  tabReport: (s = 22) =>
    base(s, `<path d="M4.5 19.5h15"/><rect x="6" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6.5" width="3" height="10.5" rx="1"/><rect x="15" y="13.5" width="3" height="3.5" rx="1"/>`, 1.8),
  tabSettings: (s = 22) =>
    base(s, `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`, 1.7),
  palette: (s = 17) =>
    base(s, `<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="13" cy="8.5" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="11.5" r="1" fill="currentColor" stroke="none"/><path d="M12 16.5c1.5 0 2.5-.8 2.5-1.8 0-.9-.7-1.4-1.8-1.4h-.7a2 2 0 0 1-2-2"/>`),
  plus: (s = 18) =>
    base(s, `<path d="M12 5v14M5 12h14"/>`, 2.2),
  undo: (s = 16) =>
    base(s, `<path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>`, 2),
  fileText: (s = 17) =>
    base(s, `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>`),
  bank: (s = 16) =>
    base(s, `<path d="M3 9.5L12 4l9 5.5"/><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7"/><path d="M3 20h18"/>`),
};
