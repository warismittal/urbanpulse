/**
 * The Grand Library's reading shelf: classic books whose text is in the public domain (opening
 * chapters), and two books written for UrbanPulse. Each has a cover (colours and a motif) and
 * chapters of plain paragraphs; the reader paginates them.
 */

export interface Book {
  id: string;
  title: string;
  author: string;
  year: string;
  cover: { bg: string; fg: string; motif: string };
  blurb: string;
  chapters: { title: string; text: string }[];
}

export const BOOKS: Book[] = [
  {
    id: "quiet-hours",
    title: "The Quiet Hours of New Town",
    author: "Written for UrbanPulse",
    year: "2026",
    cover: { bg: "#1f3a4d", fg: "#f2d9a0", motif: "🌙" },
    blurb: "A night watchman, a library that never quite sleeps, and a city learning to listen to itself.",
    chapters: [
      {
        title: "I. The Lamplighter's Round",
        text: `Every night at a quarter past eleven, when the last tram had folded itself into the depot and the harbour lights had gone from gold to a sleepy amber, Iqbal Mir walked the length of New Town with a brass key on a red cord round his neck.

He was not, strictly speaking, a lamplighter. The lamps lit themselves now; a sensor on each post measured the dark and decided. But the city had kept the title, the way old cities keep their habits, and Iqbal had kept the round. He liked to see the lamps come on for himself. He liked to put a hand on the cold iron and feel, faintly, the hum of the wire inside.

"You don't have to do this," his daughter had told him, the year the sensors went in. "The dashboard does it. You can watch it from bed."

"The dashboard," Iqbal had said, "has never smelt the sea at midnight."

So he walked. Down past the clock tower, whose hands were lit from inside like two long fingers of honey. Along the café street, where the chairs were stacked upside down on the tables and a single cat sat in a single chair as if it had reserved it. Over the little bridge by the museum, where the river made a sound like someone turning the pages of a very large book.

He always stopped at the library last.`,
      },
      {
        title: "II. The Reading Room",
        text: `The Grand Library closed at ten. Everyone knew that. And yet, on most nights, one green lamp was still burning in the great round reading room, under the dome, at the desk nearest the east window.

Iqbal had asked about it once. The librarian, a tall woman called Mrs. Fernandes who wore her spectacles on a chain and her authority on her sleeve, had looked at him over the top of the spectacles for a long moment.

"That lamp," she said, "is for whoever needs it."

"But nobody is there."

"Nobody is there," she agreed, "yet."

He had not understood her then. He understood her a little better on the night it rained so hard that the harbour vanished, and a boy of about twelve came running up the library steps with a backpack held over his head like a roof.

The boy was not running to get in. The doors were locked. He was running to the portico, to the dry stone under the columns, and he stood there dripping and shivering and looking, Iqbal saw, at the one green lamp in the window.

"Locked out?" Iqbal asked.

"Locked in," said the boy, which made no sense, and then, "I mean — at home. I can't read at home. It's too loud. My exam's on Monday."

Iqbal looked at the brass key on its red cord. He had carried it for nineteen years. He had never once wondered which door it opened.`,
      },
      {
        title: "III. What the City Heard",
        text: `In the morning the dashboard showed nothing unusual. Traffic normal. Air quality moderate. One alert: a side door of the Grand Library opened at 23:41 and closed at 04:12.

Mrs. Fernandes read the alert with her coffee, and smiled, and deleted it.

The boy passed his exam. Iqbal never found out his name; he only saw him once more, months later, on the library steps in the sunshine, reading aloud to a smaller girl who kept interrupting to ask what words meant.

People who build cities like to say that a city is a machine for living in. Iqbal thought this was half true. A city is a machine, yes — the trams and the lamps and the sensors and the green waves of traffic lights that roll down the avenues ahead of the ambulances. But the machine is only the shell. What lives in it is quieter. It is the lamp left burning for whoever needs it. It is the key that turns out to open the right door.

That night he walked his round as always, and at the library he stopped, and looked up at the window, and the green lamp was on.

He did not go in. He only stood for a while, listening to the river turn its pages, and then he went home to bed.`,
      },
    ],
  },
  {
    id: "alice",
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
    year: "1865",
    cover: { bg: "#7a2e3a", fg: "#f5e7c8", motif: "🐇" },
    blurb: "A bored girl, a waistcoated rabbit with a pocket-watch, and a very long fall. (Public domain.)",
    chapters: [
      {
        title: "Chapter I. Down the Rabbit-Hole",
        text: `Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, "and what is the use of a book," thought Alice "without pictures or conversations?"

So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.

There was nothing so very remarkable in that; nor did Alice think it so very much out of the way to hear the Rabbit say to itself, "Oh dear! Oh dear! I shall be late!" (when she thought it over afterwards, it occurred to her that she ought to have wondered at this, but at the time it all seemed quite natural); but when the Rabbit actually took a watch out of its waistcoat-pocket, and looked at it, and then hurried on, Alice started to her feet, for it flashed across her mind that she had never before seen a rabbit with either a waistcoat-pocket, or a watch to take out of it, and burning with curiosity, she ran across the field after it, and fortunately was just in time to see it pop down a large rabbit-hole under the hedge.

In another moment down went Alice after it, never once considering how in the world she was to get out again.

The rabbit-hole went straight on like a tunnel for some way, and then dipped suddenly down, so suddenly that Alice had not a moment to think about stopping herself before she found herself falling down a very deep well.

Either the well was very deep, or she fell very slowly, for she had plenty of time as she went down to look about her and to wonder what was going to happen next. First, she tried to look down and make out what she was coming to, but it was too dark to see anything; then she looked at the sides of the well, and noticed that they were filled with cupboards and book-shelves; here and there she saw maps and pictures hung upon pegs. She took down a jar from one of the shelves as she passed; it was labelled "ORANGE MARMALADE", but to her great disappointment it was empty: she did not like to drop the jar for fear of killing somebody underneath, so managed to put it into one of the cupboards as she fell past it.

"Well!" thought Alice to herself, "after such a fall as this, I shall think nothing of tumbling down stairs! How brave they'll all think me at home! Why, I wouldn't say anything about it, even if I fell off the top of the house!" (Which was very likely true.)

Down, down, down. Would the fall never come to an end? "I wonder how many miles I've fallen by this time?" she said aloud. "I must be getting somewhere near the centre of the earth."`,
      },
    ],
  },
  {
    id: "pride",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    year: "1813",
    cover: { bg: "#2f4a3a", fg: "#efe2c4", motif: "🌿" },
    blurb: "The Bennet sisters, a new neighbour at Netherfield, and a famous first sentence. (Public domain.)",
    chapters: [
      {
        title: "Chapter 1",
        text: `It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.

However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.

"My dear Mr. Bennet," said his lady to him one day, "have you heard that Netherfield Park is let at last?"

Mr. Bennet replied that he had not.

"But it is," returned she; "for Mrs. Long has just been here, and she told me all about it."

Mr. Bennet made no answer.

"Do you not want to know who has taken it?" cried his wife impatiently.

"You want to tell me, and I have no objection to hearing it."

This was invitation enough.

"Why, my dear, you must know, Mrs. Long says that Netherfield is taken by a young man of large fortune from the north of England; that he came down on Monday in a chaise and four to see the place, and was so much delighted with it, that he agreed with Mr. Morris immediately; that he is to take possession before Michaelmas, and some of his servants are to be in the house by the end of next week."

"What is his name?"

"Bingley."

"Is he married or single?"

"Oh! Single, my dear, to be sure! A single man of large fortune; four or five thousand a year. What a fine thing for our girls!"

"How so? How can it affect them?"

"My dear Mr. Bennet," replied his wife, "how can you be so tiresome! You must know that I am thinking of his marrying one of them."

"Is that his design in settling here?"

"Design! Nonsense, how can you talk so! But it is very likely that he may fall in love with one of them, and therefore you must visit him as soon as he comes."`,
      },
    ],
  },
  {
    id: "gitanjali",
    title: "Gitanjali",
    author: "Rabindranath Tagore",
    year: "1912",
    cover: { bg: "#c98a2b", fg: "#2a1a0a", motif: "🪔" },
    blurb: "Song offerings — Tagore's own English prose-poems, which won him the Nobel Prize. (Public domain.)",
    chapters: [
      {
        title: "1",
        text: `Thou hast made me endless, such is thy pleasure. This frail vessel thou emptiest again and again, and fillest it ever with fresh life.

This little flute of a reed thou hast carried over hills and dales, and hast breathed through it melodies eternally new.

At the immortal touch of thy hands my little heart loses its limits in joy and gives birth to utterance ineffable.

Thy infinite gifts come to me only on these very small hands of mine. Ages pass, and still thou pourest, and still there is room to fill.`,
      },
      {
        title: "35",
        text: `Where the mind is without fear and the head is held high;
Where knowledge is free;
Where the world has not been broken up into fragments by narrow domestic walls;
Where words come out from the depth of truth;
Where tireless striving stretches its arms towards perfection;
Where the clear stream of reason has not lost its way into the dreary desert sand of dead habit;
Where the mind is led forward by thee into ever-widening thought and action —
Into that heaven of freedom, my Father, let my country awake.`,
      },
    ],
  },
  {
    id: "holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    year: "1892",
    cover: { bg: "#23262e", fg: "#d8c79a", motif: "🔍" },
    blurb: "A Scandal in Bohemia — Holmes, Watson, and the woman. (Public domain.)",
    chapters: [
      {
        title: "A Scandal in Bohemia — I",
        text: `To Sherlock Holmes she is always THE woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex. It was not that he felt any emotion akin to love for Irene Adler. All emotions, and that one particularly, were abhorrent to his cold, precise but admirably balanced mind. He was, I take it, the most perfect reasoning and observing machine that the world has seen, but as a lover he would have placed himself in a false position.

He never spoke of the softer passions, save with a gibe and a sneer. They were admirable things for the observer — excellent for drawing the veil from men's motives and actions. But for the trained reasoner to admit such intrusions into his own delicate and finely adjusted temperament was to introduce a distracting factor which might throw a doubt upon all his mental results. Grit in a sensitive instrument, or a crack in one of his own high-power lenses, would not be more disturbing than a strong emotion in a nature such as his. And yet there was but one woman to him, and that woman was the late Irene Adler, of dubious and questionable memory.`,
      },
    ],
  },
  {
    id: "guide",
    title: "A Field Guide to UrbanPulse",
    author: "Written for UrbanPulse",
    year: "2026",
    cover: { bg: "#0f5b54", fg: "#e7f4ef", motif: "🗺️" },
    blurb: "Where to go and what to do in the city — from the palace gym to the riding meadow.",
    chapters: [
      {
        title: "Getting about",
        text: `Press Ride the city and choose how to begin: on foot from the palace, in your own car, on a superbike, in a plane from runway 09, on the speedboat, or on the steam train.

On foot, press E near almost anything that moves to take it over — a car in traffic, a police car at a scene, the golf cart, a horse in the meadow. C or V changes the view. The Go to list takes you straight to the places in this guide.

Your phone is in your pocket: press P (or the 📱 button) to take it out. You can call people, post to Pulsegram, take a selfie, order food to wherever you are standing, and play chess or Pulse Racer.`,
      },
      {
        title: "Places worth the walk",
        text: `The Grand Library, south of New Town, has a three-tier book rotunda under a copper dome. Sit at any free reading desk and press E to read — this book is on its shelf.

The Waris Game Zone sits on its own pier off New Town's south promenade. Inside: racing cabinets with real seats, digital chess tables, a neon LED wall and the snack bar.

Waris Golf Links lie off the west coast beside the forest; the golf cart will drive you to your ball. Beyond the links' south gate is the Riding Meadow — five horses, a sand arena and a stable.

The palace has a home gym with a mirror wall, a walk-in wardrobe with a full-length mirror, and a helipad. The museum's Dinosaur Hall and Royal Treasury are a short walk from the clock tower.`,
      },
    ],
  },
];
