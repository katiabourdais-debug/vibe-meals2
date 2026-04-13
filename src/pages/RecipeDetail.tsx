import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useMealPlan } from '@/context/MealPlanContext';
import { supabase } from '@/integrations/supabase/client';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { DAYS, DayOfWeek, MealSlot } from '@/types/recipe';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Clock, ExternalLink, CalendarPlus, Pencil, X, Check, Plus, Trash2, ImagePlus, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const AVAILABLE_TAGS = ['Viande', 'Poisson', 'Végétarien', 'Rapide', 'Classique', 'Italien', 'Asiatique', 'Salade', 'Provençal'];

export default function RecipeDetail() {
  const { id } = useParams<{ id: string }>();
  const { getRecipeById, updateRecipe, assignToSlot, deleteRecipe } = useMealPlan();
  const navigate = useNavigate();
  const recipe = id ? getRecipeById(id) : undefined;
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const { toast } = useToast();
  const [regeneratingImage, setRegeneratingImage] = useState(false);

  // Edit state
  const [editTitle, setEditTitle] = useState('');
  const [editPrepTime, setEditPrepTime] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editIngredients, setEditIngredients] = useState<string[]>([]);
  const [editInstructions, setEditInstructions] = useState<string[]>([]);

  if (!recipe) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Recette introuvable.</p>
      </div>
    );
  }

  const isManual = recipe.sourceDomain === 'manuel' || recipe.sourceUrl === '#';

  const startEditing = () => {
    setEditTitle(recipe.title);
    setEditPrepTime(String(recipe.prepTime));
    setEditTags([...recipe.tags]);
    setEditIngredients(recipe.ingredients.length ? [...recipe.ingredients] : ['']);
    setEditInstructions(recipe.instructions.length ? [...recipe.instructions] : ['']);
    setEditing(true);
  };

  const cancelEditing = () => setEditing(false);

  const saveEditing = async () => {
    if (!editTitle.trim()) return;
    await updateRecipe({
      ...recipe,
      title: editTitle.trim(),
      prepTime: parseInt(editPrepTime) || 30,
      tags: editTags,
      ingredients: editIngredients.map(s => s.trim()).filter(Boolean),
      instructions: editInstructions.map(s => s.trim()).filter(Boolean),
    });
    setEditing(false);
    toast({ title: '✅ Recette mise à jour' });
  };

  const toggleTag = (tag: string) => {
    setEditTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
  };

  const updateListItem = (list: string[], setList: (v: string[]) => void, index: number, value: string) => {
    const updated = [...list];
    updated[index] = value;
    setList(updated);
  };

  const addListItem = (list: string[], setList: (v: string[]) => void) => setList([...list, '']);

  const removeListItem = (list: string[], setList: (v: string[]) => void, index: number) => {
    if (list.length <= 1) return;
    setList(list.filter((_, i) => i !== index));
  };

  const handleNotesChange = (notes: string) => {
    updateRecipe({ ...recipe, notes });
  };

  const regenerateImage = async () => {
    setRegeneratingImage(true);
    toast({ title: '🎨 Régénération de la photo...' });
    try {
      const { data, error } = await supabase.functions.invoke('generate-recipe-image', {
        body: { title: recipe.title, tags: recipe.tags },
      });
      if (!error && data?.success) {
        await updateRecipe({ ...recipe, imageUrl: data.imageUrl });
        toast({ title: '✅ Image mise à jour' });
      } else {
        toast({ title: 'Erreur', description: "Impossible de générer l'image.", variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Erreur', description: "Impossible de générer l'image.", variant: 'destructive' });
    }
    setRegeneratingImage(false);
  };

  const handleAssign = (day: DayOfWeek, slot: MealSlot) => {
    assignToSlot(day, slot, recipe.id);
    setPlannerOpen(false);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link
        to="/recipes"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Retour
      </Link>

      <div className="relative overflow-hidden rounded-2xl">
        <img
          src={recipe.imageUrl}
          alt={recipe.title}
          className="h-64 w-full object-cover sm:h-80"
        />
        {editing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Button
              variant="secondary"
              onClick={regenerateImage}
              disabled={regeneratingImage}
              className="gap-2"
            >
              {regeneratingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {regeneratingImage ? 'Génération...' : 'Régénérer l\'image'}
            </Button>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-start justify-between gap-4">
            {editing ? (
              <Input value={editTitle} onChange={e => setEditTitle(e.target.value)} className="text-2xl font-bold" />
            ) : (
              <h1 className="text-3xl font-bold tracking-tight">{recipe.title}</h1>
            )}
            {!editing && (
              <Button variant="outline" size="sm" onClick={startEditing} className="gap-1.5 shrink-0">
                <Pencil className="h-3.5 w-3.5" /> Modifier
              </Button>
            )}
            {editing && (
              <div className="flex gap-1.5 shrink-0">
                <Button variant="outline" size="sm" onClick={cancelEditing}><X className="h-4 w-4" /></Button>
                <Button size="sm" onClick={saveEditing} className="gap-1"><Check className="h-4 w-4" /> Enregistrer</Button>
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            {editing ? (
              <div className="space-y-1">
                <Label className="text-xs">Temps de préparation (min)</Label>
                <Input type="number" value={editPrepTime} onChange={e => setEditPrepTime(e.target.value)} className="w-28" />
              </div>
            ) : (
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" /> {recipe.prepTime} min
              </div>
            )}
            {!editing && recipe.sourceUrl !== '#' && (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                {recipe.sourceDomain} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {editing ? (
              AVAILABLE_TAGS.map(tag => (
                <Badge
                  key={tag}
                  variant={editTags.includes(tag) ? 'default' : 'outline'}
                  className="cursor-pointer"
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                  {editTags.includes(tag) && <X className="ml-1 h-3 w-3" />}
                </Badge>
              ))
            ) : (
              recipe.tags.map(tag => (
                <Badge key={tag} variant="secondary">{tag}</Badge>
              ))
            )}
          </div>
        </div>

        {/* Ingredients */}
        <div>
          <h2 className="mb-2 text-lg font-semibold">Ingrédients</h2>
          {editing ? (
            <div className="space-y-2">
              {editIngredients.map((ing, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={ing}
                    onChange={e => updateListItem(editIngredients, setEditIngredients, i, e.target.value)}
                    placeholder={`Ingrédient ${i + 1}`}
                    className="flex-1"
                  />
                  {editIngredients.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeListItem(editIngredients, setEditIngredients, i)}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => addListItem(editIngredients, setEditIngredients)} className="gap-1">
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </Button>
            </div>
          ) : (
            <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
              {recipe.ingredients.map((ing, i) => (
                <li key={i}>{ing}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Instructions */}
        <div>
          <h2 className="mb-2 text-lg font-semibold">Instructions</h2>
          {editing ? (
            <div className="space-y-2">
              {editInstructions.map((step, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex items-start gap-2 flex-1">
                    <span className="mt-2.5 text-xs font-medium text-muted-foreground shrink-0">{i + 1}.</span>
                    <Textarea
                      value={step}
                      onChange={e => updateListItem(editInstructions, setEditInstructions, i, e.target.value)}
                      placeholder={`Étape ${i + 1}`}
                      className="flex-1 min-h-[60px]"
                      rows={2}
                    />
                  </div>
                  {editInstructions.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeListItem(editInstructions, setEditInstructions, i)} className="mt-1">
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => addListItem(editInstructions, setEditInstructions)} className="gap-1">
                <Plus className="h-3.5 w-3.5" /> Ajouter une étape
              </Button>
            </div>
          ) : (
            <ol className="list-inside list-decimal space-y-2 text-sm text-muted-foreground">
              {recipe.instructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}
        </div>

        {/* Notes */}
        <div>
          <h2 className="mb-2 text-lg font-semibold">Notes personnelles</h2>
          <Textarea
            placeholder="Ajoutez vos notes ici..."
            value={recipe.notes}
            onChange={(e) => handleNotesChange(e.target.value)}
            className="min-h-[100px]"
          />
        </div>

        <div className="flex gap-3">
          <Button onClick={() => setPlannerOpen(true)} className="gap-2">
            <CalendarPlus className="h-4 w-4" />
            Ajouter au Planning
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="gap-2">
                <Trash2 className="h-4 w-4" /> Supprimer
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Supprimer cette recette ?</AlertDialogTitle>
                <AlertDialogDescription>
                  Cette action est irréversible. La recette « {recipe.title} » sera définitivement supprimée.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    await deleteRecipe(recipe.id);
                    navigate('/recipes');
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Supprimer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      <Dialog open={plannerOpen} onOpenChange={setPlannerOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Ajouter au Planning</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            {DAYS.map((day) => (
              <div key={day} className="flex items-center gap-2">
                <span className="w-24 text-sm font-medium">{day}</span>
                <Button variant="outline" size="sm" onClick={() => handleAssign(day, 'midi')} className="flex-1">
                  Midi
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleAssign(day, 'soir')} className="flex-1">
                  Soir
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
