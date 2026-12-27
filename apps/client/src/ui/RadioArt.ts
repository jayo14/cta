/** A mark and a colour for each station on the dial, drawn on a 24 × 24 grid. */
const S = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
export const STATION_ART: Record<string, { tint: string; svg: string }> = {
  lagoon: { tint: '#35b6c9', svg: S('M3 9c2-2.4 4-2.4 6 0s4 2.4 6 0 4-2.4 6 0M3 14c2-2.4 4-2.4 6 0s4 2.4 6 0 4-2.4 6 0M7 4.5h10M3 19c2-2.4 4-2.4 6 0s4 2.4 6 0 4-2.4 6 0') },
  laststop: { tint: '#f2b600', svg: S('M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5V17H4zM4 11.5h16M9.5 5v6.5M14.5 5v6.5M7.5 17v2M16.5 17v2M7 14.2h.01M17 14.2h.01') },
  veranda: { tint: '#e07b39', svg: S('M14 10 20 4M18 3l3 3M12.6 9.2c1.6 1 2.4 2.4 1.9 3.8-.3.9-.1 1.6.2 2.3.8 2-1 4.9-3.9 5.2-3.6.4-7.3-3.3-6.9-6.9.3-2.9 3.2-4.7 5.2-3.9.7.3 1.4.5 2.3.2.4-.1.8-.4 1.2-.7zM9.3 14.7h.01') },
  party: { tint: '#d6457a', svg: S('M7 4h10M7 20h10M7 4c0 3 3.5 5 3.5 8S7 17 7 20M17 4c0 3-3.5 5-3.5 8s3.5 5 3.5 8M9 4.5l5.5 15M15 4.5l-5.5 15') },
  longsong: { tint: '#7ec24a', svg: S('M3 12h11M14 12c3 0 5-2 7-5v10c-2-3-4-5-7-5zM6 12v3.5h6V12M7.5 9.5V12M9.5 9.5V12M11.5 9.5V12') },
  sunday: { tint: '#b58cf0', svg: S('M5 20V11a7 7 0 0 1 14 0v9zM12 4v16M5 13h14') },
  nightclass: { tint: '#6f8dfb', svg: S('M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5zM16.5 5.5h3l-3 3.5h3') },
  linkroad: { tint: '#4fd08a', svg: S('M12 7c-2.5-1.7-5.5-2-8.5-1.5v12c3-.5 6-.2 8.5 1.5 2.5-1.7 5.5-2 8.5-1.5v-12C17.5 5 14.5 5.3 12 7zM12 7v12') },
  mine: { tint: '#f4f1ea', svg: S('M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z') },
  off: { tint: '#c9c9c9', svg: S('M12 3.5v8M7.3 6.5a7 7 0 1 0 9.4 0') },
};
export const stationMark = (id: string) => { const a = STATION_ART[id] ?? STATION_ART.mine; return `<svg viewBox="0 0 24 24" style="color:${a.tint}" aria-hidden="true">${a.svg}</svg>`; };
