// Everything you have contributed to: roles you have held and projects you have helped build.
// One list, newest first. Edit freely: the page just reads this file.
//
// Logos go in public/logos/ (SVG or PNG, ideally square or close to it). A logo that isn't
// there yet shows a monogram tile (the first letter) instead, so nothing looks broken.
export type Contribution = {
  /** a company or a project */
  name: string;
  /** "role" for a position you held, "project" for something you contributed to */
  kind: "role" | "project";
  /** your part: a job title, or what you did on the project */
  what: string;
  /** "2024 — Present", "2023", ... */
  year: string;
  /** e.g. "/logos/segura-pay.svg" */
  logo?: string;
  /** where to read more (the company or the project). Leave out for a plain, unlinked row. */
  href?: string;
};

export const contributions: Contribution[] = [
  {
    name: "SeguraPay",
    kind: "role",
    what: "Software Engineer, Frontend",
    year: "2024 — Present",
    logo: "/logos/segura-pay.svg",
  },
  {
    name: "Illusion Services",
    kind: "role",
    what: "Frontend Developer",
    year: "2024 — 2025",
    logo: "/logos/illusion-services.svg",
  },
  {
    name: "Medorii Innovations",
    kind: "role",
    what: "Frontend Developer",
    year: "2023",
    logo: "/logos/medorii.svg",
  },
  {
    name: "Freelance",
    kind: "role",
    what: "Frontend Developer",
    year: "2022 — 2023",
    logo: "/logos/freelance.svg",
  },
  {
    name: "Stunhaul",
    kind: "role",
    what: "Frontend Developer",
    year: "2022",
    logo: "/logos/stunhaul.svg",
  },

  // TODO: add the projects you contributed to, in the same shape, for example:
  // {
  //   name: "Some open source project",
  //   kind: "project",
  //   what: "Contributor: fixed the date picker",
  //   year: "2025",
  //   logo: "/logos/some-project.svg",
  //   href: "https://github.com/…",
  // },
];