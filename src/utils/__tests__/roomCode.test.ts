import { describe, expect, it } from 'vitest';
import {
  formatRoomCode,
  generateRoomCodeCandidate,
  generateUniqueRoomCode,
  isValidRoomCode,
  normalizeRoomCodeInput,
  validateJoinRoomCode,
} from '../roomCode';

describe('roomCode utilities', () => {
  it('generates 6-digit numeric candidates within 100000–999999', () => {
    for (let i = 0; i < 100; i += 1) {
      const code = generateRoomCodeCandidate();
      expect(code).toMatch(/^[0-9]{6}$/);
      const numeric = Number(code);
      expect(numeric).toBeGreaterThanOrEqual(100000);
      expect(numeric).toBeLessThanOrEqual(999999);
    }
  });

  it('validates strictly 6-digit room codes', () => {
    expect(isValidRoomCode('100000')).toBe(true);
    expect(isValidRoomCode('482917')).toBe(true);
    expect(isValidRoomCode('000001')).toBe(true);

    expect(isValidRoomCode('')).toBe(false);
    expect(isValidRoomCode('12345')).toBe(false);
    expect(isValidRoomCode('1234567')).toBe(false);
    expect(isValidRoomCode('482 91')).toBe(false);
    expect(isValidRoomCode('48A917')).toBe(false);
    expect(isValidRoomCode(' 482917')).toBe(false);
    expect(isValidRoomCode('482917 ')).toBe(false);
    expect(isValidRoomCode('abcdef')).toBe(false);
  });

  it('formats room codes into readable 3-3 digit groups', () => {
    expect(formatRoomCode('482917')).toBe('482 917');
    expect(formatRoomCode('482')).toBe('482');
    expect(formatRoomCode('48')).toBe('48');
    expect(formatRoomCode('482-917')).toBe('482 917');
    expect(formatRoomCode('123456789')).toBe('123 456');
    expect(formatRoomCode('')).toBe('');
  });

  it('adds generated codes to the provided set in generateUniqueRoomCode', () => {
    const existing = new Set<string>();
    const codes = Array.from({ length: 25 }, () => generateUniqueRoomCode(existing));

    expect(new Set(codes).size).toBe(25);
    expect(existing.size).toBe(25);
    for (const code of codes) {
      expect(isValidRoomCode(code)).toBe(true);
    }
  });

  it('normalizes accidental spaces and hyphens without erasing invalid letters', () => {
    expect(normalizeRoomCodeInput(' 482 917 ')).toBe('482917');
    expect(normalizeRoomCodeInput('482-917')).toBe('482917');
    expect(normalizeRoomCodeInput('48 29 17')).toBe('482917');
    expect(normalizeRoomCodeInput('48A 917')).toBe('48A917');
  });

  it('validates formatted and unformatted join codes with Bengali messages', () => {
    expect(validateJoinRoomCode('482917')).toEqual({ valid: true, code: '482917', error: null });
    expect(validateJoinRoomCode(' 482 917 ')).toEqual({ valid: true, code: '482917', error: null });
    expect(validateJoinRoomCode('482-917')).toEqual({ valid: true, code: '482917', error: null });

    expect(validateJoinRoomCode('   ')).toMatchObject({ valid: false });
    expect(validateJoinRoomCode('   ').error).toContain('৬ সংখ্যার');

    expect(validateJoinRoomCode('48291')).toMatchObject({ valid: false });
    expect(validateJoinRoomCode('48291').error).toContain('ঠিক ৬ সংখ্যার');

    expect(validateJoinRoomCode('4829178')).toMatchObject({ valid: false });
    expect(validateJoinRoomCode('48A917')).toMatchObject({ valid: false });
    expect(validateJoinRoomCode('48A917').error).toContain('শুধু সংখ্যা');
  });
});
