// Menu data for the Noodle Wheel storefront. Prices in integer cents (SGD).
// Names and prices follow the approved original.
const NOODLES = ['Mee Pok', 'Mee Kia', 'Kway Teow'];
const SHARED = '../shared/img/';

export const menu = [
  {
    id: 'specialty', name: 'Ah Ma Specialty Noodle', price: 480, cats: ['signatures'],
    bowl: `${SHARED}bowl-specialty.webp`,
    desc: 'Mee pok tossed in Ah Ma’s chilli with minced pork, fishballs, crispy shallots and spring onion.',
    noodles: NOODLES, styles: ['Dry', 'Soup'], extras: true,
  },
  {
    id: 'meesua', name: 'Scallop Mee Sua', price: 620, cats: ['signatures'],
    bowl: `${SHARED}bowl-meesua.webp`,
    desc: 'Fine mee sua tossed with seared scallops, minced pork and crispy shallots.',
    noodles: ['Mee Sua'], styles: ['Dry'], extras: true,
  },
  {
    id: 'laksa', name: 'Ah Ma Laksa', price: 500, cats: ['signatures'],
    bowl: `${SHARED}bowl-laksa.webp`,
    desc: 'Prawns, fishcake and tau pok in a fragrant coconut curry broth.',
    noodles: ['Laksa noodles'], styles: ['Soup'], extras: true,
  },
  {
    id: 'fishballsoup', name: 'Fishball Soup', price: 300, cats: ['sides'],
    photo: `${SHARED}card-fishball.webp`, w: 702, h: 340,
    desc: 'Handmade fishballs and pork meatballs in a clear, comforting broth.',
    styles: ['Soup'], extras: true, recommend: true,
  },
  {
    id: 'lemontea', name: 'Iced Lemon Tea', price: 200, cats: ['drinks'],
    photo: `${SHARED}iced-lemon-tea.svg`, w: 400, h: 200,
    desc: 'Freshly brewed tea with lemon, served over ice.',
    customisable: false, chilli: false, recommend: true,
  },
];

export const categories = [
  { id: 'all', label: 'All' },
  { id: 'signatures', label: 'Signatures' },
  { id: 'sides', label: 'Sides' },
  { id: 'drinks', label: 'Drinks' },
];

export const wheel = ['specialty', 'meesua', 'laksa'];

export const outlets = [
  { name: 'Wisma Atria', area: 'Orchard Road' },
  { name: 'Jurong Point', area: 'Jurong West' },
  { name: 'Parkway Parade', area: 'Marine Parade' },
];

export const areas = ['Orchard / River Valley', 'Novena / Newton', 'Tiong Bahru / Outram', 'Marine Parade / Katong', 'Bedok / Tampines', 'Jurong / Boon Lay'];
