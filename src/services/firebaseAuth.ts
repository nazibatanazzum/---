import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const driveProvider = new GoogleAuthProvider();
driveProvider.addScope('https://www.googleapis.com/auth/drive.file');
driveProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory cache for Google Drive OAuth access token (never localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveEmail: string | null = null;

export function getCachedDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function getCachedDriveEmail(): string | null {
  return cachedDriveEmail;
}

export function clearDriveToken() {
  cachedDriveAccessToken = null;
  cachedDriveEmail = null;
}

export function subscribeFirebaseAuth(
  onUserChange: (user: User | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearDriveToken();
    }
    onUserChange(user);
  });
}

export async function signInWithGoogleForPortal(): Promise<{
  user: User;
  idToken: string;
  driveAccessToken: string | null;
}> {
  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const idToken = await result.user.getIdToken();
  if (credential?.accessToken) {
    cachedDriveAccessToken = credential.accessToken;
    cachedDriveEmail = result.user.email || null;
  }
  return {
    user: result.user,
    idToken,
    driveAccessToken: cachedDriveAccessToken,
  };
}

export async function connectGoogleDrivePopup(): Promise<{
  accessToken: string;
  email: string;
}> {
  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Drive অ্যাক্সেস টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় অনুমতি দিন।');
  }
  cachedDriveAccessToken = credential.accessToken;
  cachedDriveEmail = result.user.email || '';
  return {
    accessToken: credential.accessToken,
    email: cachedDriveEmail,
  };
}

export async function signOutFirebase() {
  clearDriveToken();
  await signOut(auth);
}
