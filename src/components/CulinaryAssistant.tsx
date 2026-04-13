import React, { useState, useRef, useCallback, useEffect } from "react";
import { ChefHat, X, Send, Plus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useMealPlan } from "@/context/MealPlanContext";
import { useToast } from "@/components/ui/use-toast";
import ReactMarkdown from "react-markdown";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

interface SuggestedRecipe {
  title: string;
  tags: string[];
  ingredients: string[];
  instructions: string[];
  prep_time: number;
  image_prompt: string;
}

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/culinary-chat`;

function extractRecipes(text: string): SuggestedRecipe[] {
  const regex = /%%%RECIPE_JSON%%%(.*?)%%%END%%%/g;
  const results: SuggestedRecipe[] = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    try {
      results.push(JSON.parse(match[1]));
    } catch {}
  }
  return results;
}

function cleanContent(text: string): string {
  return text.replace(/%%%RECIPE_JSON%%%.*?%%%END%%%/g, "").trim();
}

export default function CulinaryAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [addingRecipe, setAddingRecipe] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { addRecipe } = useMealPlan();
  const { toast } = useToast();

  // Draggable state
  const [pos, setPos] = useState(() => {
    try {
      const saved = localStorage.getItem("culinary-bubble-pos");
      if (saved) return JSON.parse(saved);
    } catch {}
    return { x: window.innerWidth - 80, y: window.innerHeight - 80 };
  });
  const [dragging, setDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const hasMoved = useRef(false);
  const bubbleRef = useRef<HTMLButtonElement>(null);

  // Clamp position to viewport on mount and resize
  useEffect(() => {
    const clamp = () => {
      setPos((prev) => ({
        x: Math.max(0, Math.min(window.innerWidth - 64, prev.x)),
        y: Math.max(0, Math.min(window.innerHeight - 64, prev.y)),
      }));
    };
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, []);

  // Persist position
  useEffect(() => {
    if (!dragging) {
      localStorage.setItem("culinary-bubble-pos", JSON.stringify(pos));
    }
  }, [pos, dragging]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    setDragging(true);
    hasMoved.current = false;
    dragOffset.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [pos]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging) return;
    hasMoved.current = true;
    setPos({
      x: Math.max(0, Math.min(window.innerWidth - 64, e.clientX - dragOffset.current.x)),
      y: Math.max(0, Math.min(window.innerHeight - 64, e.clientY - dragOffset.current.y)),
    });
  }, [dragging]);

  const onPointerUp = useCallback(() => {
    setDragging(false);
    if (!hasMoved.current) setOpen((o) => !o);
  }, []);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput("");
    const userMsg: Msg = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    let assistantSoFar = "";
    const allMessages = [...messages, userMsg];

    try {
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: allMessages }),
      });

      if (!resp.ok || !resp.body) {
        const err = await resp.json().catch(() => ({ error: "Erreur" }));
        toast({ title: "Erreur IA", description: err.error || "Impossible de contacter l'assistant.", variant: "destructive" });
        setIsLoading(false);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";

      const upsert = (chunk: string) => {
        assistantSoFar += chunk;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant") {
            return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
          }
          return [...prev, { role: "assistant", content: assistantSoFar }];
        });
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) upsert(content);
          } catch {
            textBuffer = line + "\n" + textBuffer;
            break;
          }
        }
      }
    } catch (e) {
      console.error(e);
      toast({ title: "Erreur", description: "Impossible de contacter l'assistant.", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleAddRecipe = async (recipe: SuggestedRecipe) => {
    setAddingRecipe(recipe.title);
    try {
      // Generate image first
      let imageUrl = "";
      try {
        const { data: imgData } = await supabase.functions.invoke("generate-recipe-image", {
          body: { title: recipe.title, tags: recipe.tags || [] },
        });
        if (imgData?.success && imgData?.imageUrl) {
          imageUrl = imgData.imageUrl;
        }
      } catch (e) {
        console.warn("Image generation failed, adding recipe without image:", e);
      }

      const result = await addRecipe({
        title: recipe.title,
        tags: recipe.tags || [],
        imageUrl,
        sourceUrl: "Généré par l'IA",
        sourceDomain: "Assistant IA",
        prepTime: recipe.prep_time || 30,
        ingredients: Array.isArray(recipe.ingredients) ? recipe.ingredients : [],
        instructions: Array.isArray(recipe.instructions) ? recipe.instructions : [],
        notes: "Suggéré par l'assistant culinaire IA",
        createdAt: new Date().toISOString().split("T")[0],
      });
      if (result) {
        toast({ title: "Recette ajoutée ! 🎉", description: `"${recipe.title}" avec photo a été ajoutée à ton carnet.` });
      }
    } catch {
      toast({ title: "Erreur", description: "Impossible d'ajouter la recette.", variant: "destructive" });
    }
    setAddingRecipe(null);
  };

  return (
    <>
      {/* Floating bubble */}
      <button
        ref={bubbleRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className={cn(
          "fixed z-[9999] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 select-none touch-none",
          dragging && "scale-110 opacity-90",
          open && "hidden"
        )}
        style={{ left: pos.x, top: pos.y }}
        aria-label="Assistant culinaire"
      >
        <ChefHat className="h-7 w-7" />
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-4 right-4 z-[9999] flex h-[500px] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl">
          {/* Header */}
          <div className="flex items-center gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
            <ChefHat className="h-5 w-5" />
            <span className="flex-1 font-semibold text-sm">Assistant Culinaire</span>
            <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-primary-foreground/20">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Replies */}
          {messages.length === 0 && !isLoading && (
            <div className="flex gap-1.5 overflow-x-auto border-b px-3 py-2">
              {[
                { emoji: "🚀", label: "Menu express (<20 min)", prompt: "Propose-moi un menu pour la semaine avec uniquement des recettes de moins de 20 minutes de préparation." },
                { emoji: "🥗", label: "Idées végétariennes", prompt: "Donne-moi 5 idées de recettes végétariennes originales et savoureuses." },
                { emoji: "🌶️", label: "Surprends-moi !", prompt: "Surprends-moi avec une recette originale, exotique et épicée que je n'aurais jamais pensé essayer !" },
              ].map((qr) => (
                <button
                  key={qr.label}
                  onClick={() => { setInput(qr.prompt); }}
                  className="shrink-0 rounded-full border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  {qr.emoji} {qr.label}
                </button>
              ))}
            </div>
          )}

          {/* Messages */}
          <ScrollArea className="flex-1 p-3" ref={scrollRef as any}>
            <div className="space-y-3">
              {messages.length === 0 && (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  👨‍🍳 Salut ! Demande-moi une idée de menu, un conseil culinaire ou une recette !
                </div>
              )}
              {messages.map((msg, i) => {
                const isUser = msg.role === "user";
                const recipes = !isUser ? extractRecipes(msg.content) : [];
                const clean = !isUser ? cleanContent(msg.content) : msg.content;
                return (
                  <div key={i} className={cn("flex flex-col", isUser ? "items-end" : "items-start")}>
                    <div
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed",
                        isUser
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md bg-secondary text-secondary-foreground"
                      )}
                    >
                      {isUser ? (
                        clean
                      ) : (
                        <div className="prose prose-sm prose-neutral dark:prose-invert max-w-none [&_p]:my-1 [&_ul]:my-1 [&_li]:my-0">
                          <ReactMarkdown>{clean}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                    {recipes.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {recipes.map((r, j) => (
                          <Button
                            key={j}
                            size="sm"
                            variant="outline"
                            className="gap-1 text-xs"
                            disabled={addingRecipe === r.title}
                            onClick={() => handleAddRecipe(r)}
                          >
                            {addingRecipe === r.title ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            Ajouter « {r.title} »
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-bl-md bg-secondary px-3 py-2 text-sm text-muted-foreground">
                    <span className="inline-flex gap-1">
                      <span className="animate-bounce">●</span>
                      <span className="animate-bounce" style={{ animationDelay: "0.1s" }}>●</span>
                      <span className="animate-bounce" style={{ animationDelay: "0.2s" }}>●</span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex gap-2 border-t p-3"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Demande une idée de recette..."
              className="flex-1 text-sm"
              disabled={isLoading}
            />
            <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
