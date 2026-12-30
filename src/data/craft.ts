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

// newest first. the colours are a first pass: change any of them to suit each piece
export const explorations: Exploration[] = [
  {
    id: "01",
    slug: "Threejs-infinite-scroll",
    name: "ThreeJS Infinite Scroll",
    color: "#D9DCE8",
    tags: ["Three.js", "Scroll"],
    media: clip("/videos/3js-infinite-scroll-photos.mp4"),
  },
  {
    id: "02",
    slug: "dust-mask",
    name: "Dust Mask",
    color: "#E6DACB",
    featured: true,
    tags: ["Canvas", "Mask", "Interaction"],
    media: clip("/videos/dust-mask.mp4"),
  },
  {
    id: "03",
    slug: "noho-hero",
    name: "Noho Hero",
    color: "#E9E1D3",
    featured: true,
    tags: ["Hero", "GSAP"],
    media: clip("/videos/noho-hero.mp4"),
  },
  {
    id: "04",
    slug: "noho-stories",
    name: "Noho Stories",
    color: "#D4DDD6",
    tags: ["Stories", "GSAP"],
    media: clip("/videos/noho-stories.mp4"),
  },
  {
    id: "05",
    slug: "footer-scatter",
    name: "Footer Scatter",
    color: "#EBD3C5",
    tags: ["Footer", "Animation"],
    media: clip("/videos/footer-scatter.mp4"),
  },
  {
    id: "06",
    slug: "hold-to-copy",
    name: "Hold to Copy",
    color: "#F3E7A6",
    featured: true,
    tags: ["Interaction", "Microinteraction", "Clip Path"],
    source: "https://github.com/Deevyn9/hold-to-delete",
    media: clip("/videos/Holdtocopy.mp4"),
  },
  {
    id: "07",
    slug: "mouse-trail",
    name: "Mouse Trail",
    color: "#C9D6F2",
    featured: true,
    tags: ["GSAP"],
    source: "https://github.com/Deevyn9/page-transition",
    media: clip("/videos/Mousetrail.mp4"),
  },
  {
    id: "08",
    slug: "grid-stack",
    name: "Grid-Stack",
    color: "#CFE0D2",
    tags: ["Interaction", "GSAP"],
    source: "https://github.com/Deevyn9/hover-reveal",
    media: clip("/videos/Gridstack.mp4"),
  },
  {
    id: "09",
    slug: "bubble-studios",
    name: "Bubble Studios",
    color: "#2E3A36",
    tags: ["UI Component", "Animation"],
    source: "https://github.com/Deevyn9/password-validation",
    media: clip("/videos/Bubblestudios.mp4"),
  },
  {
    id: "10",
    slug: "magnetic-hover",
    name: "Magnetic Hover",
    color: "#F2C9B8",
    media: clip("/videos/Magnetichover.mp4"),
  },
  {
    id: "11",
    slug: "japon",
    name: "Japon",
    color: "#E7D6C4",
    media: clip("/videos/Japon.mp4"),
  },
  {
    id: "12",
    slug: "obongjayar",
    name: "Obongjayar",
    color: "#231E1A",
    media: clip("/videos/Obonjayar.mp4"),
  },
  {
    id: "13",
    slug: "airpods-pro",
    name: "Airpods Pro",
    color: "#D8D9DE",
    media: clip("/videos/Airpodspro.mp4"),
  },
  {
    id: "14",
    slug: "animated-dropdown",
    name: "Animated Dropdown",
    color: "#BEDDF2",
    media: clip("/videos/Animatednav.mp4"),
  },
  {
    id: "15",
    slug: "animated-sidebar",
    name: "Animated Sidebar",
    color: "#D6CBF1",
    media: clip("/videos/Animatedsidebar.mp4"),
  },
  {
    id: "16",
    slug: "button-hover-reveal",
    name: "Button Hover Reveal",
    color: "#F3CAD6",
    media: clip("/videos/Buttonhoverreveal.mp4"),
  },
  {
    id: "17",
    slug: "theme-changing-footer",
    name: "Theme Changing Footer",
    color: "#171717",
    media: clip("/videos/Coolfooter.mp4"),
  },
];