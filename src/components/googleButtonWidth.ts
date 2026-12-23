export function googleButtonWidth(available: number) {
  return Math.max(200, Math.min(320, Math.floor(available)))
}
