// One list for every exploration. The landing page shows the featured ones, and /explorations shows all of them.
//
// Each exploration has its own mask colour (the solid block that dissolves on hover) and its own
// media sequence. A sequence plays one item at a time, in order, and loops. Mix videos and
// screenshots freely:
//
//   media: [
//     { type: "video", src: "/videos/Holdtocopy.mp4" },
//     { type: "image", src: "/craft/hold-to-copy-2.png", alt: "The finished state", hold: 2 },
//     { type: "video", src: "/videos/hold-to-copy-clip.mp4", hold: 4 },
//   ]
//
// hold = seconds to stay on that item. Images default to 1.8s. Videos move on when they end,
// or after 6s, whichever comes first. A single video simply loops.

export type MediaItem = {
  type: "image" | "video";
  src: string;
  alt?: string;
  hold?: number;
};

export type Exploration = {
  id: string;
  slug: string;
  name: string;
  /** colour of the mask that covers the frame until you hover it */
  color: string;
  featured?: boolean;
  tags?: string[];
  source?: string;
  media: MediaItem[];
};

const clip = (src: string): MediaItem[] => [{ type: "video", src }];

// the colours are a first pass: change any of them to suit each piece
export const explorations: Exploration[] = [
  {
    id: "01",
    slug: "hold-to-copy",
    name: "Hold to Copy",
    color: "#F3E7A6",
    featured: true,
    tags: ["Interaction", "Microinteraction", "Clip Path"],
    source: "https://github.com/Deevyn9/hold-to-delete",
    media: clip("/videos/Holdtocopy.mp4"),
  },
  {
    id: "02",
    slug: "grid-stack",
    name: "Grid-Stack",
    color: "#CFE0D2",
    featured: true,
    tags: ["Interaction", "GSAP"],
    source: "https://github.com/Deevyn9/hover-reveal",
    media: clip("/videos/Gridstack.mp4"),
  },
  {
    id: "03",
    slug: "bubble-studios",
    name: "Bubble Studios",
    color: "#2E3A36",
    featured: true,
    tags: ["UI Component", "Animation"],
    source: "https://github.com/Deevyn9/password-validation",
    media: clip("/videos/Bubblestudios.mp4"),
  },
  {
    id: "04",
    slug: "mouse-trail",
    name: "Mouse Trail",
    color: "#C9D6F2",
    featured: true,
    tags: ["GSAP"],
    source: "https://github.com/Deevyn9/page-transition",
    media: clip("/videos/Mousetrail.mp4"),
  },
  {
    id: "05",
    slug: "magnetic-hover",
    name: "Magnetic Hover",
    color: "#F2C9B8",
    media: clip("/videos/Magnetichover.mp4"),
  },
  {
    id: "06",
    slug: "japon",
    name: "Japon",
    color: "#E7D6C4",
    media: clip("/videos/Japon.mp4"),
  },
  {
    id: "07",
    slug: "obongjayar",
    name: "Obongjayar",
    color: "#231E1A",
    media: clip("/videos/Obonjayar.mp4"),
  },
  {
    id: "08",
    slug: "airpods-pro",
    name: "Airpods Pro",
    color: "#D8D9DE",
    media: clip("/videos/Airpodspro.mp4"),
  },
  {
    id: "09",
    slug: "animated-dropdown",
    name: "Animated Dropdown",
    color: "#BEDDF2",
    media: clip("/videos/Animatednav.mp4"),
  },
  {
    id: "10",
    slug: "animated-sidebar",
    name: "Animated Sidebar",
    color: "#D6CBF1",
    media: clip("/videos/Animatedsidebar.mp4"),
  },
  {
    id: "11",
    slug: "button-hover-reveal",
    name: "Button Hover Reveal",
    color: "#F3CAD6",
    media: clip("/videos/Buttonhoverreveal.mp4"),
  },
  {
    id: "12",
    slug: "theme-changing-footer",
    name: "Theme Changing Footer",
    color: "#171717",
    media: clip("/videos/Coolfooter.mp4"),
  },
];