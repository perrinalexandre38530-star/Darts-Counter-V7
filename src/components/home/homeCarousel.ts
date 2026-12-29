export const HOME_ROTATION_MS = 8000;
export function homeCarouselIndices(cursor: number, count: number) {
  const size = Math.max(1, count);
  const left = ((cursor % size) + size) % size;
  return { left, right: size > 1 ? (left + 1) % size : -1 };
}
