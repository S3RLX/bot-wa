export const xpForLevel = (level) => 50 * (level - 1) ** 2;
export const levelFromXp = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;

export function progress(xp) {
  const level = levelFromXp(xp);
  const base = xpForLevel(level);
  const needed = xpForLevel(level + 1) - base;
  return { level, current: xp - base, needed };
}

export const bar = (ratio, size = 10) => {
  const filled = Math.round(Math.min(1, Math.max(0, ratio)) * size);
  return '▰'.repeat(filled) + '▱'.repeat(size - filled);
};
