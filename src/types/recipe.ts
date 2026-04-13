export interface Recipe {
  id: string;
  title: string;
  sourceUrl: string;
  sourceDomain: string;
  imageUrl: string;
  prepTime: number; // minutes
  tags: string[];
  ingredients: string[];
  instructions: string[];
  notes: string;
  createdAt: string;
}

export type MealSlot = 'midi' | 'soir';

export type DayOfWeek = 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi' | 'Dimanche';

export const DAYS: DayOfWeek[] = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export interface WeeklyPlan {
  [day: string]: {
    midi: string | null; // recipe id
    soir: string | null;
  };
}
