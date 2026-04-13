import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMealPlan } from '@/context/MealPlanContext';
import { DAYS } from '@/types/recipe';
import { ArrowLeft, ShoppingCart, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useState } from 'react';
import { aggregateIngredients } from '@/lib/ingredientParser';

export default function ShoppingList() {
  const navigate = useNavigate();
  const { weeklyPlan, getRecipeById } = useMealPlan();
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());

  const ingredients = useMemo(() => {
    const allIngredients: string[] = [];

    for (const day of DAYS) {
      for (const slot of ['midi', 'soir'] as const) {
        const recipeId = weeklyPlan[day]?.[slot];
        if (!recipeId) continue;
        const recipe = getRecipeById(recipeId);
        if (recipe) {
          allIngredients.push(...recipe.ingredients);
        }
      }
    }

    return aggregateIngredients(allIngredients);
  }, [weeklyPlan, getRecipeById]);

  const toggleItem = (index: number) => {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const assignedRecipes = useMemo(() => {
    const ids = new Set<string>();
    for (const day of DAYS) {
      for (const slot of ['midi', 'soir'] as const) {
        const id = weeklyPlan[day]?.[slot];
        if (id) ids.add(id);
      }
    }
    return ids.size;
  }, [weeklyPlan]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-8">
        <Button variant="ghost" onClick={() => navigate('/')} className="mb-4 gap-2">
          <ArrowLeft className="h-4 w-4" />
          Retour au planning
        </Button>
        <div className="flex items-center gap-3">
          <ShoppingCart className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Liste de Courses</h1>
            <p className="mt-1 text-muted-foreground">
              {ingredients.length} ingrédient{ingredients.length !== 1 ? 's' : ''} · {assignedRecipes} recette{assignedRecipes !== 1 ? 's' : ''} planifiée{assignedRecipes !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
      </div>

      {ingredients.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center">
          <ShoppingCart className="mb-4 h-12 w-12 text-muted-foreground/50" />
          <p className="text-lg font-medium text-muted-foreground">Aucun ingrédient</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajoutez des recettes à votre planning pour générer la liste de courses.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {ingredients.map((item, index) => (
            <button
              key={index}
              onClick={() => toggleItem(index)}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                checkedItems.has(index)
                  ? 'bg-muted/50 text-muted-foreground line-through'
                  : 'hover:bg-accent'
              }`}
            >
              <div
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                  checkedItems.has(index)
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-input'
                }`}
              >
                {checkedItems.has(index) && <Check className="h-3 w-3" />}
              </div>
              <span className="flex-1 text-sm">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
