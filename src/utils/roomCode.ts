/**
 * Generates a unique 6-digit numeric room code for the frontend prototype.
 * Avoids repeating any code already generated during the current browser session.
 */
export function generateUniqueRoomCode(existingCodes: Set<string>): string {
  const min = 100000;
  const range = 900000;

  // Guard against degenerate collisions (practically unreachable in a session)
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let value: number;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buffer = new Uint32Array(1);
      crypto.getRandomValues(buffer);
      value = min + (buffer[0] % range);
    } else {
      value = min + Math.floor(Math.random() * range);
    }

    const code = String(value);
    if (!existingCodes.has(code)) {
      existingCodes.add(code);
      return code;
    }
  }

  const fallback = String(min + ((Date.now() % range) + range) % range);
  existingCodes.add(fallback);
  return fallback;
}

/** Formats a 6-digit code as "482 917" for quick visual scanning. */
export function formatRoomCode(code: string): string {
  const clean = code.replace(/\D/g, '').slice(0, 6);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}
