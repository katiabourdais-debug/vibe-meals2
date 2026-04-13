const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractMeta(html: string, property: string): string | null {
  const escapedProp = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]*(?:property|name)\\s*=\\s*["']${escapedProp}["'][^>]*content\\s*=\\s*["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]*content\\s*=\\s*["']([^"']*)["'][^>]*(?:property|name)\\s*=\\s*["']${escapedProp}["']`, 'i'),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return null;
}

async function scrapeUrl(urlString: string) {
  const fetchHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
  };

  let response = await fetch(urlString, { headers: fetchHeaders, redirect: 'follow' });
  if (response.status === 403) {
    response = await fetch(urlString, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecipeBot/1.0)' },
      redirect: 'follow',
    });
  }
  if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);

  const rawHtml = await response.text();
  const html = decodeHtmlEntities(rawHtml);

  const ogImage = extractMeta(html, 'og:image');
  let ingredients: string[] = [];
  let instructions: string[] = [];
  let prepTime = 0;

  const jsonLdMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of jsonLdMatches) {
    try {
      const data = JSON.parse(m[1]);
      const recipes = Array.isArray(data) ? data : (data['@graph'] || [data]);
      for (const item of recipes) {
        if (item['@type'] === 'Recipe' || (Array.isArray(item['@type']) && item['@type'].includes('Recipe'))) {
          if (item.recipeIngredient) ingredients = item.recipeIngredient;
          if (item.recipeInstructions) {
            instructions = item.recipeInstructions
              .map((step: any) => typeof step === 'string' ? step : (step.text || step.name || ''))
              .filter(Boolean);
          }
          if (item.prepTime || item.totalTime) {
            const iso = item.totalTime || item.prepTime;
            const mins = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
            if (mins) prepTime = (parseInt(mins[1] || '0') * 60) + parseInt(mins[2] || '0');
          }
          break;
        }
      }
    } catch { /* skip */ }
  }

  return { imageUrl: ogImage || '', ingredients, instructions, prepTime: prepTime || 30 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { record } = await req.json();
    if (!record?.id || !record?.source_url || record.source_url === '#') {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const url = record.source_url.startsWith('http') ? record.source_url : `https://${record.source_url}`;
    console.log(`Auto-scraping recipe ${record.id}: ${url}`);

    const scraped = await scrapeUrl(url);

    const updates: Record<string, any> = {};
    if ((!record.ingredients || record.ingredients.length === 0) && scraped.ingredients.length > 0) {
      updates.ingredients = scraped.ingredients;
    }
    if ((!record.instructions || record.instructions.length === 0) && scraped.instructions.length > 0) {
      updates.instructions = scraped.instructions;
    }
    if ((!record.image_url || record.image_url === '') && scraped.imageUrl) {
      updates.image_url = scraped.imageUrl;
    }
    if (record.prep_time === 30 && scraped.prepTime && scraped.prepTime !== 30) {
      updates.prep_time = scraped.prepTime;
    }

    // Generate source_domain if missing
    if (!record.source_domain || record.source_domain === '') {
      try {
        updates.source_domain = new URL(url).hostname.replace('www.', '');
      } catch { /* skip */ }
    }

    if (Object.keys(updates).length > 0) {
      console.log(`Updating recipe ${record.id} with:`, Object.keys(updates));
      const { error } = await supabase.from('recipes').update(updates).eq('id', record.id);
      if (error) console.error('Update error:', error);
    } else {
      console.log(`No updates needed for recipe ${record.id}`);
    }

    return new Response(JSON.stringify({ success: true, updated: Object.keys(updates) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Auto-scrape error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
