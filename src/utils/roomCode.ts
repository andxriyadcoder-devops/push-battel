const ROOM_CODE_PATTERN = /^[0-9]{6}$/;

/**
 * Generates a single random 6-digit numeric room code candidate ("100000"–"999999").
 * Uniqueness against persisted rooms MUST be enforced via a Firestore transaction,
 * never solely in client memory.
 */
export function generateRoomCodeCandidate(): string {
  const min = 100000;
  const range = 900000;

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return String(min + (buffer[0] % range));
  }

  return String(min + Math.floor(Math.random() * range));
}

/** Validates that a room code is strictly a 6-digit numeric string. */
export function isValidRoomCode(code: string): boolean {
  return typeof code === 'string' && ROOM_CODE_PATTERN.test(code);
}

/**
 * Generates a random 6-digit numeric room code avoiding values in the supplied set.
 * Retained for local/unit-test utility compatibility; database uniqueness uses Firestore transactions.
 */
export function generateUniqueRoomCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = generateRoomCodeCandidate();
    if (!existingCodes.has(code)) {
      existingCodes.add(code);
      return code;
    }
  }

  const fallback = String(100000 + ((Date.now() % 900000) + 900000) % 900000);
  existingCodes.add(fallback);
  return fallback;
}

/** Formats a 6-digit code as "482 917" for quick visual scanning. */
export function formatRoomCode(code: string): string {
  const clean = code.replace(/\D/g, '').slice(0, 6);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}

/**
 * Strips accidental whitespace and formatting hyphens from user-entered room codes
 * while preserving non-digit characters so validation can reject invalid input explicitly.
 */
export function normalizeRoomCodeInput(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s-]+/g, '');
}

export interface RoomCodeValidationResult {
  valid: boolean;
  code: string;
  error: string | null;
}

/** Validates formatted or unformatted room-code input and returns a clear Bengali error message. */
export function validateJoinRoomCode(raw: string): RoomCodeValidationResult {
  const normalized = normalizeRoomCodeInput(raw);

  if (!normalized) {
    return {
      valid: false,
      code: '',
      error: '৬ সংখ্যার রুম কোড লিখুন।',
    };
  }

  if (/[^0-9]/.test(normalized)) {
    return {
      valid: false,
      code: normalized,
      error: 'শুধু সংখ্যা (0–9) ব্যবহার করে ৬ সংখ্যার কোড লিখুন।',
    };
  }

  if (!isValidRoomCode(normalized)) {
    return {
      valid: false,
      code: normalized,
      error: 'রুম কোড অবশ্যই ঠিক ৬ সংখ্যার হতে হবে।',
    };
  }

  return {
    valid: true,
    code: normalized,
    error: null,
  };
}
