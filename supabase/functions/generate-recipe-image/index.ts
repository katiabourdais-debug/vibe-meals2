import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { title, tags } = await req.json();

    if (!title) {
      return new Response(JSON.stringify({ success: false, error: "Title is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ success: false, error: "API key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build a safe, specific prompt for food photography
    const safeTags = (tags || []).filter((t: string) => t).join(", ");
    const prompt = `Generate a professional, appetizing food photograph of a dish called "${title}". ${safeTags ? `Style: ${safeTags}.` : ""} The photo should show the dish beautifully plated on a clean white plate, top-down view, soft natural window lighting, fresh ingredients visible, styled for a high-end recipe blog. No text overlay.`;

    console.log("Generating image with prompt:", prompt);

    // Retry logic for transient failures
    let imageData: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash-image",
          messages: [{ role: "user", content: prompt }],
          modalities: ["image", "text"],
        }),
      });

      if (!aiResponse.ok) {
        const errText = await aiResponse.text();
        console.error(`AI API error (attempt ${attempt + 1}):`, errText);
        if (attempt === 1) {
          return new Response(JSON.stringify({ success: false, error: "Image generation failed" }), {
            status: 502,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        continue;
      }

      const aiData = await aiResponse.json();
      imageData = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;

      if (imageData) break;
      console.warn(`No image in response (attempt ${attempt + 1}):`, JSON.stringify(aiData).slice(0, 300));
    }

    if (!imageData) {
      return new Response(JSON.stringify({ success: false, error: "No image generated after retries" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Decode base64 and upload to storage
    const base64Data = imageData.replace(/^data:image\/\w+;base64,/, "");
    const binaryData = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const fileName = `${crypto.randomUUID()}.png`;
    const { error: uploadError } = await supabase.storage
      .from("recipe-images")
      .upload(fileName, binaryData, { contentType: "image/png", upsert: false });

    if (uploadError) {
      console.error("Upload error:", uploadError);
      return new Response(JSON.stringify({ success: false, error: "Upload failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: publicUrlData } = supabase.storage.from("recipe-images").getPublicUrl(fileName);

    return new Response(
      JSON.stringify({ success: true, imageUrl: publicUrlData.publicUrl }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
