/**
 * Pictures for the login and sign-up pages. One is picked each time the page is opened,
 * so visitors see a different one on different visits. To add one: put the file in
 * public/sports/ (credit it in SOURCES.txt) and add a line here.
 * Only pictures we have the right to use: never a stock-photo preview with its watermark.
 */
export interface AuthPicture {
  src: string;
  /** Which part stays in view where the picture is cropped (CSS object-position). */
  position: string;
}

export const AUTH_PICTURES: AuthPicture[] = [
  { src: "/sports/players.webp", position: "50% 35%" },
  { src: "/sports/goal-art.webp", position: "50% 50%" },
  { src: "/sports/balls.webp", position: "50% 45%" },
];

/** In the browser: the server's pick, unless it is the picture shown on the last visit, then the next one. */
export function nextPictureIndex(count: number, fromServer: number, lastShown: number | null): number {
  const i = ((fromServer % count) + count) % count;
  return lastShown !== null && count > 1 && i === lastShown ? (i + 1) % count : i;
}

export function pickAuthIndex(random: () => number = Math.random): number {
  return Math.min(AUTH_PICTURES.length - 1, Math.floor(random() * AUTH_PICTURES.length));
}

export function pickAuthPicture(random: () => number = Math.random): AuthPicture {
  return AUTH_PICTURES[pickAuthIndex(random)];
}
