import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Recipe, WeeklyPlan, DAYS, DayOfWeek, MealSlot } from '@/types/recipe';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/components/ui/use-toast';

interface MealPlanContextType {
  recipes: Recipe[];
  weeklyPlan: WeeklyPlan;
  loading: boolean;
  addRecipe: (recipe: Omit<Recipe, 'id'>) => Promise<Recipe | null>;
  updateRecipe: (recipe: Recipe) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  assignToSlot: (day: DayOfWeek, slot: MealSlot, recipeId: string | null) => void;
  getRecipeById: (id: string) => Recipe | undefined;
}

const MealPlanContext = createContext<MealPlanContextType | undefined>(undefined);

const STORAGE_KEY = 'weekly-plan';

const initialPlan: WeeklyPlan = {
  Lundi: { midi: null, soir: null },
  Mardi: { midi: null, soir: null },
  Mercredi: { midi: null, soir: null },
  Jeudi: { midi: null, soir: null },
  Vendredi: { midi: null, soir: null },
  Samedi: { midi: null, soir: null },
  Dimanche: { midi: null, soir: null },
};

function loadPlan(): WeeklyPlan {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return initialPlan;
}

function dbToRecipe(row: any): Recipe {
  return {
    id: row.id,
    title: row.title,
    sourceUrl: row.source_url,
    sourceDomain: row.source_domain,
    imageUrl: row.image_url,
    prepTime: row.prep_time,
    tags: row.tags || [],
    ingredients: row.ingredients || [],
    instructions: row.instructions || [],
    notes: row.notes || '',
    createdAt: row.created_at?.split('T')[0] || '',
  };
}

export function MealPlanProvider({ children }: { children: ReactNode }) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan>(loadPlan);

  // Persist to localStorage on every change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(weeklyPlan));
  }, [weeklyPlan]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  // Fetch recipes on mount
  useEffect(() => {
    const fetchRecipes = async () => {
      const { data, error } = await supabase
        .from('recipes')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching recipes:', error);
        toast({ title: 'Erreur', description: 'Impossible de charger les recettes.', variant: 'destructive' });
      } else {
        setRecipes((data || []).map(dbToRecipe));
      }
      setLoading(false);
    };
    fetchRecipes();
  }, []);

  const addRecipe = useCallback(async (recipe: Omit<Recipe, 'id'>): Promise<Recipe | null> => {
    const { data, error } = await supabase
      .from('recipes')
      .insert({
        title: recipe.title,
        source_url: recipe.sourceUrl,
        source_domain: recipe.sourceDomain,
        image_url: recipe.imageUrl,
        prep_time: recipe.prepTime,
        tags: recipe.tags,
        ingredients: recipe.ingredients,
        instructions: recipe.instructions,
        notes: recipe.notes,
      })
      .select()
      .single();

    if (error) {
      console.error('Error adding recipe:', error);
      toast({ title: 'Erreur', description: "Impossible d'ajouter la recette.", variant: 'destructive' });
      return null;
    }

    const newRecipe = dbToRecipe(data);
    setRecipes((prev) => [newRecipe, ...prev]);
    return newRecipe;
  }, [toast]);

  const updateRecipe = useCallback(async (recipe: Recipe) => {
    const { error } = await supabase
      .from('recipes')
      .update({
        title: recipe.title,
        source_url: recipe.sourceUrl,
        source_domain: recipe.sourceDomain,
        image_url: recipe.imageUrl,
        prep_time: recipe.prepTime,
        tags: recipe.tags,
        ingredients: recipe.ingredients,
        instructions: recipe.instructions,
        notes: recipe.notes,
      })
      .eq('id', recipe.id);

    if (error) {
      console.error('Error updating recipe:', error);
      toast({ title: 'Erreur', description: 'Impossible de mettre à jour la recette.', variant: 'destructive' });
      return;
    }

    setRecipes((prev) => prev.map((r) => (r.id === recipe.id ? recipe : r)));
  }, [toast]);

  const deleteRecipe = useCallback(async (id: string) => {
    const { error } = await supabase.from('recipes').delete().eq('id', id);

    if (error) {
      console.error('Error deleting recipe:', error);
      toast({ title: 'Erreur', description: 'Impossible de supprimer la recette.', variant: 'destructive' });
      return;
    }

    setRecipes((prev) => prev.filter((r) => r.id !== id));
    setWeeklyPlan((prev) => {
      const updated = { ...prev };
      for (const day of DAYS) {
        if (updated[day].midi === id) updated[day] = { ...updated[day], midi: null };
        if (updated[day].soir === id) updated[day] = { ...updated[day], soir: null };
      }
      return updated;
    });
  }, [toast]);

  const assignToSlot = (day: DayOfWeek, slot: MealSlot, recipeId: string | null) => {
    setWeeklyPlan((prev) => ({
      ...prev,
      [day]: { ...prev[day], [slot]: recipeId },
    }));
  };

  const getRecipeById = (id: string) => recipes.find((r) => r.id === id);

  return (
    <MealPlanContext.Provider value={{ recipes, weeklyPlan, loading, addRecipe, updateRecipe, deleteRecipe, assignToSlot, getRecipeById }}>
      {children}
    </MealPlanContext.Provider>
  );
}

export function useMealPlan() {
  const context = useContext(MealPlanContext);
  if (!context) throw new Error('useMealPlan must be used within MealPlanProvider');
  return context;
}
