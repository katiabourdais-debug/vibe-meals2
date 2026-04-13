import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, action } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // If action is "add_recipe", insert directly into DB
    if (action === "add_recipe") {
      const { title, tags, image_url } = await req.json().catch(() => ({}));
      // Re-parse body for add_recipe
    }

    // Fetch user's recipes for context
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: recipes } = await supabase
      .from("recipes")
      .select("title, tags, prep_time, source_domain")
      .order("created_at", { ascending: false })
      .limit(50);

    const recipeSummary = (recipes || [])
      .map((r: any) => `- ${r.title} (${r.prep_time}min, tags: ${(r.tags || []).join(", ")})`)
      .join("\n");

    const systemPrompt = `Tu es un assistant culinaire expert et créatif. Tu parles français.
Tu connais les recettes de l'utilisateur et tu t'en inspires pour proposer des idées qui correspondent à ses goûts.

Voici les recettes actuelles de l'utilisateur :
${recipeSummary || "Aucune recette pour le moment."}

Règles :
- Réponds de manière concise et chaleureuse.
- Quand tu suggères une nouvelle recette, termine TOUJOURS par un bloc JSON sur une ligne séparée au format exact suivant (et rien d'autre sur cette ligne) :
  %%%RECIPE_JSON%%%{"title":"Titre","tags":["tag1","tag2"],"ingredients":["200g de poulet","1 oignon émincé"],"instructions":["Faire revenir l'oignon","Ajouter le poulet"],"prep_time":25,"image_prompt":"description courte pour générer une image"}%%%END%%%
- Les champs "ingredients" et "instructions" sont OBLIGATOIRES et doivent être des tableaux de strings détaillés et complets.
- Le champ "prep_time" est le temps de préparation en minutes.
- Tu peux suggérer plusieurs recettes dans un même message.
- Si l'utilisateur demande un menu pour la semaine, propose 14 recettes (7 midis + 7 soirs).
- N'invente jamais d'URL source, laisse le champ vide.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        stream: true,
      }),
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 429) {
        return new Response(JSON.stringify({ error: "Trop de requêtes, réessaie dans quelques instants." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (status === 402) {
        return new Response(JSON.stringify({ error: "Crédits IA épuisés." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", status, t);
      return new Response(JSON.stringify({ error: "Erreur du service IA" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("culinary-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erreur inconnue" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
