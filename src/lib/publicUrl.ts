/** A file in public/, under the base path the site is served at (GitHub Pages serves it under the repository name). */
export const publicUrl = (path: string): string =>
  `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
