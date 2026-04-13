import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMealPlan } from '@/context/MealPlanContext';
import { DAYS, DayOfWeek, MealSlot } from '@/types/recipe';
import { Plus, ExternalLink, X, Shuffle, ShoppingCart, ChevronLeft, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  type CarouselApi,
} from '@/components/ui/carousel';
import { useEffect } from 'react';

const DAY_EMOJIS: Record<DayOfWeek, string> = {
  Lundi: '🌱',
  Mardi: '🔥',
  Mercredi: '💧',
  Jeudi: '⚡',
  Vendredi: '🎉',
  Samedi: '☀️',
  Dimanche: '🌙',
};

export default function WeeklyPlanning() {
  const navigate = useNavigate();
  const { weeklyPlan, recipes, assignToSlot, getRecipeById } = useMealPlan();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<{ day: DayOfWeek; slot: MealSlot } | null>(null);
  const [api, setApi] = useState<CarouselApi>();
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrentIndex(api.selectedScrollSnap());
    api.on('select', onSelect);
    onSelect();
    return () => { api.off('select', onSelect); };
  }, [api]);

  const openPicker = (day: DayOfWeek, slot: MealSlot) => {
    setActiveSlot({ day, slot });
    setPickerOpen(true);
  };

  const selectRecipe = (recipeId: string) => {
    if (activeSlot) {
      assignToSlot(activeSlot.day, activeSlot.slot, recipeId);
      setPickerOpen(false);
    }
  };

  const clearSlot = (day: DayOfWeek, slot: MealSlot) => {
    assignToSlot(day, slot, null);
  };

  const generateWeeklyMenu = () => {
    if (recipes.length === 0) return;
    const shuffled = [...recipes].sort(() => Math.random() - 0.5);
    let idx = 0;
    for (const day of DAYS) {
      for (const slot of ['midi', 'soir'] as MealSlot[]) {
        assignToSlot(day, slot, shuffled[idx % shuffled.length].id);
        idx++;
      }
    }
  };

  const SlotCard = ({ day, slot, label, icon }: { day: DayOfWeek; slot: MealSlot; label: string; icon: string }) => {
    const recipeId = weeklyPlan[day]?.[slot];
    const recipe = recipeId ? getRecipeById(recipeId) : null;

    if (recipe) {
      return (
        <div className="group relative flex-1 overflow-hidden rounded-2xl">
          <img
            src={recipe.imageUrl}
            alt={recipe.title}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <button
            onClick={() => clearSlot(day, slot)}
            className="absolute right-3 top-3 rounded-full bg-white/20 p-1.5 backdrop-blur-md opacity-0 transition-all hover:bg-white/40 group-hover:opacity-100"
          >
            <X className="h-4 w-4 text-white" />
          </button>
          <span className={cn(
            "absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-widest backdrop-blur-md",
            slot === 'midi'
              ? "bg-amber-400/30 text-amber-100"
              : "bg-indigo-400/30 text-indigo-100"
          )}>
            {icon} {label}
          </span>
          <div className="absolute bottom-0 left-0 right-0 p-5">
            <h3 className="text-lg font-bold text-white leading-tight line-clamp-2">{recipe.title}</h3>
            <a
              href={recipe.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-white/70 hover:text-white transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="truncate max-w-[180px]">{recipe.sourceDomain}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
        </div>
      );
    }

    return (
      <button
        onClick={() => openPicker(day, slot)}
        className="flex-1 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-muted-foreground/20 bg-white/40 backdrop-blur-sm transition-all hover:border-primary/40 hover:bg-white/60"
      >
        <div className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full",
          slot === 'midi' ? "bg-amber-100/80 text-amber-600" : "bg-indigo-100/80 text-indigo-600"
        )}>
          <Plus className="h-5 w-5" />
        </div>
        <div className="text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {icon} {label}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Planning de la Semaine</h1>
          <p className="mt-1 text-muted-foreground">Organisez vos repas pour la semaine</p>
        </div>
        <Button onClick={generateWeeklyMenu} disabled={recipes.length === 0} variant="outline" className="gap-2">
          <Shuffle className="h-4 w-4" />
          Générer les menus
        </Button>
      </div>

      {/* Day dots navigation */}
      <div className="mb-6 flex items-center justify-center gap-2">
        {DAYS.map((day, i) => (
          <button
            key={day}
            onClick={() => api?.scrollTo(i)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition-all",
              i === currentIndex
                ? "bg-primary/10 text-primary scale-110"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span className="text-base">{DAY_EMOJIS[day]}</span>
            <span className="hidden sm:block">{day.slice(0, 3)}</span>
          </button>
        ))}
      </div>

      {/* Carousel */}
      <Carousel setApi={setApi} opts={{ align: 'center', loop: true }} className="mx-auto w-full">
        <CarouselContent className="-ml-4">
          {DAYS.map((day, i) => (
            <CarouselItem key={day} className="pl-4 basis-[85%] sm:basis-[48%] lg:basis-[45%]">
              <div
                className={cn(
                  "rounded-3xl bg-white/80 backdrop-blur-lg p-5 shadow-lg transition-all duration-300",
                  i === currentIndex ? "scale-100 opacity-100" : "scale-[0.92] opacity-60"
                )}
              >
                {/* Day header */}
                <div className="mb-4 flex items-center gap-3">
                  <span className="text-3xl">{DAY_EMOJIS[day]}</span>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">{day}</h2>
                    <p className="text-xs text-muted-foreground">Jour {i + 1} / 7</p>
                  </div>
                </div>

                {/* Two meal slots stacked */}
                <div className="flex flex-col gap-3 h-[420px]">
                  <SlotCard day={day} slot="midi" label="Déjeuner" icon="☀️" />
                  <SlotCard day={day} slot="soir" label="Dîner" icon="🌙" />
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="-left-4 h-10 w-10 border-none bg-white/80 shadow-md backdrop-blur-sm hover:bg-white" />
        <CarouselNext className="-right-4 h-10 w-10 border-none bg-white/80 shadow-md backdrop-blur-sm hover:bg-white" />
      </Carousel>

      <div className="mt-8 flex justify-center">
        <Button onClick={() => navigate('/shopping-list')} className="gap-2" size="lg">
          <ShoppingCart className="h-5 w-5" />
          Liste de courses
        </Button>
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Choisir une recette — {activeSlot?.day} {activeSlot?.slot === 'midi' ? 'Déjeuner' : 'Dîner'}
            </DialogTitle>
          </DialogHeader>
          {recipes.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">Aucune recette. Ajoutez-en d'abord !</p>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {recipes.map((recipe) => (
                <button
                  key={recipe.id}
                  onClick={() => selectRecipe(recipe.id)}
                  className="flex items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent"
                >
                  <img
                    src={recipe.imageUrl}
                    alt={recipe.title}
                    className="h-14 w-14 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-tight">{recipe.title}</p>
                    <p className="text-xs text-muted-foreground">{recipe.prepTime} min · {recipe.sourceDomain}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
