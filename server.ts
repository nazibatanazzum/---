import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  AppNotification,
  ArchivedReport,
  AuthUser,
  CollectionLink,
  MANPOWER_RANKS,
  ManpowerMember,
  ORG_SECTIONS,
  OrgSettings,
  PROGRAM_TYPES,
  ProgramSession,
  ROLE_LABELS,
  UNIONS,
  UserRole,
  WARDS,
  WardName,
} from './src/types/domain.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const AUTHORIZED_SUPER_ADMINS = new Set([
  'kaligonjcultures@gmail.com',
  'chupairdpgps@gmail.com',
]);

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  assignedUnion?: string;
  assignedWard?: string;
  phone?: string;
  avatarUrl?: string;
  signatureDataUrl?: string;
  passwordHash?: string;
  passwordSalt?: string;
  authProvider: 'google' | 'local';
  active: boolean;
  createdAt: string;
}

interface PersistedStore {
  accounts: StoredAccount[];
  members: ManpowerMember[];
  programs: ProgramSession[];
  reports: ArchivedReport[];
  collectionLinks: CollectionLink[];
  notifications: AppNotification[];
  settings: OrgSettings;
}

const DEFAULT_SETTINGS: OrgSettings = {
  orgName: 'বাংলাদেশ জামায়াতে ইসলামী',
  locationName: 'কালিগঞ্জ উপজেলা, গাজীপুর',
  targetDriveEmail: 'kaligonjcultures@gmail.com',
  driveFolderName: 'বাংলাদেশ জামায়াতে ইসলামী - কালিগঞ্জ (জনশক্তি ব্যাকআপ)',
  autoBackupEnabled: true,
  amirName: 'উপজেলা আমীর',
  amirTitle: 'আমীর, কালিগঞ্জ উপজেলা শাখা',
  secretaryName: 'উপজেলা সেক্রেটারি',
  secretaryTitle: 'সেক্রেটারি, কালিগঞ্জ উপজেলা শাখা',
  mohilaLeadName: 'মহিলা বিভাগ দায়িত্বশীলা',
  mohilaLeadTitle: 'সেক্রেটারি, মহিলা বিভাগ (কালিগঞ্জ)',
};

function createInitialStore(): PersistedStore {
  const now = new Date().toISOString();
  return {
    accounts: [
      {
        id: 'acc_kaligonj_super',
        name: 'কালিগঞ্জ উপজেলা অ্যাডমিন',
        email: 'kaligonjcultures@gmail.com',
        role: 'super_admin',
        designation: 'উপজেলা আমীর / কেন্দ্রীয় অ্যাডমিন',
        assignedUnion: 'উপজেলা কেন্দ্র',
        assignedWard: '',
        authProvider: 'google',
        active: true,
        createdAt: now,
      },
      {
        id: 'acc_owner_super',
        name: 'উপজেলা দায়িত্বশীল',
        email: 'chupairdpgps@gmail.com',
        role: 'super_admin',
        designation: 'উপজেলা সুপার অ্যাডমিন',
        assignedUnion: 'উপজেলা কেন্দ্র',
        assignedWard: '',
        authProvider: 'google',
        active: true,
        createdAt: now,
      },
    ],
    members: [],
    programs: [],
    reports: [],
    collectionLinks: [
      {
        id: 'link_default_kaligonj',
        token: crypto.randomBytes(8).toString('hex'),
        label: 'উপজেলা সাধারণ জনশক্তি সংগ্রহ লিংক',
        defaultUnion: 'বাহাদুরসাদী',
        defaultWard: 'ওয়ার্ড ১',
        defaultSection: 'ইউনিয়ন শাখা',
        active: true,
        submissionsCount: 0,
        createdBy: 'কালিগঞ্জ উপজেলা অ্যাডমিন',
        createdAt: now,
      },
    ],
    notifications: [
      {
        id: 'notif_welcome',
        title: 'সিস্টেম প্রস্তুত',
        message: 'বাংলাদেশ জামায়াতে ইসলামী, কালিগঞ্জ উপজেলা জনশক্তি পোর্টাল সক্রিয় হয়েছে।',
        type: 'info',
        readBy: [],
        createdAt: now,
      },
    ],
    settings: DEFAULT_SETTINGS,
  };
}

function getEncryptionKey(): Buffer | null {
  const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  return crypto.scryptSync(raw, 'kaligonj-jamayat-at-rest-salt', 32);
}

