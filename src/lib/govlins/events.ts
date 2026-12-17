import type { CheckId } from './hero';

export interface EventOption {
  label: string;
  check: CheckId;
  dc: number;
  win: { text: string; heal?: number; item?: boolean; xp?: number };
  lose: { text: string; hurt?: number };
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  options: [EventOption, EventOption];
}

/** Rooms you talk, think or climb your way through. One hero rolls a d20 and adds their own stat. */
export const EVENTS: EventDef[] = [
  {
    id: 'toll', title: 'The Toll Bridge', text: 'A very small govlin in a very large hat wants a fee to cross. It can’t say what the fee is for.',
    options: [
      { label: 'Ask to see the paperwork', check: 'wisdom', dc: 13, win: { text: 'There is no paperwork. It hands over its satchel and runs.', item: true }, lose: { text: 'It has so much paperwork. You pay in bruises.', hurt: 6 } },
      { label: 'Charm the hat off it', check: 'charm', dc: 12, win: { text: 'You leave friends. It shares its lunch.', heal: 10 }, lose: { text: 'It is immune to compliments. And it bites.', hurt: 5 } },
    ],
  },
  {
    id: 'door', title: 'The Heavy Door', text: 'Something is snoring behind a door nobody has opened for several epochs.',
    options: [
      { label: 'Shoulder it open', check: 'might', dc: 13, win: { text: 'The hinges give up before you do. There’s a chest inside.', item: true }, lose: { text: 'The door wins.', hurt: 6 } },
      { label: 'Wait until the snoring stops', check: 'grit', dc: 12, win: { text: 'It takes hours. You rest, then stroll in.', heal: 12 }, lose: { text: 'You fall asleep first and wake up nibbled.', hurt: 5 } },
    ],
  },
  {
    id: 'library', title: 'The Unread Stack', text: 'Four hundred pages, one coffee ring, and no bookmark.',
    options: [
      { label: 'Read the whole thing', check: 'grit', dc: 14, win: { text: 'The good part was on page 388. So was a hidden key.', item: true }, lose: { text: 'Page 40. You are so tired.', hurt: 4 } },
      { label: 'Find the part that matters', check: 'wisdom', dc: 12, win: { text: 'You explain it to the party in two sentences. Everyone learns something.', xp: 25 }, lose: { text: 'It was the other part. A trap clicks.', hurt: 6 } },
    ],
  },
  {
    id: 'crowd', title: 'The Angry Crowd', text: 'A crowd of villagers thinks you are the govlins. It’s an understandable mistake. You’ve been down here a while.',
    options: [
      { label: 'Climb a barrel and speak', check: 'charm', dc: 13, win: { text: 'By the end they’re carrying you. Someone gives you a gift.', item: true }, lose: { text: 'Tomatoes. So many tomatoes.', hurt: 5 } },
      { label: 'Lift the cart off the baker', check: 'might', dc: 12, win: { text: 'The baker is grateful. The bread is warm.', heal: 12 }, lose: { text: 'Wrong end of the cart.', hurt: 6 } },
    ],
  },
  {
    id: 'mirror', title: 'The Honest Mirror', text: 'A mirror that only shows what you’ve actually done, not what you said you’d do.',
    options: [
      { label: 'Look straight into it', check: 'grit', dc: 12, win: { text: 'You’ve been busy. The party stands a little taller.', xp: 25 }, lose: { text: 'You look away first. The glass cuts.', hurt: 5 } },
      { label: 'Ask it a better question', check: 'wisdom', dc: 14, win: { text: 'It thinks about that. Then it opens like a door.', item: true }, lose: { text: 'It answers. You wish it hadn’t.', hurt: 5 } },
    ],
  },
  {
    id: 'bell', title: 'The Last-Call Bell', text: 'A bell the size of a house. The govlins have stuffed it with socks so nobody hears the deadline.',
    options: [
      { label: 'Haul the socks out', check: 'might', dc: 14, win: { text: 'It rings for a full minute. Something shiny falls out with the last sock.', item: true }, lose: { text: 'One sock was load-bearing.', hurt: 7 } },
      { label: 'Call the time out yourself', check: 'charm', dc: 12, win: { text: 'Doors open all over the keep. Help arrives, with soup.', heal: 12 }, lose: { text: 'Only the govlins heard you.', hurt: 5 } },
    ],
  },
];

export const eventById = (id: string) => EVENTS.find((e) => e.id === id) ?? EVENTS[0];
