// Menu data for the Modern Heritage storefront. Prices in integer cents (SGD).
// Names, Chinese names, prices and grid order follow the approved original.
const NOODLES = ['Mee Pok', 'Mee Kia', 'Kway Teow'];
const SHARED = '../shared/img/';

export const menu = [
  {
    id: 'fishball', name: 'Ah Ma Fishball Noodle', cn: '阿嬤魚圓麵', price: 450, cats: ['noodles'],
    photo: `${SHARED}card-fishball.webp`, w: 702, h: 340,
    desc: 'Bouncy handmade fishballs and pork meatballs with springy noodles, dry or in clear broth.',
    noodles: NOODLES, styles: ['Soup', 'Dry'], extras: true,
  },
  {
    id: 'specialty', name: 'Ah Ma Specialty Noodle', cn: '阿嬤特制肉脞麵', price: 550, cats: ['noodles'],
    photo: 'assets/card-specialty.webp', w: 660, h: 340,
    desc: 'Our house bak chor mee: noodles tossed in Ah Ma’s chilli with braised meat, minced pork and crispy shallots.',
    noodles: NOODLES, styles: ['Dry', 'Soup'], extras: true,
  },
  {
    id: 'laksa', name: 'Ah Ma Laksa', cn: '阿嬤叻沙', price: 500, cats: ['signatures', 'noodles'],
    photo: 'assets/card-laksa.webp', w: 662, h: 340, bowl: `${SHARED}bowl-laksa.webp`,
    desc: 'Prawns, fishcake and noodles in a fragrant coconut curry broth.',
    noodles: ['Laksa noodles'], styles: ['Soup'], extras: true,
  },
  {
    id: 'meesua', name: 'Signature Scallop Dry Mee Sua', cn: '招牌扇貝干撈面線', price: 620, cats: ['signatures', 'noodles'],
    photo: 'assets/card-meesua.webp', w: 702, h: 340, bowl: `${SHARED}bowl-meesua.webp`,
    desc: 'Fine noodles tossed with seared scallops, minced pork and crispy shallots.',
    noodles: ['Mee Sua'], styles: ['Dry'], extras: true,
  },
  {
    id: 'yuanyang', name: 'Yuan Yang Noodles', cn: '招牌鴛鴦麵', price: 680, cats: ['signatures', 'noodles'],
    photo: 'assets/card-yuanyang.webp', w: 840, h: 420,
    desc: 'Springy mee pok, fishballs and meatballs in clear broth.',
    noodles: NOODLES, styles: ['Soup', 'Dry'], extras: true,
  },
  {
    id: 'lemontea', name: 'Iced Lemon Tea', cn: '冰檸檬茶', price: 200, cats: ['drinks'],
    photo: `${SHARED}iced-lemon-tea.svg`, w: 400, h: 200, illustration: true,
    desc: 'Freshly brewed tea with lemon, served over ice.',
    customisable: false, chilli: false, recommend: true,
  },
];

export const categories = [
  { id: 'all', label: 'All' },
  { id: 'signatures', label: 'Signatures' },
  { id: 'noodles', label: 'Noodles' },
  { id: 'drinks', label: 'Drinks' },
];

export const slides = [
  { id: 'yuanyang', title: ['Yuan Yang', 'Noodles'], art: 'photo', img: 'assets/hero-yuanyang.webp', alt: 'Yuan Yang Noodles: chilli mee pok lifted with chopsticks beside a bowl of fishball and meatball soup' },
  { id: 'laksa', title: ['Ah Ma', 'Laksa'], art: 'bowl', alt: 'A porcelain bowl of Ah Ma Laksa with prawns and fishcake' },
  { id: 'meesua', title: ['Scallop', 'Mee Sua'], art: 'bowl', alt: 'A porcelain bowl of scallop dry mee sua' },
];

export const outlets = [
  { name: 'Wisma Atria', area: 'Orchard Road' },
  { name: 'Jurong Point', area: 'Jurong West' },
  { name: 'Parkway Parade', area: 'Marine Parade' },
];

export const areas = ['Orchard / River Valley', 'Novena / Newton', 'Tiong Bahru / Outram', 'Marine Parade / Katong', 'Bedok / Tampines', 'Jurong / Boon Lay'];
