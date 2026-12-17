// Everything personal on the About page lives here, so the page itself stays about layout.
// Anything marked TODO is a stand-in: replace it with your own before shipping.

// ---------- profile cards (music, gym, running and anime) ----------
// Pictures go in public/about/. A picture that isn't there is simply left out of the card.
// A card with a `url` is one link to that profile. A card without one is not a link at all.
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
  /** your profile link. leave it out if people can't open your profile (as with Strava) */
  url?: string;
  avatar?: string;
  /** a wide photo across the top of the card (the gym) */
  photo?: string;
  /** pictures that fan out above the word when it is clicked (Strava screenshots of your longest runs) */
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
    handle: "@your-handle", // TODO
    line: "Playlists, and whatever is on repeat",
    // stats: [{ value: "12", label: "playlists" }],
    cta: "Open on Spotify",
    url: "https://open.spotify.com/", // TODO: your profile link
    // avatar: "/about/avatar-spotify.jpg",
  },
  gym: {
    platform: "Hevy",
    accent: "#7C5CFF",
    name: "Divine", // TODO
    handle: "@your-handle", // TODO
    line: "My training log",
    // stats: [{ value: "200", label: "workouts" }],
    cta: "See my training",
    url: "https://www.hevyapp.com/", // TODO: your profile link
    photo: "/about/gym.jpg", // TODO: add this photo
  },
  running: {
    platform: "Strava",
    accent: "#FC4C02",
    name: "Divine", // TODO
    // No handle and no url: your Strava profile isn't public, so this card is not a link.
    // Clicking the word (or the card) fans out screenshots of your longest runs instead.
    line: "Screenshots of my longest runs",
    cta: "See my longest runs",
    // three Strava screenshots, straight from your phone: left, middle, right
    photos: ["/about/run-1.jpg", "/about/run-2.jpg", "/about/run-3.jpg"], // TODO: add these screenshots
  },
  anime: {
    platform: "MyAnimeList",
    accent: "#2E51A2",
    name: "Divine", // TODO
    handle: "@your-handle", // TODO
    line: "What I've watched",
    // stats: [{ value: "150", label: "watched" }],
    cta: "Open my list",
    url: "https://myanimelist.net/", // TODO: your profile link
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