// Everything personal on the About page lives here, so the page itself stays about layout.
// Anything marked TODO is a stand-in: replace it with your own before shipping.

// ---------- profile cards (music, gym and anime) and the Strava screenshots (running) ----------
// Pictures go in public/about/. A picture that isn't there is simply left out.
// A card has a `url` and is one link to that profile. Running has no card: it has `photos`, and
// hovering the word shows them above it.
export type Profile = {
  platform: string;
  /** the card's accent colour, and the text colour that sits on it */
  accent: string;
  onAccent?: string;
  /** a dark card, whatever the site's theme */
  dark?: boolean;
  name: string;
  /** leave it out to show no handle */
  handle?: string;
  /** a short line under the name */
  line?: string;
  /** optional numbers shown as small chips, e.g. [{ value: "120", label: "followers" }] */
  stats?: { value: string; label: string }[];
  /** the label on the button at the bottom of the card */
  cta?: string;
  /** your profile link (every card has one) */
  url?: string;
  avatar?: string;
  /** the platform's logo, shown in the avatar circle when there is no avatar photo. A letter shows if it can't load */
  icon?: string;
  /** a wide photo across the top of the card */
  photo?: string;
  /** up to three pictures in a row across the top of the card (the gym). Used instead of `photo`.
   *  Save them as public/about/gym-1.jpg, gym-2.jpg and gym-3.jpg: portrait, about 400 x 500 px
   *  (4:5), each under ~150 KB. Until they exist, each frame shows a labelled placeholder. */
  gallery?: string[];
  /** screenshots shown above the word on hover, at -4, 0 and 45 degrees (no card). Strava only */
  photos?: string[];
  /** a cutout that stands beside the card and spills past its edge (the anime) */
  cutout?: string;
};

export const profiles: Record<"music" | "gym" | "running" | "anime", Profile> = {
  music: {
    platform: "Spotify",
    accent: "#1DB954",
    onAccent: "#0b0b0c",
    dark: true,
    name: "Divine", // TODO
    // (Spotify's user id is a long string, so no handle is shown)
    line: "Playlists, and whatever is on repeat",
    // stats: [{ value: "12", label: "playlists" }],
    cta: "Open on Spotify",
    url: "https://open.spotify.com/user/31femomjbomomecbzqy5lzkqlxhy",
    icon: "https://www.google.com/s2/favicons?domain=open.spotify.com&sz=128",
    // avatar: "/about/avatar-spotify.jpg",
  },
  gym: {
    platform: "Hevy",
    accent: "#7C5CFF",
    name: "Divine", // TODO
    handle: "@obe10",
    line: "My training log",
    // stats: [{ value: "200", label: "workouts" }],
    cta: "See my routines",
    url: "https://hevy.com/user/obe10",
    icon: "https://www.google.com/s2/favicons?domain=hevy.com&sz=128",
    gallery: ["/about/gym-1.jpeg", "/about/gym-2.jpeg", "/about/gym-5.jpeg"], // TODO: add these photos
  },
  running: {
    platform: "Strava",
    accent: "#FC4C02",
    name: "Divine",
    // No card and no link: hovering "running" shows these three Strava screenshots above the word,
    // left (-30deg), middle (0deg) and right (30deg).
    photos: ["/about/run-1.png", "/about/run-2.png", "/about/run-3.png"], // TODO: add these screenshots
  },
  anime: {
    platform: "MyAnimeList",
    accent: "#2E51A2",
    name: "Divine", // TODO
    handle: "@deevyn",
    line: "What I've watched",
    // stats: [{ value: "150", label: "watched" }],
    cta: "Open my list",
    url: "https://myanimelist.net/profile/deevyn",
    icon: "https://www.google.com/s2/favicons?domain=myanimelist.net&sz=128",
    cutout: "/about/ichigo.png", // TODO: add your cutout (a transparent PNG)
  },
};

// ---------- the listening room (opened by "songs everyone should hear at least once") ----------
export type Song = {
  title: string;
  artist: string;
  /** a line or two, in your own words, on why it belongs here */
  note: string;
  /** album artwork, e.g. "/about/songs/title.jpg" */
  art?: string;
  /** the song on Spotify */
  url: string;
};

// TODO: replace these three stand-ins with your own songs
export const songs: Song[] = [
  {
    title: "Replace with a song",
    artist: "Artist",
    note: "A line or two on why this one belongs here.",
    url: "https://open.spotify.com/",
  },
  {
    title: "Replace with another",
    artist: "Artist",
    note: "What it does to you, or when you first heard it.",
    url: "https://open.spotify.com/",
  },
  {
    title: "And one more",
    artist: "Artist",
    note: "Keep the notes short: this is a room, not an essay.",
    url: "https://open.spotify.com/",
  },
];

// ---------- paper cutouts (scattered around the About page) ----------
// Drop transparent PNGs into public/about/cutouts/. One that isn't there yet shows as a labelled
// blank paper tile, so you can see the layout before the pictures exist. Add, remove or move
// any of them: x and y are a percentage of the page (wide screens only), r is the tilt in
// degrees and w the width in px.
export type Cutout = {
  label: string;
  src: string;
  x: number;
  y: number;
  r: number;
  w: number;
};

export const cutouts: Cutout[] = [
  { label: "Ronaldo", src: "/about/cutouts/ronaldo.png", x: 1, y: 12, r: -8, w: 150 },
  { label: "Man United", src: "/about/cutouts/united.png", x: 87, y: 9, r: 7, w: 115 },
  { label: "Headphones", src: "/about/cutouts/headphones.png", x: 9, y: 31, r: 6, w: 105 },
  { label: "Ichigo", src: "/about/ichigo.png", x: 2, y: 46, r: 5, w: 160 },
  { label: "Spider-Man", src: "/about/cutouts/spiderman.png", x: 85, y: 34, r: -6, w: 150 },
  { label: "Spotify", src: "/about/cutouts/spotify.png", x: 89, y: 58, r: 9, w: 100 },
  { label: "Controller", src: "/about/cutouts/controller.png", x: 3, y: 72, r: -5, w: 130 },
  { label: "Dumbbell", src: "/about/cutouts/dumbbell.png", x: 84, y: 80, r: 6, w: 130 },
];