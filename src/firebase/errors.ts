import type { Auth } from 'firebase/auth';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  target?: {
    projectId?: string;
    databaseId?: string;
  };
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type AppFirebaseErrorCode =
  | 'config-missing'
  | 'auth-disabled'
  | 'auth-network'
  | 'auth-failed'
  | 'permission-denied'
  | 'database-not-found'
  | 'unavailable'
  | 'room-code-collision'
  | 'invalid-room-code'
  | 'room-not-found'
  | 'room-full'
  | 'battle-started'
  | 'self-join'
  | 'already-joined'
  | 'unknown';

export class AppFirebaseError extends Error {
  public readonly code: AppFirebaseErrorCode;

  constructor(code: AppFirebaseErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AppFirebaseError';
    this.code = code;
  }
}

export class RoomCodeCollisionError extends Error {
  public readonly roomCode: string;

  constructor(roomCode: string) {
    super(`Room code ${roomCode} already exists.`);
    this.name = 'RoomCodeCollisionError';
    this.roomCode = roomCode;
  }
}

/**
 * Logs structured Firestore diagnostic context (matching security-rule debugging conventions)
 * and throws an Error whose message is the serialized FirestoreErrorInfo JSON.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  authInstance?: Auth | null,
  target?: { projectId?: string; databaseId?: string },
): never {
  const user = authInstance?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
    ...(target ? { target } : {}),
  };

  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function extractRawCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

function extractRawMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? '');
}

/**
 * Translates Firebase/Auth/Firestore errors into safe, plain-language messages
 * suitable for displaying to players without leaking internal credentials or stack traces.
 */
export function toUserFacingFirebaseError(error: unknown): AppFirebaseError {
  if (error instanceof AppFirebaseError) {
    return error;
  }

  const code = extractRawCode(error);
  const message = extractRawMessage(error).toLowerCase();

  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return new AppFirebaseError(
      'auth-disabled',
      'Anonymous sign-in is not enabled yet. Enable Anonymous Authentication in the Firebase Console and try again.',
      { cause: error },
    );
  }

  if (code === 'auth/network-request-failed') {
    return new AppFirebaseError(
      'auth-network',
      'Could not reach authentication servers. Check your internet connection and try again.',
      { cause: error },
    );
  }

  if (code.startsWith('auth/')) {
    return new AppFirebaseError(
      'auth-failed',
      'Unable to initialize your player session. Please retry in a moment.',
      { cause: error },
    );
  }

  if (
    code === 'permission-denied' ||
    message.includes('missing or insufficient permissions') ||
    message.includes('permission_denied')
  ) {
    return new AppFirebaseError(
      'permission-denied',
      'Permission denied while accessing the room. Publish the latest firestore.rules to your active Firebase project and database, then try again.',
      { cause: error },
    );
  }

  if (code === 'not-found' || message.includes('does not exist for project')) {
    return new AppFirebaseError(
      'database-not-found',
      'The configured Firestore database does not exist for this Firebase project. Clear VITE_FIREBASE_DATABASE_ID to use "(default)" or set a valid database ID.',
      { cause: error },
    );
  }

  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    message.includes('client is offline') ||
    message.includes('network')
  ) {
    return new AppFirebaseError(
      'unavailable',
      'Database is currently unreachable. Check your internet connection and try again.',
      { cause: error },
    );
  }

  if (error instanceof RoomCodeCollisionError) {
    return new AppFirebaseError(
      'room-code-collision',
      'Could not reserve a unique 6-digit room code right now. Please try again.',
      { cause: error },
    );
  }

  return new AppFirebaseError(
    'unknown',
    'Something went wrong while communicating with the room service. Please try again.',
    { cause: error },
  );
}

/**
 * Returns clear Bengali error messages for the Stage 2 Room Joining screen.
 */
export function getJoinRoomErrorMessage(error: unknown): string {
  const appError = toUserFacingFirebaseError(error);

  switch (appError.code) {
    case 'invalid-room-code':
      return 'রুম কোড অবশ্যই ঠিক ৬ সংখ্যার হতে হবে।';
    case 'room-not-found':
      return 'এই রুম কোডে কোনো রুম পাওয়া যায়নি। কোডটি আবার যাচাই করুন।';
    case 'room-full':
      return 'এই রুমটি ইতিমধ্যে পূর্ণ (২/২ জন প্লেয়ার)।';
    case 'battle-started':
      return 'এই রুমের ব্যাটেল ইতিমধ্যে শুরু হয়ে গেছে বা শেষ হয়েছে।';
    case 'self-join':
      return 'আপনি নিজের তৈরি রুমে আবার জয়েন করতে পারবেন না।';
    case 'already-joined':
      return 'আপনি ইতিমধ্যেই এই রুমে জয়েন করেছেন।';
    case 'permission-denied':
      return 'রুমে জয়েন করার অনুমতি পাওয়া যায়নি। Firestore Security Rules আপডেট করে আবার চেষ্টা করুন।';
    case 'database-not-found':
      return 'ডাটাবেস কনফিগারেশন পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'unavailable':
    case 'auth-network':
      return 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ যাচাই করে আবার চেষ্টা করুন।';
    case 'auth-disabled':
    case 'auth-failed':
      return 'প্লেয়ার সেশন প্রস্তুত হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
    default:
      return 'রুমে জয়েন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
}
