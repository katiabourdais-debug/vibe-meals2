import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useMealPlan } from '@/context/MealPlanContext';
import { supabase } from '@/integrations/supabase/client';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Loader2, Sparkles, X, AlertCircle, Edit3, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

// ... keep existing code (urlSchema, AVAILABLE_TAGS, TAG_KEYWORDS, suggestTags, ScrapedData, extractYouTubeId, scrapeRecipe)
const urlSchema = z.string().trim().min(1, 'URL requise').refine(
  (val) => {
    try {
      new URL(val.startsWith('http') ? val : `https://${val}`);
      return true;
    } catch {
      return false;
    }
  },
  { message: 'URL invalide' }
);

const AVAILABLE_TAGS = ['Viande', 'Poisson', 'Végétarien', 'Rapide', 'Classique', 'Italien', 'Asiatique', 'Salade', 'Provençal'];

const TAG_KEYWORDS: Record<string, string[]> = {
  Viande: ['poulet', 'boeuf', 'bœuf', 'porc', 'agneau', 'veau', 'canard', 'dinde', 'saucisse', 'farci', 'farcie', 'steak', 'rôti', 'côte', 'escalope', 'blanquette', 'magret', 'confit', 'viande', 'lardons', 'jambon', 'bacon', 'merguez', 'brochette'],
  Poisson: ['poisson', 'saumon', 'thon', 'cabillaud', 'crevette', 'moule', 'sardine', 'bar', 'dorade', 'truite', 'lotte', 'colin', 'gambas', 'fruit de mer', 'fruits de mer', 'coquille', 'poulpe', 'calamars'],
  Végétarien: ['végétarien', 'veggie', 'légumes', 'tofu', 'lentilles', 'pois chiche', 'haricots', 'courge', 'aubergine', 'courgette', 'brocoli', 'épinard', 'champignon'],
  Rapide: ['rapide', 'express', 'facile', 'simple', 'minute', '15 min', '10 min', '5 min', 'inratable'],
  Classique: ['classique', 'traditionnel', 'traditionnelle', 'grand-mère', 'français', 'française', 'blanquette', 'bourguignon', 'pot-au-feu', 'gratin', 'quiche', 'crêpe', 'soufflé', 'ratatouille', 'cassoulet', 'boeuf bourguignon', 'croque', 'tomates farcies', 'hachis', 'tartiflette'],
  Italien: ['italien', 'italienne', 'pasta', 'pâtes', 'pizza', 'risotto', 'lasagne', 'gnocchi', 'tiramisu', 'pesto', 'bolognaise', 'carbonara', 'mozzarella', 'bruschetta', 'antipasti'],
  Asiatique: ['asiatique', 'chinois', 'japonais', 'thaï', 'wok', 'noodle', 'sushi', 'curry', 'naan', 'tandoori', 'pad thai', 'ramen', 'bibimbap', 'dim sum', 'satay', 'indien', 'indienne', 'nems', 'samossa'],
  Salade: ['salade', 'crudité', 'taboulé', 'vinaigrette', 'bowl', 'poké'],
  Provençal: ['provençal', 'provençale', 'provence', 'tapenade', 'aïoli', 'bouillabaisse', 'pissaladière', 'fougasse', 'olive', 'herbes de provence', 'pistou'],
};

function suggestTags(title: string, ingredients: string[]): string[] {
  const text = [title, ...ingredients].join(' ').toLowerCase();
  const suggested: string[] = [];
  for (const [tag, keywords] of Object.entries(TAG_KEYWORDS)) {
    if (keywords.some((kw) => text.includes(kw))) {
      suggested.push(tag);
    }
  }
  if (!suggested.includes('Viande') && !suggested.includes('Poisson') && ingredients.length > 1) {
    const hasAnimalProduct = TAG_KEYWORDS.Viande.concat(TAG_KEYWORDS.Poisson).some((kw) => text.includes(kw));
    if (!hasAnimalProduct && ingredients.length >= 3) {
      suggested.push('Végétarien');
    }
  }
  return [...new Set(suggested)];
}

interface ScrapedData {
  title: string;
  prepTime: string;
  tags: string[];
  imageUrl: string;
  ingredients: string[];
  instructions: string[];
}

function extractYouTubeId(urlString: string): string | null {
  try {
    const parsed = new URL(urlString.startsWith('http') ? urlString : `https://${urlString}`);
    if (parsed.hostname.includes('youtube.com')) return parsed.searchParams.get('v');
    if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1);
  } catch {}
  return null;
}

