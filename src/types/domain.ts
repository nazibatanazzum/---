export const UNIONS = [
  'উপজেলা কেন্দ্র',
  'বাহাদুরসাদী',
  'বক্তারপুর',
  'মোক্তারপুর',
  'জাঙ্গালিয়া',
  'জামালপুর',
  'জামালপুর ৬নং ওয়ার্ড',
  'তুমলিয়া',
  'নাগরী',
] as const;

export const UNION_BRANCHES = [
  'বাহাদুরসাদী',
  'বক্তারপুর',
  'মোক্তারপুর',
  'জাঙ্গালিয়া',
  'জামালপুর',
  'জামালপুর ৬নং ওয়ার্ড',
  'তুমলিয়া',
  'নাগরী',
] as const;

export const WARDS = [
  'ওয়ার্ড ১',
  'ওয়ার্ড ২',
  'ওয়ার্ড ৩',
  'ওয়ার্ড ৪',
  'ওয়ার্ড ৫',
  'ওয়ার্ড ৬',
  'ওয়ার্ড ৭',
  'ওয়ার্ড ৮',
  'ওয়ার্ড ৯',
] as const;

export const ORG_SECTIONS = [
  'আমীর',
  'সেক্রেটারি',
  'মহিলা বিভাগ',
  'উপজেলা ইউনিট',
  'উপজেলা মজলিশে শূরা',
  'উপজেলা কর্ম পরিষদ',
  'ইউনিয়ন শাখা',
  'ওয়ার্ড শাখা',
] as const;

export const MANPOWER_RANKS = [
  'শুভাকাঙ্খী',
  'সহযোগী সদস্য',
  'কর্মী',
  'অগ্রসর কর্মী',
  'রুকন প্রার্থী',
  'রুকন (সদস্য)',
] as const;

export const PROGRAM_TYPES = [
  'কর্মী বৈঠক',
  'কর্মী সম্মেলন',
  'সাধারণ সভা',
  'মাসিক রিপোর্ট বৈঠক',
  'গ্রুপ দাওয়াত',
  'রুকন বৈঠক',
  'মজলিশে শূরা',
  'বিক্ষোভ মিছিল',
  'গণ মিছিল',
  'গণ সমাবেশ',
  'রুকন সম্মেলন',
  'নার্সিং',
  'অন্যান্য',
] as const;

export type UnionName = (typeof UNIONS)[number];
export type WardName = (typeof WARDS)[number];
export type OrgSection = (typeof ORG_SECTIONS)[number];
export type ManpowerRank = (typeof MANPOWER_RANKS)[number];
export type ProgramType = (typeof PROGRAM_TYPES)[number];

export type UserRole =
  | 'super_admin'
  | 'upazila_secretary'
  | 'mohila_admin'
  | 'union_admin'
  | 'ward_admin'
  | 'viewer';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'উপজেলা আমীর / সুপার অ্যাডমিন',
  upazila_secretary: 'উপজেলা সেক্রেটারি / দায়িত্বশীল',
  mohila_admin: 'মহিলা বিভাগ দায়িত্বশীল',
  union_admin: 'ইউনিয়ন শাখা দায়িত্বশীল',
  ward_admin: 'ওয়ার্ড শাখা দায়িত্বশীল',
  viewer: 'পরিদর্শক (শুধু দর্শন)',
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  assignedUnion?: UnionName | '';
  assignedWard?: WardName | '';
  phone?: string;
  avatarUrl?: string;
  signatureDataUrl?: string;
  authProvider: 'google' | 'local';
}

export interface ManpowerMember {
  id: string;
  serialNo: number;
  name: string;
  guardianName: string;
  phone: string;
  email: string;
  address: string;
  occupation: string;
  education: string;
  section: OrgSection;
  union: UnionName;
  ward: WardName | '';
  rank: ManpowerRank;
  designation: string;
  department: 'পুরুষ' | 'মহিলা বিভাগ';
  joinDate: string;
  bloodGroup: string;
  notes: string;
  submittedVia?: 'dashboard' | 'collection_link';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'excused';

export interface AttendanceRecord {
  memberId: string;
  memberName: string;
  rank: ManpowerRank;
  union: UnionName;
  ward: WardName | '';
  phone: string;
  status: AttendanceStatus;
  note?: string;
}

export interface ProgramSession {
  id: string;
  title: string;
  programType: ProgramType;
  customTypeName?: string;
  date: string;
  time: string;
  venue: string;
  branchScope: 'উপজেলা' | 'ইউনিয়ন' | 'ওয়ার্ড' | 'মহিলা বিভাগ';
  union: UnionName | '';
  ward: WardName | '';
  records: AttendanceRecord[];
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  totalCount: number;
  submittedToUpazila: boolean;
  submittedAt?: string;
  submittedBy?: string;
  summaryNotes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArchivedReport {
  id: string;
  title: string;
  reportType: 'program_report' | 'manpower_summary' | 'monthly_report';
  programType?: ProgramType | 'সকল প্রোগ্রাম';
  branchLabel: string;
  dateFrom: string;
  dateTo: string;
  stats: {
    totalMembers: number;
    totalPrograms: number;
    avgAttendanceRate: number;
    presentTotal: number;
    absentTotal: number;
  };
  notes: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  createdBy: string;
  createdAt: string;
}

export interface CollectionLink {
  id: string;
  token: string;
  label: string;
  defaultUnion: UnionName;
  defaultWard: WardName | '';
  defaultSection: OrgSection;
  active: boolean;
  submissionsCount: number;
  createdBy: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'submission';
  readBy: string[];
  createdAt: string;
}

export interface OrgSettings {
  orgName: string;
  locationName: string;
  targetDriveEmail: string;
  driveFolderName: string;
  driveFolderId?: string;
  autoBackupEnabled: boolean;
  lastDriveBackupAt?: string;
  logoDataUrl?: string;
  amirName: string;
  amirTitle: string;
  amirSignatureDataUrl?: string;
  secretaryName: string;
  secretaryTitle: string;
  secretarySignatureDataUrl?: string;
  mohilaLeadName: string;
  mohilaLeadTitle: string;
  mohilaSignatureDataUrl?: string;
}

export interface AppDatabaseSnapshot {
  members: ManpowerMember[];
  programs: ProgramSession[];
  reports: ArchivedReport[];
  collectionLinks: CollectionLink[];
  notifications: AppNotification[];
  settings: OrgSettings;
}