function loadStore(): PersistedStore {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_FILE)) {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.encrypted === true && parsed.iv && parsed.tag && parsed.ciphertext) {
      const key = getEncryptionKey();
      if (!key) {
        console.error('Encrypted store detected but DATA_ENCRYPTION_KEY is missing.');
        return createInitialStore();
      }
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(parsed.tag, 'hex'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(parsed.ciphertext, 'hex')),
        decipher.final(),
      ]).toString('utf-8');
      return JSON.parse(decrypted) as PersistedStore;
    }
    return parsed as PersistedStore;
  } catch (err) {
    console.error('Failed to read store, initializing fresh:', err);
    return createInitialStore();
  }
}

function saveStore(data: PersistedStore) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${STORE_FILE}.tmp`;
  const key = getEncryptionKey();
  let serialized: string;
  if (key) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    serialized = JSON.stringify({
      encrypted: true,
      algorithm: 'aes-256-gcm',
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      ciphertext: encrypted.toString('hex'),
    });
  } else {
    serialized = JSON.stringify(data, null, 2);
  }
  fs.writeFileSync(tmpFile, serialized, { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, STORE_FILE);
}

let store: PersistedStore = loadStore();

// SSE clients
const sseClients = new Set<Response>();
function broadcastEvent(event: string, payload: unknown) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

function addNotification(title: string, message: string, type: AppNotification['type']) {
  const notif: AppNotification = {
    id: `notif_${crypto.randomUUID()}`,
    title: sanitizeStr(title, 120),
    message: sanitizeStr(message, 400),
    type,
    readBy: [],
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  if (store.notifications.length > 100) {
    store.notifications = store.notifications.slice(0, 100);
  }
  saveStore(store);
  broadcastEvent('notification', notif);
}

// Crypto helpers
function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function signToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifySessionToken(token: string): { userId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`${header}.${body}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.userId || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    return { userId: String(payload.userId) };
  } catch {
    return null;
  }
}

// Google Firebase ID token verification using Google public X509 certs
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) throw new Error('Failed to fetch Google public certificates');
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

function getFirebaseProjectId(): string {
  if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
    const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8'));
    if (cfg.projectId) return String(cfg.projectId);
  }
  return '';
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ email: string; name: string; picture?: string; sub: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported token algorithm');

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) throw new Error('Unknown signing key');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const isValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
  if (!isValid) throw new Error('Invalid token signature');

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (projectId && payload.aud !== projectId) throw new Error('Token audience mismatch');
  if (projectId && payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Token issuer mismatch');
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) throw new Error('Token expired');
  if (!payload.sub || !payload.email || payload.email_verified !== true) {
    throw new Error('Verified email required');
  }
  return {
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || payload.email),
    picture: payload.picture ? String(payload.picture) : undefined,
    sub: String(payload.sub),
  };
}

function sanitizeStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function toPublicUser(acc: StoredAccount): AuthUser {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    role: acc.role,
    designation: acc.designation,
    assignedUnion: (acc.assignedUnion as AuthUser['assignedUnion']) || '',
    assignedWard: (acc.assignedWard as AuthUser['assignedWard']) || '',
    phone: acc.phone,
    avatarUrl: acc.avatarUrl,
    signatureDataUrl: acc.signatureDataUrl,
    authProvider: acc.authProvider,
  };
}

interface AuthenticatedRequest extends Request {
  user?: StoredAccount;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অননুমোদিত প্রবেশ — অনুগ্রহ করে লগইন করুন।' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'সেশন মেয়াদোত্তীর্ণ হয়েছে — পুনরায় লগইন করুন।' });
    return;
  }
  const account = store.accounts.find((a) => a.id === verified.userId && a.active);
  if (!account) {
    res.status(401).json({ error: 'অ্যাকাউন্ট পাওয়া যায়নি বা নিষ্ক্রিয় করা হয়েছে।' });
    return;
  }
  req.user = account;
  next();
}

function canEditMemberScope(user: StoredAccount, union: string, ward: string, department: string): boolean {
  if (user.role === 'super_admin' || user.role === 'upazila_secretary') return true;
  if (user.role === 'mohila_admin') return department === 'মহিলা বিভাগ';
  if (user.role === 'union_admin') return !user.assignedUnion || user.assignedUnion === union;
  if (user.role === 'ward_admin') {
    return (!user.assignedUnion || user.assignedUnion === union) && (!user.assignedWard || user.assignedWard === ward);
  }
  return false;
}

