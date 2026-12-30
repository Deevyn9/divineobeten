// Everything you have contributed to: roles you have held and projects you have helped build.
// One list, newest first. Edit freely: the page just reads this file.
//
// Logos go in public/logos/ (SVG or PNG, ideally square or close to it). A row with no logo (or
// whose logo file is missing) gets a tile with the first letter of its name in cursive instead.
export type Contribution = {
  /** a company or a project */
  name: string;
  /** "role" for a position you held, "project" for something you contributed to */
  kind: "role" | "project";
  /** your part: a job title, or what you did on the project */
  what: string;
  /** the kind of work or industry, shown after your part: "Fintech", "Ecommerce"... */
  field?: string;
  /** "2024 — 2026", "Nov 2026 — Present", ... */
  year: string;
  /** true for something you are doing right now: adds a small live dot beside the date */
  current?: boolean;
  /** e.g. "/logos/segura.svg" */
  logo?: string;
  /** where to read more (the company or the project). Leave out for a plain, unlinked row. */
  href?: string;
};

export const contributions: Contribution[] = [
  {
    name: "Huddle",
    kind: "role",
    what: "Design Engineer, Consultant",
    year: "Nov 2026 — Present",
    current: true,
    logo: "/images/logos/huddle.svg",
  },
  {
    name: "Ricinex",
    kind: "project",
    what: "Frontend Engineer",
    field: "Compliance platform for financial institutions",
    year: "Aug 2026",
    logo: "/images/logos/ricinex.svg",
  },
  {
    name: "SeguraPay",
    kind: "role",
    what: "Software Engineer, Frontend",
    field: "Fintech",
    year: "2024 — 2026",
    logo: "/images/logos/segura.svg",
  },
  {
    name: "Illusion Services",
    kind: "role",
    what: "Frontend Developer, Part-time",
    field: "Agency",
    year: "2024 — 2025",
    logo: "/images/logos/illusion-services.svg",
  },
  {
    name: "Medorii Innovations",
    kind: "role",
    what: "Frontend Developer",
    field: "Web3 gaming",
    year: "2023",
    // no logo yet: shows a cursive "M"
  },
  {
    name: "Stunhaul",
    kind: "role",
    what: "Frontend Developer",
    field: "Ecommerce",
    year: "2022 — 2023",
    // no logo yet: shows a cursive "S"
  },
];