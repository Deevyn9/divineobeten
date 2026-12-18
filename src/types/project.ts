// One project, as the landing page's accordion needs it.
export interface ProjectRow {
  slug: string;
  title: string;
  category: string;
  year: string;
  description: string;
  tags: string[];
  /** the picture that trails the cursor (the cover, or a gif/video if the project has a `preview`) */
  preview: string;
  /** the screens that play in the square when a row is open (the cover if there are none) */
  shots: string[];
  live?: string;
  liveLocked?: boolean;
}