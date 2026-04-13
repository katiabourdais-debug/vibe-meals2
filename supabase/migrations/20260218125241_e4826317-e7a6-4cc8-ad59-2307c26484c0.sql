
-- Drop old trigger and function
DROP TRIGGER IF EXISTS on_recipe_insert_auto_scrape ON public.recipes;
DROP FUNCTION IF EXISTS public.trigger_auto_scrape();

-- Enable pg_net
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA net;

-- Recreate function using net.http_post
CREATE OR REPLACE FUNCTION public.trigger_auto_scrape()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only trigger if ingredients are empty and source_url is present
  IF (NEW.ingredients IS NULL OR array_length(NEW.ingredients, 1) IS NULL OR array_length(NEW.ingredients, 1) = 0)
     AND NEW.source_url IS NOT NULL AND NEW.source_url <> '#' AND NEW.source_url <> '' THEN
    
    PERFORM net.http_post(
      url := 'https://vtyftmcdjcmmsbvdwbid.supabase.co/functions/v1/auto-scrape-recipe'::text,
      body := jsonb_build_object('record', row_to_json(NEW)::jsonb),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ0eWZ0bWNkamNtbXNidmR3YmlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA4MTczMTIsImV4cCI6MjA4NjM5MzMxMn0.-UsFKDorrFwPYPJWBTPAPRwhEAAVpycGzPCurRcAKRY'
      )::jsonb
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Recreate trigger
CREATE TRIGGER on_recipe_insert_auto_scrape
AFTER INSERT ON public.recipes
FOR EACH ROW
EXECUTE FUNCTION public.trigger_auto_scrape();
