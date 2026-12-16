import type { Exercise } from '../lib/types';

type S = [name: string, muscles: string[], equipment: string, type?: 'weight' | 'bodyweight', w?: number, r?: number, sets?: number, timed?: boolean];

// Starter library: common gym exercises. Users can edit, delete or add their own.
const LIST: S[] = [
  ['Bench press', ['Chest', 'Triceps', 'Shoulders'], 'Barbell', 'weight', 60, 8, 4],
  ['Incline DB press', ['Chest', 'Shoulders'], 'Dumbbells', 'weight', 22, 10, 3],
  ['Dumbbell fly', ['Chest'], 'Dumbbells', 'weight', 12, 12, 3],
  ['Cable fly', ['Chest'], 'Cable', 'weight', 12, 12, 3],
  ['Chest press machine', ['Chest', 'Triceps'], 'Machine', 'weight', 40, 10, 3],
  ['Push-up', ['Chest', 'Triceps', 'Core'], 'Body weight', 'bodyweight', 0, 15, 3],
  ['Dips', ['Chest', 'Triceps'], 'Body weight', 'bodyweight', 0, 10, 3],
  ['Overhead press', ['Shoulders', 'Triceps'], 'Barbell', 'weight', 40, 8, 3],
  ['Seated DB shoulder press', ['Shoulders', 'Triceps'], 'Dumbbells', 'weight', 18, 10, 3],
  ['Lateral raise', ['Shoulders'], 'Dumbbells', 'weight', 10, 15, 4],
  ['Rear delt fly', ['Shoulders', 'Back'], 'Machine', 'weight', 25, 15, 3],
  ['Face pull', ['Shoulders', 'Back'], 'Cable', 'weight', 20, 15, 3],
  ['Triceps pushdown', ['Triceps'], 'Cable', 'weight', 25, 12, 3],
  ['Overhead triceps extension', ['Triceps'], 'Cable', 'weight', 20, 12, 3],
  ['Skull crusher', ['Triceps'], 'Barbell', 'weight', 25, 10, 3],
  ['Pull-up', ['Back', 'Biceps'], 'Body weight', 'bodyweight', 0, 8, 4],
  ['Lat pulldown', ['Back', 'Biceps'], 'Cable', 'weight', 50, 10, 4],
  ['Barbell row', ['Back', 'Biceps'], 'Barbell', 'weight', 50, 8, 4],
  ['Seated cable row', ['Back', 'Biceps'], 'Cable', 'weight', 45, 10, 3],
  ['One-arm DB row', ['Back', 'Biceps'], 'Dumbbells', 'weight', 26, 10, 3],
  ['Deadlift', ['Back', 'Legs', 'Glutes'], 'Barbell', 'weight', 100, 5, 3],
  ['Barbell curl', ['Biceps'], 'Barbell', 'weight', 25, 10, 3],
  ['Dumbbell curl', ['Biceps'], 'Dumbbells', 'weight', 12, 12, 3],
  ['Hammer curl', ['Biceps', 'Forearms'], 'Dumbbells', 'weight', 14, 10, 3],
  ['Back squat', ['Legs', 'Glutes'], 'Barbell', 'weight', 80, 6, 4],
  ['Front squat', ['Legs', 'Core'], 'Barbell', 'weight', 60, 6, 3],
  ['Leg press', ['Legs', 'Glutes'], 'Machine', 'weight', 120, 10, 4],
  ['Romanian deadlift', ['Legs', 'Glutes', 'Back'], 'Barbell', 'weight', 70, 8, 3],
  ['Bulgarian split squat', ['Legs', 'Glutes'], 'Dumbbells', 'weight', 16, 10, 3],
  ['Walking lunge', ['Legs', 'Glutes'], 'Dumbbells', 'weight', 14, 12, 3],
  ['Leg extension', ['Legs'], 'Machine', 'weight', 40, 12, 3],
  ['Leg curl', ['Legs'], 'Machine', 'weight', 35, 12, 3],
  ['Hip thrust', ['Glutes', 'Legs'], 'Barbell', 'weight', 80, 10, 3],
  ['Standing calf raise', ['Calves'], 'Machine', 'weight', 60, 15, 4],
  ['Plank', ['Core'], 'Body weight', 'bodyweight', 0, 60, 3, true],
  ['Hanging leg raise', ['Core'], 'Body weight', 'bodyweight', 0, 12, 3],
  ['Cable crunch', ['Core'], 'Cable', 'weight', 30, 15, 3],
  ['Farmer carry', ['Forearms', 'Full body'], 'Dumbbells', 'weight', 28, 40, 3, true],
  ['Kettlebell swing', ['Glutes', 'Full body'], 'Kettlebell', 'weight', 20, 15, 3],
  ['Rowing machine', ['Cardio', 'Full body'], 'Machine', 'bodyweight', 0, 600, 1, true],
];

export function seedExercises(): { id: string; data: Exercise }[] {
  const now = new Date().toISOString();
  return LIST.map(([name, muscles, equipment, type = 'weight', w = 0, r = 10, sets = 3, timed = false]) => ({
    id: 'ex-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    data: { name, muscles, equipment, type, timed, defaultSets: Array.from({ length: sets }, () => ({ w, r })), createdAt: now },
  }));
}
