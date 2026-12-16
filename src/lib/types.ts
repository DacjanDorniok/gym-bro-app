export type Kind = 'exercise' | 'plan' | 'session' | 'bodyweight' | 'profile';

export interface Rec<T = unknown> {
  id: string;
  kind: Kind;
  data: T;
  updated_at: string; // ISO, set by the device that changed it
  deleted?: boolean;
  dirty?: 0 | 1; // 1 = not yet pushed to the cloud
}

export type ExType = 'weight' | 'bodyweight';

export interface Exercise {
  name: string;
  muscles: string[]; // first one is the primary muscle group
  equipment: string;
  type: ExType;
  timed: boolean;
  defaultSets: SetPlan[];
  notes?: string;
  custom?: boolean;
  createdAt: string;
}

export interface SetPlan { w: number; r: number }

export interface PlanItem { exerciseId: string; sets: SetPlan[] }

export interface Plan {
  name: string;
  description: string;
  days: number[]; // 0 = Monday … 6 = Sunday
  rest: number; // seconds, 0 = no rest timer
  items: PlanItem[];
  createdAt: string;
  lastUsed?: string;
}

export interface SessionSet { w: number; r: number; done: boolean; at?: string }

export interface SessionEntry { exerciseId: string; name: string; sets: SessionSet[] }

export interface Session {
  planId?: string;
  name: string;
  startedAt: string;
  endedAt?: string;
  status: 'active' | 'done';
  rest: number;
  entries: SessionEntry[];
  current: number; // index of current entry
  restUntil?: string; // ISO time the current rest ends
  notes?: string;
}

export interface BodyWeight { date: string; kg: number }

export interface Profile {
  name: string;
  weekGoal: number;
  restDefault: number;
  weightStep: number;
}

export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Glutes', 'Core', 'Calves', 'Forearms', 'Full body', 'Cardio'] as const;
export const EQUIPMENT = ['Barbell', 'Dumbbells', 'Machine', 'Cable', 'Body weight', 'Kettlebell', 'Band', 'Other'] as const;
export const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
