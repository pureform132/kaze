/* KAZE · iconografía propia, trazo limpio 24×24 */
(function () {
  const P = {
    wind: '<path d="M3 8h10.5a3 3 0 1 0-2.8-4"/><path d="M3 12h16.5a3.2 3.2 0 1 1-3 4.2"/><path d="M3 16h8a2.8 2.8 0 1 1-2.6 3.8"/>',
    logo: '<path d="M4 8.5h9.2a2.8 2.8 0 1 0-2.6-3.7"/><path d="M4 12h13.4a3 3 0 1 1-2.7 4.3"/><path d="M4 15.5h6.4a2.6 2.6 0 1 1-2.4 3.6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    forward: '<path d="M9 5l7 7-7 7"/>',
    reload: '<path d="M20 11a8 8 0 1 0-2.2 6.2"/><path d="M20 4v7h-7"/>',
    stop: '<path d="M6 6l12 12M18 6L6 18"/>',
    home: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M9.8 19.5v-5.7h4.4v5.7"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.3 4 5.2 4 8.5s-1.4 6.2-4 8.5c-2.6-2.3-4-5.2-4-8.5s1.4-6.2 4-8.5z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>',
    shield: '<path d="M12 3.2l7.5 2.9v5.6c0 4.4-2.9 7.9-7.5 9.6-4.6-1.7-7.5-5.2-7.5-9.6V6.1L12 3.2z"/><path d="M8.8 12.2l2.2 2.2 4.3-4.5"/>',
    search: '<circle cx="11" cy="11" r="6.8"/><path d="M16.2 16.2L20.5 20.5"/>',
    star: '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 17l-5.3 2.7 1.1-5.8L3.5 9.8l5.9-.8L12 3.6z"/>',
    starFill: '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 17l-5.3 2.7 1.1-5.8L3.5 9.8l5.9-.8L12 3.6z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    minimize: '<path d="M5 12h14"/>',
    maximize: '<rect x="5.5" y="5.5" width="13" height="13" rx="2.2"/>',
    restore: '<rect x="4.5" y="8" width="11.5" height="11.5" rx="2"/><path d="M8 8V6.5A2 2 0 0 1 10 4.5h7.5a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H16"/>',
    more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    menu: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
    air: '<path d="M12 3.8v16.4M3.8 12h16.4M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8"/><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/>',
    boosts: '<path d="M3.5 8h11.8a3 3 0 1 0-2.8-4"/><path d="M3.5 12h16.5a3.1 3.1 0 1 1-2.9 4.1"/><path d="M3.5 16h7.2a2.7 2.7 0 1 1-2.5 3.8"/>',
    break: '<path d="M5 20h14"/><path d="M7 20v-7.5h10V20"/><path d="M8.5 12.5c0-3 1.4-5 3.5-6.5 2.1 1.5 3.5 3.5 3.5 6.5"/><path d="M12 6V3.4"/>',
    soundscapes: '<path d="M3 12c2.2 0 2.2-6 4.5-6s2.3 12 4.6 12 2.4-9 4.7-9 2.2 5 4.2 5"/>',
    notes: '<path d="M5 4.5h10.5L19 8v11.5H5z"/><path d="M15.2 4.5V8.3H19"/><path d="M8.2 12.2h7.6M8.2 15.6h5.2"/>',
    bookmarks: '<path d="M7 4.5h10v15.2l-5-3.4-5 3.4V4.5z"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4.5v4.6h4.6"/><path d="M12 7.8V12l3 1.8"/>',
    downloads: '<path d="M12 4v10.5M7.8 10.6L12 14.8l4.2-4.2"/><path d="M4.5 18.5h15"/>',
    pinboards: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13.5v6M13.5 16.5h6"/>',
    flow: '<path d="M20.5 3.5L3.8 10.2l5.7 2.2 2.2 5.7 8.8-14.6z"/><path d="M9.5 12.4L20.5 3.5"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3M11 12h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><circle cx="9" cy="12" r="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8.2 8.2 0 1 0 10 10z"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.8 7l.9 12.2h8.6L17.2 7"/><path d="M10.2 10.5v5.5M13.8 10.5v5.5"/>',
    edit: '<path d="M4.5 19.5l.9-4.3L16.2 4.4a2 2 0 0 1 2.9 0l.5.5a2 2 0 0 1 0 2.9L8.8 18.6l-4.3.9z"/><path d="M14.4 6.2l3.4 3.4"/>',
    external: '<path d="M13 5h6v6M19 5l-9 9"/><path d="M18 14.5v4.2H5.3V5.7H10"/>',
    play: '<path d="M8 5.5l10.5 6.5L8 18.5v-13z" fill="currentColor" stroke="linejoin"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="2.6"/>',
    check: '<path d="M5 12.5l4.6 4.6L19 7.4"/>',
    chevronRight: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
    chevronLeft: '<path d="M15 5.5L8.5 12 15 18.5"/>',
    chevronDown: '<path d="M5.5 9L12 15.5 18.5 9"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.3 2"/>',
    volume: '<path d="M4.5 9.8h3.2L12 6v12l-4.3-3.8H4.5z"/><path d="M15.6 9a4.3 4.3 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/>',
    volumeOff: '<path d="M4.5 9.8h3.2L12 6v12l-4.3-3.8H4.5z"/><path d="M16 9.5l4.5 5M20.5 9.5L16 14.5"/>',
    camera: '<path d="M4 8.2h3.2l1.5-2.2h6.6l1.5 2.2H20v10.3H4z"/><circle cx="12" cy="13.2" r="3.2"/>',
    printer: '<path d="M7 8V4.5h10V8"/><rect x="4" y="8" width="16" height="8.5" rx="2"/><path d="M7 14h10v5.5H7z"/>',
    code: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5l-3 14"/>',
    sparkles: '<path d="M11 3.5l1.6 4.7 4.7 1.6-4.7 1.6L11 16.1l-1.6-4.7-4.7-1.6 4.7-1.6L11 3.5z"/><path d="M18.2 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
    eye: '<path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z"/><circle cx="12" cy="12" r="2.7"/>',
    folder: '<path d="M3.5 6.5h6l2 2.2h9v9.8h-17z"/>',
    upload: '<path d="M12 16V5.5M8 9.3L12 5.3l4 4"/><path d="M4.5 18.5h15"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.2 6.2"/><path d="M20 4v7h-7"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 10.5v5.5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
    alert: '<path d="M12 4l8.5 15H3.5L12 4z"/><path d="M12 10v4.2"/><circle cx="12" cy="16.5" r=".9" fill="currentColor" stroke="none"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
    link: '<path d="M10.2 13.8a4.2 4.2 0 0 0 6 0l2.3-2.3a4.2 4.2 0 0 0-6-6l-1.2 1.2"/><path d="M13.8 10.2a4.2 4.2 0 0 0-6 0l-2.3 2.3a4.2 4.2 0 0 0 6 6l1.2-1.2"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M6.5 10h1M10 10h1M13.5 10h1M17 10h1M6.5 13.5h1M10 13.5h4M16.5 13.5h1"/>',
    zap: '<path d="M13 3L5 13.2h6L10 21l8-10.4h-6L13 3z"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="3"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    pin: '<path d="M9 4h6l-1 5 3.5 3.5H6.5L10 9 9 4z"/><path d="M12 12.5V20"/>',
    send: '<path d="M4 11.5L20 4l-5.5 16-3.3-6.2L4 11.5z"/><path d="M11.2 13.8L20 4"/>',
    arrowUpRight: '<path d="M7 17L17 7M9 7h8v8"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2.2-.9 2.2-2 0-1.4-1-1.8-1-3 0-1.2 1-2 2.4-2h1.6a3.3 3.3 0 0 0 3.3-3.3C20.5 6.2 16.8 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="7.6" r="1" fill="currentColor" stroke="none"/><circle cx="14.3" cy="7.3" r="1" fill="currentColor" stroke="none"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z"/>',
    layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5 12 4z"/><path d="M4.5 12.2L12 16.2l7.5-4M4.5 15.6L12 19.6l7.5-4"/>',
    leaf: '<path d="M5 19c0-8.5 5-14 14.5-14 0 9.5-5.5 14.5-14.5 14z"/><path d="M5 19c3.5-4.5 7-7.5 11.5-9.5"/>',
    waver: '<path d="M3 9.5c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0 4.3-2.2 6.5 0M3 14.5c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0 4.3-2.2 6.5 0"/>',
    copy: '<rect x="8" y="8" width="11.5" height="11.5" rx="2.5"/><path d="M16 8V6.5A2 2 0 0 0 14 4.5H6.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H8"/>',
    logout: '<path d="M10 4.5H5.5v15H10"/><path d="M9 12h11M16.5 8.5L20 12l-3.5 3.5"/>',
    minimize2: '<path d="M5 12h14"/>',
    puzzle: '<path d="M9.5 7.8V5.6a2.2 2.2 0 0 1 4.4 0v2.2h2.5a1.4 1.4 0 0 1 1.4 1.4v2.6h-1.7a2.1 2.1 0 1 0 0 4.2h1.7v2.6a1.4 1.4 0 0 1-1.4 1.4h-2.8v-1.8a2.1 2.1 0 1 0-4.2 0V20H6.6a1.4 1.4 0 0 1-1.4-1.4v-3h1.6a2.1 2.1 0 1 0 0-4.2H5.2v-2.2a1.4 1.4 0 0 1 1.4-1.4h2.9z"/>',
    import: '<path d="M12 4.5v10.5M8 11.2l4 4 4-4"/><path d="M4.5 15.5v2.8a1.2 1.2 0 0 0 1.2 1.2h12.6a1.2 1.2 0 0 0 1.2-1.2v-2.8"/>',
    timer: '<circle cx="12" cy="13.2" r="7.3"/><path d="M12 9.4v3.8l2.6 1.6"/><path d="M9.5 3.5h5M12 3.5v2.4"/>',
    command: '<path d="M9 6.5a2.3 2.3 0 1 0-2.3 2.3H17a2.3 2.3 0 1 0-2.3-2.3v11a2.3 2.3 0 1 0 2.3-2.3H6.7A2.3 2.3 0 1 0 9 17.5v-11z"/>',
    target: '<circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6"/>',
    eraser: '<path d="M9 19.5h11"/><path d="M4.9 14.3l8.1-8.1a2 2 0 0 1 2.8 0l2 2a2 2 0 0 1 0 2.8L10.4 19H7.7l-2.8-2.8a1.3 1.3 0 0 1 0-1.9z"/><path d="M9.3 9.8l5 5"/>',
    activity: '<path d="M3.5 12.5h4l2.5-6.5 4 12 2.5-5.5h4"/>',
    mount: '<path d="M2.5 19.5l6.2-10 2.3 3.4 2.5-5.9 8 12.5z"/><path d="M8.7 9.5l1.6 2.3 1.2-1.6 1.2 2.1"/>',
  };

  window.KazeIcons = P;
  window.icon = function (name, size, extraClass) {
    const body = P[name] || P.info;
    const s = size || 18;
    return `<svg class="k-icon ${extraClass || ''}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  };
  window.KAZE_LOGO_SVG = `<svg class="k-logo-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="3" y="3" width="58" height="58" rx="19" fill="url(#kazeLogoBg)"/>
    <rect x="3.6" y="3.6" width="56.8" height="56.8" rx="18.4" stroke="rgba(255,255,255,.85)" stroke-width="1.2"/>
    <path d="M15 24h13.2a4.2 4.2 0 1 0-3.9-5.6" stroke="#2f5d6b" stroke-width="4.3" stroke-linecap="round"/>
    <path d="M15 33h19.4a4.5 4.5 0 1 1-4.1 6.4" stroke="url(#kazeLogoWind)" stroke-width="4.3" stroke-linecap="round"/>
    <path d="M15 42h9.2a3.8 3.8 0 1 1-3.5 5.3" stroke="#6f9785" stroke-width="4.3" stroke-linecap="round"/>
    <circle cx="46" cy="17" r="2.8" fill="#7cb6c2"/>
    <defs>
      <linearGradient id="kazeLogoBg" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
        <stop stop-color="#fbfdfc"/><stop offset="1" stop-color="#cfe3e8"/>
      </linearGradient>
      <linearGradient id="kazeLogoWind" x1="15" y1="30" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop stop-color="#3f7e8e"/><stop offset="1" stop-color="#7cb6c2"/>
      </linearGradient>
    </defs>
  </svg>`;
})();
