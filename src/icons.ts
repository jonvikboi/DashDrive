const paths: Record<string, string> = {
  nitro: '<path d="m4 8 8-5 8 5m-16 6 8-5 8 5m-16 6 8-5 8 5" stroke-width="2.7"/>',
  roads: '<path d="M3 20 8.5 4m7 0L21 20M12 4v2m0 4v3m0 4v3"/>',
  check: '<path d="m5 12 4.5 4.5L19 7" stroke-width="2.5"/>',
  sound: '<path d="M11 4 5.7 9H3v6h2.7l5.3 5zM15 8a5.6 5.6 0 0 1 0 8M18 4.8a10 10 0 0 1 0 14.4"/>',
  mute: '<path d="M11 4 5.7 9H3v6h2.7l5.3 5zM16 9l6 6m0-6-6 6"/>',
  keyboard:
    '<rect x="1.5" y="5" width="21" height="14" rx="2"/><path d="M5 9h.3M8.4 9h.3m3.2 0h.3m3.2 0h.3m3.1 0h.3M5 12.1h.3m3.1 0h.3m3.2 0h.3m3.2 0h.3m3.1 0h.3M8.2 15.4h7.6"/>',
  expand: '<path d="M8.8 3.5H3.5v5.3m11.7-5.3h5.3v5.3m-17 6.4v5.3h5.3m6.4 0h5.3v-5.3"/>',
  contract: '<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3.6" stroke-linecap="butt"/>',
  play: '<path d="M6 4v16l13-8z" fill="currentColor"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  settings:
    '<path d="M3 6h8m5 0h5M3 12h3m5 0h10M3 18h10m5 0h3"/><circle cx="13.5" cy="6" r="2.5"/><circle cx="8.5" cy="12" r="2.5"/><circle cx="15.5" cy="18" r="2.5"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.6"/><path d="m2.8 10.4 6.7 1.4m5 0 6.7-1.4M12 15v6"/>',
  moon: '<path d="M20 15A9 9 0 0 1 9 4a8.8 8.8 0 1 0 11 11Z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.6 1.6m10.8 10.8L19 19M5 19l1.6-1.6M17.4 6.6 19 5"/>',
  cloud:
    '<path d="M7 19a5 5 0 1 1 .45-9.98A6.2 6.2 0 0 1 19.3 11 4.1 4.1 0 0 1 18 19z"/><path d="M2 9a6 6 0 0 1 7-4"/>',
  sunset: '<path d="M2 17h20M5 21h14M7 17a5 5 0 0 1 10 0M2 11l2 1m16 0 2-1M12 9V2M9 6l3 3 3-3"/>',
  lights: '<path d="M14 5c10-.5 10 14 0 14h-2a22 22 0 0 1 0-14zM2 6h6M2 10h6M2 14h6M2 18h6"/>',
  hazards: '<path d="M12 3 1.9 20.4h20.2zM12 9l-4.1 7h8.2z"/>',
  wipers: '<path d="M1 8q11-8 22 0l-5 10q-6-3-12 0zM12 17l6-9M9 20h6"/>',
  lightbar:
    '<path d="M2 18h20M4 18l1-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2l1 7M12 9v9M12 2v3M3 4l2 2m16-2-2 2"/><path class="red-lens" stroke="none" d="M7 11h4v5H6z"/><path class="blue-lens" stroke="none" d="M13 11h4l1 5h-5z"/>',
  pulse: '<path d="M2 16h3V7h5v9h4V7h5v9h3"/>',
  horn: '<path d="M3 10h6l8-5v14l-8-5H3zM9 14l2 6H7l-2-6M20 9q3 3 0 6"/>',
  left: '<path d="m3 12 9-8v5h9v6h-9v5z"/>',
  right: '<path d="m21 12-9-8v5H3v6h9v5z"/>',
  ignition: '<path d="M12 2v9M6.2 5.6a8.5 8.5 0 1 0 11.6 0"/>',
  brake:
    '<circle cx="12" cy="12" r="7"/><path d="M12 8v5m0 2.6v.1M4.5 4.4a11 11 0 0 0 0 15.2m15-15.2a11 11 0 0 1 0 15.2"/>',
  gas: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M10.5 6v12m3-12v12"/>',
  arrowL: '<path d="m15.5 5-7 7 7 7" stroke-width="2.5"/>',
  arrowR: '<path d="m8.5 5 7 7-7 7" stroke-width="2.5"/>',
  pad: '<path d="M7 6h10c4.4 0 6.5 13 3 13-2 0-3.5-4-5-4H9c-1.5 0-3 4-5 4C.5 19 2.6 6 7 6Zm-1 5h4m-2-2v4m7-2h.1m2.8-1.5h.1"/>',
}
export function icon(name: string) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' +
    paths[name] +
    '</svg>'
  )
}
