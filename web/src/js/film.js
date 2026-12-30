// The six things Niva does, in the order the landing page shows them.
// On a wide screen each one is an answer on the slab in the water; on a phone each one is a card in the deck.
import { UI, t } from './data.js';

export const CHAPTERS = [
  { title: 'Ask it anything', desc: 'Prices, sizes, amenities and possession dates, exactly as Sunrise publishes them.', ask: 'Tell me about Lakeview', lang: 'en' },
  { title: 'In your language', desc: 'English, Hindi, Hinglish or Telugu. Niva answers in the one you write in.', ask: t(UI, 'qPrices', 'hi'), lang: 'hi' },
  { title: 'It does the sums', desc: 'Give a budget. Niva shows which homes fit, and how far the others are.', ask: t(UI, 'qBudget', 'en'), lang: 'en' },
  { title: 'It books the visit', desc: 'A day, and one of six slots. Sundays are closed, and a taken slot cannot be picked.', ask: 'Book a visit to Orchard', lang: 'en' },
  { title: 'You leave with a pass', desc: 'Niva reads everything back before it books. Then you get a pass, and the front desk has it too.', ask: 'Book a site visit', lang: 'en' },
  { title: 'It knows when to step aside', desc: 'Ask for a person and Niva takes a number. The Sunrise team gets it at once.', ask: 'I want to talk to a person', lang: 'en' }
];
