import type { Book } from "./books";

/** Book sets that can be added in one click from Studio > Books. Doc ids are fixed, so a set is never added twice. */
type SetDef = { key: string; name: string; author: string; series: string; titles: [number, string][] };

export const BOOK_SETS: SetDef[] = [
  {
    key: "hbc",
    name: "Hardy Boys Casefiles #1-10",
    author: "Franklin W. Dixon",
    series: "Hardy Boys Casefiles",
    titles: [
      [1, "Dead on Target"],
      [2, "Evil, Inc."],
      [3, "Cult of Crime"],
      [4, "The Lazarus Plot"],
      [5, "Edge of Destruction"],
      [6, "The Crowning Terror"],
      [7, "Deathgame"],
      [8, "See No Evil"],
      [9, "The Genius Thieves"],
      [10, "Hostages of Hate"],
    ],
  },
  {
    key: "s7",
    name: "The Secret Seven",
    author: "Enid Blyton",
    series: "Secret Seven",
    titles: [
      [1, "The Secret Seven"],
      [2, "Secret Seven Adventure"],
      [3, "Well Done, Secret Seven"],
      [4, "Secret Seven on the Trail"],
      [5, "Go Ahead, Secret Seven"],
      [6, "Good Work, Secret Seven"],
      [7, "Secret Seven Win Through"],
      [8, "Three Cheers, Secret Seven"],
      [9, "Secret Seven Mystery"],
      [10, "Puzzle for the Secret Seven"],
      [11, "Secret Seven Fireworks"],
      [12, "Good Old Secret Seven"],
      [13, "Shock for the Secret Seven"],
      [14, "Look Out, Secret Seven"],
      [15, "Fun for the Secret Seven"],
    ],
  },
  {
    key: "ff",
    name: "The Famous Five",
    author: "Enid Blyton",
    series: "Famous Five",
    titles: [
      [1, "Five on a Treasure Island"],
      [2, "Five Go Adventuring Again"],
      [3, "Five Run Away Together"],
      [4, "Five Go to Smuggler's Top"],
      [5, "Five Go Off in a Caravan"],
      [6, "Five on Kirrin Island Again"],
      [7, "Five Go Off to Camp"],
      [8, "Five Get into Trouble"],
      [9, "Five Fall into Adventure"],
      [10, "Five on a Hike Together"],
      [11, "Five Have a Wonderful Time"],
      [12, "Five Go Down to the Sea"],
      [13, "Five Go to Mystery Moor"],
      [14, "Five Have Plenty of Fun"],
      [15, "Five on a Secret Trail"],
      [16, "Five Go to Billycock Hill"],
      [17, "Five Get into a Fix"],
      [18, "Five on Finniston Farm"],
      [19, "Five Go to Demon's Rocks"],
      [20, "Five Have a Mystery to Solve"],
      [21, "Five Are Together Again"],
    ],
  },
  {
    key: "tt",
    name: "The Adventures of Tintin",
    author: "Hergé",
    series: "The Adventures of Tintin",
    titles: [
      [1, "Tintin in the Land of the Soviets"],
      [2, "Tintin in the Congo"],
      [3, "Tintin in America"],
      [4, "Cigars of the Pharaoh"],
      [5, "The Blue Lotus"],
      [6, "The Broken Ear"],
      [7, "The Black Island"],
      [8, "King Ottokar's Sceptre"],
      [9, "The Crab with the Golden Claws"],
      [10, "The Shooting Star"],
      [11, "The Secret of the Unicorn"],
      [12, "Red Rackham's Treasure"],
      [13, "The Seven Crystal Balls"],
      [14, "Prisoners of the Sun"],
      [15, "Land of Black Gold"],
      [16, "Destination Moon"],
      [17, "Explorers on the Moon"],
      [18, "The Calculus Affair"],
      [19, "The Red Sea Sharks"],
      [20, "Tintin in Tibet"],
      [21, "The Castafiore Emerald"],
      [22, "Flight 714 to Sydney"],
      [23, "Tintin and the Picaros"],
    ],
  },
  {
    key: "hp",
    name: "Harry Potter",
    author: "J. K. Rowling",
    series: "Harry Potter",
    titles: [
      [1, "Harry Potter and the Philosopher's Stone"],
      [2, "Harry Potter and the Chamber of Secrets"],
      [3, "Harry Potter and the Prisoner of Azkaban"],
      [4, "Harry Potter and the Goblet of Fire"],
      [5, "Harry Potter and the Order of the Phoenix"],
      [6, "Harry Potter and the Half-Blood Prince"],
      [7, "Harry Potter and the Deathly Hallows"],
    ],
  },
];

/** Hardy Boys Casefiles #5 goes to Currently Reading; everything else to In Pipeline */
const READING = new Set(["hbc-05"]);

export function presetBooks(month: string): Book[] {
  const base = 1_765_000_000_000; // fixed, so the sets keep their order on the shelf
  const out: Book[] = [];
  BOOK_SETS.forEach((s, si) =>
    s.titles.forEach(([n, title]) => {
      const id = `set-${s.key}-${String(n).padStart(2, "0")}`;
      const reading = READING.has(`${s.key}-${String(n).padStart(2, "0")}`);
      out.push({ id, title, author: s.author, series: `${s.series} #${n}`, status: reading ? "reading" : "pipeline", ...(reading ? { readOn: month } : {}), createdAt: base + si * 1000 + n });
    })
  );
  return out;
}
