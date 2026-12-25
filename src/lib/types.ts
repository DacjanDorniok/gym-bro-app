export type Kind = 'exercise' | 'plan' | 'session' | 'bodyweight' | 'measure' | 'profile';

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
  photo?: string; // small JPEG data URL
  custom?: boolean;
  createdAt: string;
}

export interface SetPlan { w: number; r: number }

export interface PlanItem {
  exerciseId: string;
  sets: SetPlan[];
  rest?: number; // own rest time in seconds; undefined = use the training's rest time
}

export interface Plan {
  name: string;
  description: string;
  days: number[]; // 0 = Monday … 6 = Sunday
  every?: 1 | 2; // repeat every week (default) or every 2 weeks
  anchor?: string; // Monday (YYYY-MM-DD) of a planned week, for every = 2
  rest: number; // seconds, 0 = rest timer off for the whole training
  oneOff?: PlanItem[]; // exercises added for the next session only
  items: PlanItem[];
  createdAt: string;
  lastUsed?: string;
}

export interface SessionSet { w: number; r: number; done: boolean; at?: string }

export interface SessionEntry {
  exerciseId: string;
  name: string;
  sets: SessionSet[];
  rest?: number; // own rest time in seconds; undefined = use the session's rest time
  bodyKg?: number; // derived when loading: body weight that counts towards volume
}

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
  restTotal?: number; // full length of the current rest in seconds, for the progress bar
  notes?: string;
}

export interface BodyWeight { date: string; kg: number }

export const BODY_PARTS = ['Chest', 'Waist', 'Upper arm', 'Thigh', 'Hips', 'Calf'] as const;
export interface Measure { date: string; part: string; cm: number }

export interface Profile {
  name: string;
  weekGoal: number;
  restDefault: number;
  weightStep: number;
}

export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Glutes', 'Core', 'Calves', 'Forearms', 'Full body', 'Cardio'] as const;
/** Filter chips in the library: each one covers one or more muscle groups. */
export const MUSCLE_FILTERS: { label: string; muscles: string[] }[] = [
  { label: 'Chest', muscles: ['Chest'] },
  { label: 'Back', muscles: ['Back'] },
  { label: 'Legs', muscles: ['Legs', 'Glutes', 'Calves'] },
  { label: 'Shoulders', muscles: ['Shoulders'] },
  { label: 'Arms', muscles: ['Biceps', 'Triceps', 'Forearms'] },
  { label: 'Core', muscles: ['Core'] },
  { label: 'Full body', muscles: ['Full body'] },
  { label: 'Cardio', muscles: ['Cardio'] },
];
export const EQUIPMENT = ['Barbell', 'Dumbbells', 'Machine', 'Cable', 'Body weight', 'Kettlebell', 'Band', 'Other'] as const;
export const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
