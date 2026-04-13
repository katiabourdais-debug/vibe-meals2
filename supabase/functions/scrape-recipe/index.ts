const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return match ? decodeHtmlEntities(match[1].trim()) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { url } = await req.json();
    if (!url) {
      return new Response(
        JSON.stringify({ success: false, error: 'URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const formattedUrl = url.startsWith('http') ? url : `https://${url}`;
    console.log('Scraping:', formattedUrl);

    const fetchHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
      'Accept-Encoding': 'gzip, deflate, br',
      'Sec-Ch-Ua': '"Chromium";v="131", "Not_A Brand";v="24"',
      'Sec-Ch-Ua-Mobile': '?0',
      'Sec-Ch-Ua-Platform': '"Windows"',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
      'Referer': 'https://www.google.com/',
      'Cache-Control': 'no-cache',
    };

    let response = await fetch(formattedUrl, { headers: fetchHeaders, redirect: 'follow' });

    // Retry without extra headers if blocked
    if (response.status === 403) {
      console.log('Got 403, retrying with minimal headers...');
      response = await fetch(formattedUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecipeBot/1.0)' },
        redirect: 'follow',
      });
    }

    if (!response.ok) {
      return new Response(
        JSON.stringify({ success: false, error: `Failed to fetch: ${response.status}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const rawHtml = await response.text();
    // Decode the entire HTML so meta tag parsing works on encoded pages
    const html = decodeHtmlEntities(rawHtml);

    // Extract metadata
    const ogImage = extractMeta(html, 'og:image');
    const ogTitle = extractMeta(html, 'og:title');
    const pageTitle = extractTitle(html);
    const description = extractMeta(html, 'og:description') || extractMeta(html, 'description');

    // Try to extract JSON-LD Recipe schema
    let ingredients: string[] = [];
    let instructions: string[] = [];
    let prepTime = '';

    const jsonLdMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
    for (const m of jsonLdMatches) {
      try {
        const data = JSON.parse(m[1]);
        const recipes = Array.isArray(data) ? data : (data['@graph'] || [data]);
        for (const item of recipes) {
          if (item['@type'] === 'Recipe' || (Array.isArray(item['@type']) && item['@type'].includes('Recipe'))) {
            if (item.recipeIngredient) {
              ingredients = item.recipeIngredient;
            }
            if (item.recipeInstructions) {
              instructions = item.recipeInstructions.map((step: any) =>
                typeof step === 'string' ? step : (step.text || step.name || '')
              ).filter(Boolean);
            }
            if (item.prepTime || item.totalTime) {
              const iso = item.totalTime || item.prepTime;
              const mins = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
              if (mins) {
                prepTime = String((parseInt(mins[1] || '0') * 60) + parseInt(mins[2] || '0'));
              }
            }
            break;
          }
        }
      } catch {
        // skip invalid JSON-LD
      }
    }

    const result = {
      success: true,
      title: ogTitle || pageTitle || '',
      imageUrl: ogImage || '',
      description: description || '',
      ingredients,
      instructions,
      prepTime,
    };

    console.log('Scrape result:', { title: result.title, imageUrl: result.imageUrl, ingredientCount: ingredients.length });

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Scrape error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
