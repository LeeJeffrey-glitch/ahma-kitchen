// Inline SVG icons (currentColor). Decorative: aria-hidden.
const svg = (d, extra = '') => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${extra}>${d}</svg>`;
const s = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

export const icons = {
  pin: svg(`<path ${s} d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle ${s} cx="12" cy="10" r="2.4"/>`),
  bag: svg(`<path ${s} d="M5.5 8h13l-1 12.5h-11z"/><path ${s} d="M9 10V7a3 3 0 0 1 6 0v3"/>`),
  scooter: svg(`<circle ${s} cx="6" cy="17" r="2.5"/><circle ${s} cx="18" cy="17" r="2.5"/><path ${s} d="M8.5 17h6.5l2-6h-4M13 6h3l1.5 5M3.5 13.5h6l1 3.5"/>`),
  shop: svg(`<path ${s} d="M4 10v10h16V10M3 10l1.6-5h14.8L21 10z"/><path ${s} d="M10 20v-5h4v5"/>`),
  trash: svg(`<path ${s} d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>`),
  close: svg(`<path ${s} d="M6 6l12 12M18 6 6 18"/>`),
  left: svg(`<path ${s} d="M19 12H5M11 6l-6 6 6 6"/>`),
  right: svg(`<path ${s} d="M5 12h14M13 6l6 6-6 6"/>`),
  menu: svg(`<path ${s} d="M4 7h16M4 12h16M4 17h16"/>`),
  search: svg(`<circle ${s} cx="11" cy="11" r="6.5"/><path ${s} d="m16 16 4 4"/>`),
  clock: svg(`<circle ${s} cx="12" cy="12" r="8.5"/><path ${s} d="M12 7.5V12l3 2"/>`),
  info: svg(`<circle ${s} cx="12" cy="12" r="9"/><path ${s} d="M12 11v5.5M12 7.6v.2"/>`),
  check: svg(`<path ${s} d="m5 12.5 4.5 4.5L19 7.5"/>`),
  chevron: svg(`<path ${s} d="m7 10 5 5 5-5"/>`),
  plus: svg(`<path ${s} d="M12 5v14M5 12h14"/>`),
  minus: svg(`<path ${s} d="M5 12h14"/>`),
};
