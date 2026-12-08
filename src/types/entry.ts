// The one shape LinkList reads. Anything that appears as a row (projects, experience, and later notes) is mapped into this.
export type Entry = {
  title: string;
  sub?: string;
  year: string;
  href: string;
  /** image or gif shown in the frame that trails the cursor (projects only) */
  preview?: string;
};