import { homeOf } from './apartment/homes.js';
import { HOMES, LEVELS, floorY, patternOf } from './world/plan.js';

/* Copy of the second version. Texts follow version one (src/data/chapters.js); contact details are placeholders, replace them before publishing. */
export { BRAND, CONTACT } from '../data/chapters.js';

export const CHAPTERS = [
  { id: 'arrival', index: '01', title: 'THE ARRIVAL', align: 'c', headline: 'A NEW PERSPECTIVE ON LIVING', text: 'An architectural landmark rising above the rhythm of the city.' },
  { id: 'architecture', index: '02', title: 'THE ARCHITECTURE', align: 'br', headline: 'DESIGNED TO BE\nDISTINCTIVE', text: 'Sculptural forms, flowing terraces and a timeless architectural identity.' },
  { id: 'skyline', index: '03', title: 'THE SKYLINE', align: 'bl', headline: 'THE CITY\nAT YOUR FEET', text: 'Terraces and sky gardens above the skyline, from the first light to the last.' },
  { id: 'residences', index: '04', title: 'RESIDENCES', align: 'l', headline: 'CHOOSE\nYOUR FLOOR', text: 'Point at the tower and step inside. Walk from the living room to the terrace, see the evening come down over the river.' },
  { id: 'evening', index: '05', title: 'CONTACT', align: 'r', headline: 'YOUR PLACE\nIN THE CITY', text: 'Arrange a private viewing and discover the residence made for you.', final: true },
];

const inner = (rooms) => Math.round(Object.entries(rooms).filter(([k]) => k !== 'terrace').reduce((a, [, r]) => a + r.area, 0));
const TERRACE = { 0: 38, 1: 40, 2: 43, 3: 37 };            // m², follows the four terrace outlines of the façade
/** every floor holds one river-side residence of its type, the penthouse has the top to itself; areas are measured in the concept model and marked as illustrative */
export const RESIDENCES = HOMES.map((k) => ({ floor: k, home: homeOf(k), area: inner(homeOf(k).rooms), terrace: k === LEVELS.crown ? homeOf(k).rooms.terrace.area : TERRACE[patternOf(k)], height: Math.round(floorY(k) + 3.4 + 1.6) }));
export const residence = (k) => RESIDENCES.find((r) => r.floor === k);
export const NOTE = 'Concept model. Areas and heights are illustrative.';