async function scrapeRecipe(rawUrl: string): Promise<ScrapedData> {
  const urlString = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
  const ytId = extractYouTubeId(urlString);
  if (ytId) {
    let videoTitle = 'Recette Vidéo YouTube';
    try {
      const oembedRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${ytId}&format=json`);
      if (oembedRes.ok) {
        const oembedData = await oembedRes.json();
        videoTitle = oembedData.title || videoTitle;
      }
    } catch {}
    return {
      title: videoTitle, prepTime: '30', tags: ['Rapide'],
      imageUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      ingredients: ['Voir la vidéo pour les ingrédients'],
      instructions: ['Suivre les étapes de la vidéo'],
    };
  }
  const { data, error } = await supabase.functions.invoke('scrape-recipe', { body: { url: urlString } });
  if (error || !data?.success) throw new Error(error?.message || data?.error || 'Scraping failed');
  let domain = '';
  try { domain = new URL(urlString).hostname.replace('www.', ''); } catch {}
  return {
    title: data.title || `Recette (${domain})`, prepTime: data.prepTime || '30', tags: [],
    imageUrl: data.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&h=400&fit=crop',
    ingredients: data.ingredients?.length ? data.ingredients : [],
    instructions: data.instructions?.length ? data.instructions : [],
  };
}

export default function AddRecipe() {
  const navigate = useNavigate();
  const { addRecipe } = useMealPlan();
  const { toast } = useToast();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [prepTime, setPrepTime] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [ingredients, setIngredients] = useState<string[]>(['']);
  const [instructions, setInstructions] = useState<string[]>(['']);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchedData, setFetchedData] = useState<ScrapedData | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [fetchMode, setFetchMode] = useState<'idle' | 'fetched' | 'manual'>('idle');

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleMagicFetch = async () => {
    setUrlError(null);
    const result = urlSchema.safeParse(url);
    if (!result.success) { setUrlError(result.error.errors[0].message); return; }
    setIsFetching(true);
    try {
      const data = await scrapeRecipe(url);
      setFetchedData(data);
      setTitle(data.title);
      setPrepTime(data.prepTime);
      setTags(suggestTags(data.title, data.ingredients));
      setIngredients(data.ingredients.length ? data.ingredients : ['']);
      setInstructions(data.instructions.length ? data.instructions : ['']);
      setFetchMode('fetched');
      toast({ title: '✨ Recette extraite', description: 'Les champs ont été pré-remplis. Vous pouvez les modifier avant d\'enregistrer.' });
    } catch {
      setFetchMode('manual');
      toast({ title: 'Extraction impossible', description: 'Passez en saisie manuelle pour ajouter votre recette.', variant: 'destructive' });
    } finally {
      setIsFetching(false);
    }
  };

  const switchToManual = () => {
    setFetchMode('manual');
    setFetchedData(null);
    setIngredients(['']);
    setInstructions(['']);
    toast({ title: '✏️ Mode manuel activé', description: 'Remplissez les champs vous-même.' });
  };

  const updateListItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, index: number, value: string) => {
    const updated = [...list];
    updated[index] = value;
    setList(updated);
  };

  const addListItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>) => {
    setList([...list, '']);
  };

  const removeListItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, index: number) => {
    if (list.length <= 1) return;
    setList(list.filter((_, i) => i !== index));
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);

    let domain = '';
    try {
      domain = new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace('www.', '');
    } catch { domain = 'manuel'; }

    const cleanIngredients = ingredients.map(s => s.trim()).filter(Boolean);
    const cleanInstructions = instructions.map(s => s.trim()).filter(Boolean);

    // Generate an image if none was fetched
    let imageUrl = fetchedData?.imageUrl || '';
    if (!imageUrl) {
      toast({ title: '🎨 Génération de la photo...', description: 'L\'IA crée une image pour votre recette.' });
      try {
        const { data, error } = await supabase.functions.invoke('generate-recipe-image', {
          body: { title: title.trim(), tags },
        });
        if (!error && data?.success) {
          imageUrl = data.imageUrl;
        }
      } catch (err) {
        console.error('Image generation failed:', err);
      }
    }
    if (!imageUrl) {
      imageUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&h=400&fit=crop';
    }

    const recipeResult = await addRecipe({
      title: title.trim(),
      sourceUrl: url || '#',
      sourceDomain: domain,
      imageUrl,
      prepTime: parseInt(prepTime) || 30,
      tags,
      ingredients: cleanIngredients.length ? cleanIngredients : ['Non renseigné'],
      instructions: cleanInstructions.length ? cleanInstructions : ['Non renseigné'],
      notes: '',
      createdAt: new Date().toISOString().split('T')[0],
    });

    setIsSaving(false);
    if (recipeResult) navigate('/recipes');
  };

  const showDetailFields = fetchMode === 'manual' || fetchMode === 'fetched';

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Ajouter une Recette</h1>
        <p className="mt-1 text-muted-foreground">Collez un lien ou remplissez manuellement</p>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-lg">Nouvelle Recette</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* URL + Magic Fetch */}
            <div className="space-y-2">
              <Label>URL de la recette</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="https://cuisineaz.com/ma-recette"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setUrlError(null); }}
                  className="flex-1"
                />
                <Button type="button" variant="outline" onClick={handleMagicFetch} disabled={isFetching || !url} className="gap-2 shrink-0">
                  {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {isFetching ? 'Analyse...' : 'Magic Fetch'}
                </Button>
              </div>
              {urlError && (
                <p className="flex items-center gap-1 text-sm text-destructive">
                  <AlertCircle className="h-3.5 w-3.5" /> {urlError}
                </p>
              )}
              {fetchMode === 'idle' && (
                <button type="button" onClick={switchToManual} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                  <Edit3 className="h-3 w-3" /> Pas de lien ? Saisie manuelle
                </button>
              )}
              {fetchMode === 'fetched' && (
                <p className="text-xs text-primary">✨ Champs pré-remplis — modifiez-les si besoin avant d'enregistrer.</p>
              )}
              {fetchMode === 'manual' && (
                <p className="text-xs text-muted-foreground">✏️ Mode saisie manuelle — remplissez les champs ci-dessous.</p>
              )}
            </div>

            {/* Title */}
            <div className="space-y-2">
              <Label>Titre</Label>
              <Input placeholder="Nom de la recette" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            {/* Prep time */}
            <div className="space-y-2">
              <Label>Temps de préparation (min)</Label>
              <Input type="number" placeholder="30" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} />
            </div>

            {/* Tags */}
            <div className="space-y-2">
              <Label>Tags</Label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_TAGS.map((tag) => (
                  <Badge key={tag} variant={tags.includes(tag) ? 'default' : 'outline'} className="cursor-pointer" onClick={() => toggleTag(tag)}>
                    {tag}
                    {tags.includes(tag) && <X className="ml-1 h-3 w-3" />}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Ingredients */}
            {showDetailFields && (
              <div className="space-y-2">
                <Label>Ingrédients</Label>
                <div className="space-y-2">
                  {ingredients.map((ing, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        placeholder={`Ingrédient ${i + 1}`}
                        value={ing}
                        onChange={(e) => updateListItem(ingredients, setIngredients, i, e.target.value)}
                        className="flex-1"
                      />
                      {ingredients.length > 1 && (
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeListItem(ingredients, setIngredients, i)} className="shrink-0">
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => addListItem(ingredients, setIngredients)} className="gap-1">
                    <Plus className="h-3.5 w-3.5" /> Ajouter un ingrédient
                  </Button>
                </div>
              </div>
            )}

            {/* Instructions */}
            {showDetailFields && (
              <div className="space-y-2">
                <Label>Étapes de préparation</Label>
                <div className="space-y-2">
                  {instructions.map((step, i) => (
                    <div key={i} className="flex gap-2">
                      <div className="flex items-start gap-2 flex-1">
                        <span className="mt-2.5 text-xs font-medium text-muted-foreground shrink-0">{i + 1}.</span>
                        <Textarea
                          placeholder={`Étape ${i + 1}`}
                          value={step}
                          onChange={(e) => updateListItem(instructions, setInstructions, i, e.target.value)}
                          className="flex-1 min-h-[60px]"
                          rows={2}
                        />
                      </div>
                      {instructions.length > 1 && (
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeListItem(instructions, setInstructions, i)} className="shrink-0 mt-1">
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => addListItem(instructions, setInstructions)} className="gap-1">
                    <Plus className="h-3.5 w-3.5" /> Ajouter une étape
                  </Button>
                </div>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={!title.trim() || isSaving}>
              {isSaving ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Génération en cours...</> : 'Enregistrer la Recette'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}