function validateMemberInput(body: Record<string, unknown>) {
  const name = sanitizeStr(body.name, 120);
  const phone = sanitizeStr(body.phone, 30);
  if (!name) throw new Error('সদস্যের নাম আবশ্যক।');
  const union = UNIONS.includes(body.union as (typeof UNIONS)[number]) ? (body.union as (typeof UNIONS)[number]) : 'উপজেলা কেন্দ্র';
  const ward: WardName | '' = WARDS.includes(body.ward as WardName) ? (body.ward as WardName) : '';
  const section = ORG_SECTIONS.includes(body.section as (typeof ORG_SECTIONS)[number])
    ? (body.section as (typeof ORG_SECTIONS)[number])
    : 'ইউনিয়ন শাখা';
  const rank = MANPOWER_RANKS.includes(body.rank as (typeof MANPOWER_RANKS)[number])
    ? (body.rank as (typeof MANPOWER_RANKS)[number])
    : 'শুভাকাঙ্খী';
  const department = body.department === 'মহিলা বিভাগ' || section === 'মহিলা বিভাগ' ? 'মহিলা বিভাগ' : 'পুরুষ';

  return {
    name,
    guardianName: sanitizeStr(body.guardianName, 120),
    phone,
    email: sanitizeStr(body.email, 120),
    address: sanitizeStr(body.address, 250),
    occupation: sanitizeStr(body.occupation, 100),
    education: sanitizeStr(body.education, 100),
    section,
    union,
    ward,
    rank,
    designation: sanitizeStr(body.designation, 120),
    department: department as 'পুরুষ' | 'মহিলা বিভাগ',
    joinDate: sanitizeStr(body.joinDate, 20) || new Date().toISOString().slice(0, 10),
    bloodGroup: sanitizeStr(body.bloodGroup, 10),
    notes: sanitizeStr(body.notes, 500),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  // Auth bootstrap status
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const hasLocalAdmin = store.accounts.some((a) => a.role === 'super_admin' && Boolean(a.passwordHash));
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    res.json({
      needsAdminSetup: !hasLocalAdmin && !envPasscodeConfigured,
      envPasscodeConfigured,
    });
  });

  // First-run local admin setup
  app.post('/api/auth/claim-admin', (req, res) => {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const hasLocalAdmin = store.accounts.some((a) => a.role === 'super_admin' && Boolean(a.passwordHash));
    if (envPasscodeConfigured || hasLocalAdmin) {
      res.status(409).json({ error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই নির্ধারিত আছে।' });
      return;
    }
    const email = sanitizeStr(req.body?.email, 120).toLowerCase() || 'kaligonjcultures@gmail.com';
    const name = sanitizeStr(req.body?.name, 100) || 'কালিগঞ্জ উপজেলা অ্যাডমিন';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
      return;
    }
    const { hash, salt } = hashPassword(password);
    let acc = store.accounts.find((a) => a.email.toLowerCase() === email);
    if (!acc) {
      acc = {
        id: `acc_${crypto.randomUUID()}`,
        name,
        email,
        role: 'super_admin',
        designation: 'উপজেলা আমীর / সুপার অ্যাডমিন',
        assignedUnion: 'উপজেলা কেন্দ্র',
        assignedWard: '',
        authProvider: 'local',
        active: true,
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: new Date().toISOString(),
      };
      store.accounts.push(acc);
    } else {
      acc.name = name || acc.name;
      acc.passwordHash = hash;
      acc.passwordSalt = salt;
      acc.role = 'super_admin';
    }
    saveStore(store);
    const token = signToken({ userId: acc.id });
    res.json({ token, user: toPublicUser(acc) });
  });

  // Local login (email/password or env ADMIN_PASSCODE)
  app.post('/api/auth/login', (req, res) => {
    const identifier = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'ইমেইল এবং পাসওয়ার্ড দিন।' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && password.length === envPasscode.length) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      if (crypto.timingSafeEqual(a, b)) {
        const superAcc =
          store.accounts.find((acc) => acc.email === identifier && acc.role === 'super_admin') ||
          store.accounts.find((acc) => acc.role === 'super_admin')!;
        const token = signToken({ userId: superAcc.id });
        res.json({ token, user: toPublicUser(superAcc) });
        return;
      }
    }

    const account = store.accounts.find((a) => a.email.toLowerCase() === identifier && a.active);
    if (!account || !account.passwordHash || !account.passwordSalt) {
      res.status(401).json({ error: 'ভুল ইমেইল অথবা পাসওয়ার্ড।' });
      return;
    }
    if (!verifyPassword(password, account.passwordHash, account.passwordSalt)) {
      res.status(401).json({ error: 'ভুল ইমেইল অথবা পাসওয়ার্ড।' });
      return;
    }
    const token = signToken({ userId: account.id });
    res.json({ token, user: toPublicUser(account) });
  });

  // Google Sign-In via verified Firebase ID token
  app.post('/api/auth/google', async (req, res) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      if (!idToken) {
        res.status(400).json({ error: 'গুগল টোকেন পাওয়া যায়নি।' });
        return;
      }
      const verified = await verifyFirebaseIdToken(idToken);
      let account = store.accounts.find((a) => a.email.toLowerCase() === verified.email);
      if (!account) {
        const isSuper = AUTHORIZED_SUPER_ADMINS.has(verified.email);
        account = {
          id: `acc_${crypto.randomUUID()}`,
          name: verified.name,
          email: verified.email,
          role: isSuper ? 'super_admin' : 'viewer',
          designation: isSuper ? 'উপজেলা সুপার অ্যাডমিন' : 'অনুমোদিত সদস্য (পরিদর্শক)',
          assignedUnion: isSuper ? 'উপজেলা কেন্দ্র' : '',
          assignedWard: '',
          avatarUrl: verified.picture,
          authProvider: 'google',
          active: true,
          createdAt: new Date().toISOString(),
        };
        store.accounts.push(account);
        saveStore(store);
      } else {
        if (AUTHORIZED_SUPER_ADMINS.has(verified.email)) {
          account.role = 'super_admin';
        }
        if (verified.picture && !account.avatarUrl) account.avatarUrl = verified.picture;
        saveStore(store);
      }
      if (!account.active) {
        res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে।' });
        return;
      }
      const token = signToken({ userId: account.id });
      res.json({ token, user: toPublicUser(account) });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'গুগল অথেন্টিকেশন ব্যর্থ হয়েছে।' });
    }
  });

  // Public collection link info & submission
  app.get('/api/public/collection/:token', (req, res) => {
    const link = store.collectionLinks.find((l) => l.token === req.params.token && l.active);
    if (!link) {
      res.status(404).json({ error: 'ডাটা সংগ্রহের লিংকটি অকার্যকর বা বন্ধ রয়েছে।' });
      return;
    }
    res.json({
      link: {
        label: link.label,
        defaultUnion: link.defaultUnion,
        defaultWard: link.defaultWard,
        defaultSection: link.defaultSection,
      },
      orgName: store.settings.orgName,
      locationName: store.settings.locationName,
      logoDataUrl: store.settings.logoDataUrl || '',
    });
  });

  app.post('/api/public/collect', (req, res) => {
    const token = sanitizeStr(req.body?.token, 64);
    const link = store.collectionLinks.find((l) => l.token === token && l.active);
    if (!link) {
      res.status(403).json({ error: 'অবৈধ বা মেয়াদোত্তীর্ণ সংগ্রহ লিংক।' });
      return;
    }
    try {
      const clean = validateMemberInput(req.body || {});
      const now = new Date().toISOString();
      const member: ManpowerMember = {
        id: `mem_${crypto.randomUUID()}`,
        serialNo: store.members.length + 1,
        ...clean,
        submittedVia: 'collection_link',
        createdBy: `লিংক: ${link.label}`,
        createdAt: now,
        updatedAt: now,
      };
      store.members.push(member);
      link.submissionsCount += 1;
      saveStore(store);
      broadcastEvent('sync', { type: 'member_added', member });
      addNotification(
        'লিংক থেকে নতুন জনশক্তি এন্ট্রি',
        `${member.name} (${member.union}${member.ward ? ', ' + member.ward : ''}) সংগ্রহ লিংকের মাধ্যমে যুক্ত হয়েছেন।`,
        'submission'
      );
      res.status(201).json({ ok: true, member });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'অবৈধ তথ্য।' });
    }
  });

  // Authenticated SSE real-time stream (uses fetch ReadableStream with Bearer header)
  app.get('/api/events', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Get full workspace snapshot (scoped by user role)
  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    res.json({
      user: toPublicUser(user),
      members: store.members,
      programs: store.programs,
      reports: store.reports,
      collectionLinks: user.role === 'viewer' ? [] : store.collectionLinks,
      notifications: store.notifications,
      settings: store.settings,
      accounts: user.role === 'super_admin' ? store.accounts.map(toPublicUser) : [],
    });
  });

  // Profile management
  app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const name = sanitizeStr(req.body?.name, 120);
    const designation = sanitizeStr(req.body?.designation, 120);
    const phone = sanitizeStr(req.body?.phone, 30);
    const signatureDataUrl = typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl.slice(0, 400000) : undefined;
    if (name) user.name = name;
    if (designation) user.designation = designation;
    if (phone !== undefined) user.phone = phone;
    if (signatureDataUrl !== undefined) user.signatureDataUrl = signatureDataUrl;

    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
      const { hash, salt } = hashPassword(req.body.newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
    }
    saveStore(store);
    res.json({ user: toPublicUser(user) });
  });

  // Account & RBAC management (Super Admin only)
  app.post('/api/accounts', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধুমাত্র সুপার অ্যাডমিন নতুন ব্যবহারকারী তৈরি করতে পারবেন।' });
      return;
    }
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const name = sanitizeStr(req.body?.name, 120);
    const role = (Object.keys(ROLE_LABELS).includes(req.body?.role) ? req.body.role : 'union_admin') as UserRole;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !name) {
      res.status(400).json({ error: 'নাম এবং ইমেইল/ইউজারনেম আবশ্যক।' });
      return;
    }
    if (store.accounts.some((a) => a.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'এই ইমেইল দিয়ে অ্যাকাউন্ট ইতিমধ্যেই রয়েছে।' });
      return;
    }
    const creds = password.length >= 6 ? hashPassword(password) : undefined;
    const newAcc: StoredAccount = {
      id: `acc_${crypto.randomUUID()}`,
      name,
      email,
      role,
      designation: sanitizeStr(req.body?.designation, 120) || ROLE_LABELS[role],
      assignedUnion: sanitizeStr(req.body?.assignedUnion, 80),
      assignedWard: sanitizeStr(req.body?.assignedWard, 40),
      phone: sanitizeStr(req.body?.phone, 30),
      passwordHash: creds?.hash,
      passwordSalt: creds?.salt,
      authProvider: creds ? 'local' : 'google',
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(newAcc);
    saveStore(store);
    res.status(201).json({ account: toPublicUser(newAcc) });
  });

  app.put('/api/accounts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধুমাত্র সুপার অ্যাডমিন পারমিশন পরিবর্তন করতে পারবেন।' });
      return;
    }
    const target = store.accounts.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }
    if (req.body?.role && Object.keys(ROLE_LABELS).includes(req.body.role)) {
      target.role = req.body.role as UserRole;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) target.name = sanitizeStr(req.body.name, 120);
    if (typeof req.body?.designation === 'string') target.designation = sanitizeStr(req.body.designation, 120);
    if (typeof req.body?.assignedUnion === 'string') target.assignedUnion = sanitizeStr(req.body.assignedUnion, 80);
    if (typeof req.body?.assignedWard === 'string') target.assignedWard = sanitizeStr(req.body.assignedWard, 40);
    if (typeof req.body?.active === 'boolean' && target.id !== actor.id) target.active = req.body.active;
    if (typeof req.body?.password === 'string' && req.body.password.length >= 6) {
      const { hash, salt } = hashPassword(req.body.password);
      target.passwordHash = hash;
      target.passwordSalt = salt;
    }
    saveStore(store);
    res.json({ account: toPublicUser(target) });
  });

  // Manpower CRUD
  app.post('/api/members', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    try {
      const clean = validateMemberInput(req.body || {});
      if (!canEditMemberScope(user, clean.union, clean.ward, clean.department)) {
        res.status(403).json({ error: 'আপনার শাখার বাইরে তথ্য সংযোজনের অনুমতি নেই।' });
        return;
      }
      const now = new Date().toISOString();
      const member: ManpowerMember = {
        id: `mem_${crypto.randomUUID()}`,
        serialNo: store.members.length + 1,
        ...clean,
        submittedVia: 'dashboard',
        createdBy: user.name,
        createdAt: now,
        updatedAt: now,
      };
      store.members.push(member);
      saveStore(store);
      broadcastEvent('sync', { type: 'member_added', member });
      addNotification('নতুন জনশক্তি যুক্ত', `${member.name} (${member.rank}, ${member.union}) তালিকায় যুক্ত হয়েছেন।`, 'success');
      res.status(201).json({ member });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'অবৈধ তথ্য।' });
    }
  });

  app.put('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const idx = store.members.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'সদস্য পাওয়া যায়নি।' });
      return;
    }
    const existing = store.members[idx];
    if (!canEditMemberScope(user, existing.union, existing.ward, existing.department)) {
      res.status(403).json({ error: 'এই সদস্যের তথ্য পরিবর্তনের অনুমতি নেই।' });
      return;
    }
    try {
      const clean = validateMemberInput(req.body || {});
      if (!canEditMemberScope(user, clean.union, clean.ward, clean.department)) {
        res.status(403).json({ error: 'নির্বাচিত শাখায় পরিবর্তনের অনুমতি নেই।' });
        return;
      }
      const updated: ManpowerMember = {
        ...existing,
        ...clean,
        updatedAt: new Date().toISOString(),
      };
      store.members[idx] = updated;
      saveStore(store);
      broadcastEvent('sync', { type: 'member_updated', member: updated });
      res.json({ member: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'অবৈধ তথ্য।' });
    }
  });

  app.delete('/api/members/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const existing = store.members.find((m) => m.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'সদস্য পাওয়া যায়নি।' });
      return;
    }
    if (!canEditMemberScope(user, existing.union, existing.ward, existing.department)) {
      res.status(403).json({ error: 'এই তথ্য মুছে ফেলার অনুমতি নেই।' });
      return;
    }
    store.members = store.members
      .filter((m) => m.id !== req.params.id)
      .map((m, i) => ({ ...m, serialNo: i + 1 }));
    saveStore(store);
    broadcastEvent('sync', { type: 'member_deleted', id: req.params.id });
    res.json({ ok: true });
  });

  // Programs & Attendance
  app.post('/api/programs', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'viewer') {
      res.status(403).json({ error: 'পরিদর্শক প্রোগ্রাম তৈরি করতে পারবেন না।' });
      return;
    }
    const b = req.body || {};
    const programType = PROGRAM_TYPES.includes(b.programType) ? b.programType : 'কর্মী বৈঠক';
    const title = sanitizeStr(b.title, 160) || programType;
    const records = Array.isArray(b.records) ? b.records.slice(0, 2000) : [];
    const presentCount = records.filter((r: { status: string }) => r.status === 'present').length;
    const absentCount = records.filter((r: { status: string }) => r.status === 'absent').length;
    const excusedCount = records.filter((r: { status: string }) => r.status === 'excused').length;
    const now = new Date().toISOString();

    const session: ProgramSession = {
      id: `prg_${crypto.randomUUID()}`,
      title,
      programType,
      customTypeName: sanitizeStr(b.customTypeName, 100),
      date: sanitizeStr(b.date, 20) || now.slice(0, 10),
      time: sanitizeStr(b.time, 20) || '16:00',
      venue: sanitizeStr(b.venue, 160),
      branchScope: ['উপজেলা', 'ইউনিয়ন', 'ওয়ার্ড', 'মহিলা বিভাগ'].includes(b.branchScope) ? b.branchScope : 'উপজেলা',
      union: UNIONS.includes(b.union) ? b.union : '',
      ward: WARDS.includes(b.ward) ? b.ward : '',
      records,
      presentCount,
      absentCount,
      excusedCount,
      totalCount: records.length,
      submittedToUpazila: Boolean(b.submittedToUpazila),
      submittedAt: b.submittedToUpazila ? now : undefined,
      submittedBy: b.submittedToUpazila ? user.name : undefined,
      summaryNotes: sanitizeStr(b.summaryNotes, 1000),
      createdBy: user.name,
      createdAt: now,
      updatedAt: now,
    };
    store.programs.unshift(session);
    saveStore(store);
    broadcastEvent('sync', { type: 'program_added', program: session });
    addNotification(
      session.submittedToUpazila ? 'উপজেলায় হাজিরা প্রেরণ' : 'নতুন প্রোগ্রাম ও হাজিরা সংরক্ষণ',
      `${session.title} (${session.date}) — উপস্থিত: ${session.presentCount}/${session.totalCount}`,
      session.submittedToUpazila ? 'submission' : 'info'
    );
    res.status(201).json({ program: session });
  });

  app.put('/api/programs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'viewer') {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    const idx = store.programs.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'প্রোগ্রাম পাওয়া যায়নি।' });
      return;
    }
    const prev = store.programs[idx];
    const b = req.body || {};
    const records = Array.isArray(b.records) ? b.records.slice(0, 2000) : prev.records;
    const presentCount = records.filter((r: { status: string }) => r.status === 'present').length;
    const absentCount = records.filter((r: { status: string }) => r.status === 'absent').length;
    const excusedCount = records.filter((r: { status: string }) => r.status === 'excused').length;
    const now = new Date().toISOString();
    const justSubmitted = Boolean(b.submittedToUpazila) && !prev.submittedToUpazila;

    const updated: ProgramSession = {
      ...prev,
      title: sanitizeStr(b.title, 160) || prev.title,
      venue: b.venue !== undefined ? sanitizeStr(b.venue, 160) : prev.venue,
      date: b.date ? sanitizeStr(b.date, 20) : prev.date,
      time: b.time ? sanitizeStr(b.time, 20) : prev.time,
      summaryNotes: b.summaryNotes !== undefined ? sanitizeStr(b.summaryNotes, 1000) : prev.summaryNotes,
      records,
      presentCount,
      absentCount,
      excusedCount,
      totalCount: records.length,
      submittedToUpazila: b.submittedToUpazila !== undefined ? Boolean(b.submittedToUpazila) : prev.submittedToUpazila,
      submittedAt: justSubmitted ? now : prev.submittedAt,
      submittedBy: justSubmitted ? user.name : prev.submittedBy,
      updatedAt: now,
    };
    store.programs[idx] = updated;
    saveStore(store);
    broadcastEvent('sync', { type: 'program_updated', program: updated });
    if (justSubmitted) {
      addNotification(
        'উপজেলায় উপস্থিতি তালিকা প্রেরিত',
        `${updated.union || updated.branchScope} শাখা থেকে "${updated.title}" প্রোগ্রামের হাজিরা উপজেলায় প্রেরণ করা হয়েছে।`,
        'submission'
      );
    }
    res.json({ program: updated });
  });

  app.delete('/api/programs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'super_admin' && user.role !== 'upazila_secretary') {
      res.status(403).json({ error: 'শুধুমাত্র উপজেলা দায়িত্বশীল প্রোগ্রাম মুছতে পারবেন।' });
      return;
    }
    store.programs = store.programs.filter((p) => p.id !== req.params.id);
    saveStore(store);
    broadcastEvent('sync', { type: 'program_deleted', id: req.params.id });
    res.json({ ok: true });
  });

  // Archived reports
  app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'viewer') {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    const b = req.body || {};
    const report: ArchivedReport = {
      id: `rep_${crypto.randomUUID()}`,
      title: sanitizeStr(b.title, 180) || 'মাসিক সাংগঠনিক প্রতিবেদন',
      reportType: ['program_report', 'manpower_summary', 'monthly_report'].includes(b.reportType)
        ? b.reportType
        : 'program_report',
      programType: sanitizeStr(b.programType, 80) as ArchivedReport['programType'],
      branchLabel: sanitizeStr(b.branchLabel, 120) || 'কালিগঞ্জ উপজেলা',
      dateFrom: sanitizeStr(b.dateFrom, 20),
      dateTo: sanitizeStr(b.dateTo, 20),
      stats: {
        totalMembers: Number(b.stats?.totalMembers) || 0,
        totalPrograms: Number(b.stats?.totalPrograms) || 0,
        avgAttendanceRate: Number(b.stats?.avgAttendanceRate) || 0,
        presentTotal: Number(b.stats?.presentTotal) || 0,
        absentTotal: Number(b.stats?.absentTotal) || 0,
      },
      notes: sanitizeStr(b.notes, 2000),
      driveFileId: sanitizeStr(b.driveFileId, 160) || undefined,
      driveWebViewLink: sanitizeStr(b.driveWebViewLink, 300) || undefined,
      createdBy: user.name,
      createdAt: new Date().toISOString(),
    };
    store.reports.unshift(report);
    saveStore(store);
    broadcastEvent('sync', { type: 'report_added', report });
    addNotification('প্রতিবেদন আর্কাইভ সম্পন্ন', `"${report.title}" আর্কাইভে সংরক্ষিত হয়েছে।`, 'success');
    res.status(201).json({ report });
  });

  app.delete('/api/reports/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'super_admin' && user.role !== 'upazila_secretary') {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    store.reports = store.reports.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // Collection Links
  app.post('/api/collection-links', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'viewer') {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    const b = req.body || {};
    const link: CollectionLink = {
      id: `link_${crypto.randomUUID()}`,
      token: crypto.randomBytes(10).toString('hex'),
      label: sanitizeStr(b.label, 140) || 'জনশক্তি তথ্য সংগ্রহ লিংক',
      defaultUnion: UNIONS.includes(b.defaultUnion) ? b.defaultUnion : 'বাহাদুরসাদী',
      defaultWard: WARDS.includes(b.defaultWard) ? b.defaultWard : '',
      defaultSection: ORG_SECTIONS.includes(b.defaultSection) ? b.defaultSection : 'ইউনিয়ন শাখা',
      active: true,
      submissionsCount: 0,
      createdBy: user.name,
      createdAt: new Date().toISOString(),
    };
    store.collectionLinks.unshift(link);
    saveStore(store);
    broadcastEvent('sync', { type: 'links_changed' });
    res.status(201).json({ link });
  });

  app.patch('/api/collection-links/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role === 'viewer') {
      res.status(403).json({ error: 'অনুমতি নেই।' });
      return;
    }
    const link = store.collectionLinks.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'লিংক পাওয়া যায়নি।' });
      return;
    }
    if (typeof req.body?.active === 'boolean') link.active = req.body.active;
    saveStore(store);
    res.json({ link });
  });

  // Settings (logo, signatures, Drive folder info)
  app.put('/api/settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'super_admin' && user.role !== 'upazila_secretary') {
      res.status(403).json({ error: 'সেটিংস পরিবর্তনের অনুমতি নেই।' });
      return;
    }
    const b = req.body || {};
    const s = store.settings;
    if (typeof b.orgName === 'string' && b.orgName.trim()) s.orgName = sanitizeStr(b.orgName, 160);
    if (typeof b.locationName === 'string' && b.locationName.trim()) s.locationName = sanitizeStr(b.locationName, 160);
    if (typeof b.targetDriveEmail === 'string') s.targetDriveEmail = sanitizeStr(b.targetDriveEmail, 120);
    if (typeof b.driveFolderName === 'string' && b.driveFolderName.trim()) s.driveFolderName = sanitizeStr(b.driveFolderName, 160);
    if (typeof b.driveFolderId === 'string') s.driveFolderId = sanitizeStr(b.driveFolderId, 160);
    if (typeof b.autoBackupEnabled === 'boolean') s.autoBackupEnabled = b.autoBackupEnabled;
    if (typeof b.lastDriveBackupAt === 'string') s.lastDriveBackupAt = sanitizeStr(b.lastDriveBackupAt, 50);
    if (typeof b.logoDataUrl === 'string') s.logoDataUrl = b.logoDataUrl.slice(0, 600000);
    if (typeof b.amirName === 'string') s.amirName = sanitizeStr(b.amirName, 120);
    if (typeof b.amirTitle === 'string') s.amirTitle = sanitizeStr(b.amirTitle, 140);
    if (typeof b.amirSignatureDataUrl === 'string') s.amirSignatureDataUrl = b.amirSignatureDataUrl.slice(0, 400000);
    if (typeof b.secretaryName === 'string') s.secretaryName = sanitizeStr(b.secretaryName, 120);
    if (typeof b.secretaryTitle === 'string') s.secretaryTitle = sanitizeStr(b.secretaryTitle, 140);
    if (typeof b.secretarySignatureDataUrl === 'string') s.secretarySignatureDataUrl = b.secretarySignatureDataUrl.slice(0, 400000);
    if (typeof b.mohilaLeadName === 'string') s.mohilaLeadName = sanitizeStr(b.mohilaLeadName, 120);
    if (typeof b.mohilaLeadTitle === 'string') s.mohilaLeadTitle = sanitizeStr(b.mohilaLeadTitle, 140);
    if (typeof b.mohilaSignatureDataUrl === 'string') s.mohilaSignatureDataUrl = b.mohilaSignatureDataUrl.slice(0, 400000);

    saveStore(store);
    broadcastEvent('sync', { type: 'settings_updated', settings: s });
    res.json({ settings: s });
  });

  // Notifications read ack
  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.user!.id;
    for (const n of store.notifications) {
      if (!n.readBy.includes(uid)) n.readBy.push(uid);
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Bulk restore/import (Super Admin only)
  app.post('/api/backup/restore', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    if (user.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধুমাত্র সুপার অ্যাডমিন ব্যাকআপ রিস্টোর করতে পারবেন।' });
      return;
    }
    const b = req.body || {};
    if (!Array.isArray(b.members)) {
      res.status(400).json({ error: 'সঠিক ব্যাকআপ ফাইল নয়।' });
      return;
    }
    const restoredMembers: ManpowerMember[] = [];
    for (const raw of b.members.slice(0, 5000)) {
      try {
        const clean = validateMemberInput(raw);
        restoredMembers.push({
          id: sanitizeStr(raw.id, 80) || `mem_${crypto.randomUUID()}`,
          serialNo: restoredMembers.length + 1,
          ...clean,
          createdBy: sanitizeStr(raw.createdBy, 100) || user.name,
          createdAt: sanitizeStr(raw.createdAt, 40) || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // skip invalid entries
      }
    }
    store.members = restoredMembers;
    if (Array.isArray(b.programs)) store.programs = b.programs.slice(0, 2000);
    if (Array.isArray(b.reports)) store.reports = b.reports.slice(0, 1000);
    saveStore(store);
    broadcastEvent('sync', { type: 'restored' });
    addNotification('ডাটাবেস রিস্টোর সম্পন্ন', `${restoredMembers.length} জন জনশক্তির তথ্য রিস্টোর করা হয়েছে।`, 'success');
    res.json({ ok: true, count: restoredMembers.length });
  });

  // Vite middleware in dev, static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kaligonj Manpower Portal listening on http://localhost:${PORT}`);
  });
}

startServer();
