export interface User {
  id: number;
  username: string;
  role: string;
  committee: string | null;
}

export interface QuestionResponse {
  question: string;
  answer: string;
  committee?: string;
}

export interface Delegate {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  school: string | null;
  grade: string | null;
  city: string | null;
  experience: string | null;
  foodPreference: string | null;
  preference1: string | null;
  preference2: string | null;
  preference3: string | null;
  responses: QuestionResponse[] | null;
  answer1: string | null;
  answer2: string | null;
  currentCommittee: string | null;
  currentPreferenceLevel: number | null;
  currentStatus: string | null;
  selectedCommittee: string | null;
  rejectedCommittees: string[] | null;
  accepted: boolean | null;
  locked: boolean | null;
  rating: number | null;
  notes: string | null;
  submissionTime: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommitteeStat {
  name: string;
  quota: number | null;
  accepted: number;
  pending: number;
  pref1: number;
  pref2: number;
  pref3: number;
}

export interface Stats {
  total: number;
  accepted: number;
  pending: number;
  unallocated: number;
  committees: CommitteeStat[];
}

export interface ActivityEntry {
  id: number;
  delegateId: number;
  delegateName: string | null;
  action: string;
  fromCommittee: string | null;
  toCommittee: string | null;
  performedBy: string | null;
  details: string | null;
  createdAt: string;
}
