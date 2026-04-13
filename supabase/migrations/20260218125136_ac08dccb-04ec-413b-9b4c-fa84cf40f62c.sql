
-- Enable pg_net extension for HTTP calls from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Function that calls auto-scrape edge function when recipe has empty ingredients
CREATE OR REPLACE FUNCTION public.trigger_auto_scrape()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  edge_url text;
  service_key text;
BEGIN
  -- Only trigger if ingredients are empty and source_url is present
  IF (NEW.ingredients IS NULL OR array_length(NEW.ingredients, 1) IS NULL OR array_length(NEW.ingredients, 1) = 0)
     AND NEW.source_url IS NOT NULL AND NEW.source_url <> '#' AND NEW.source_url <> '' THEN
    
    edge_url := current_setting('app.settings.supabase_url', true);
    service_key := current_setting('app.settings.service_role_key', true);
    
    -- If settings not available, construct from known project
    IF edge_url IS NULL OR edge_url = '' THEN
      edge_url := 'https://vtyftmcdjcmmsbvdwbid.supabase.co';
    END IF;

    PERFORM extensions.http_post(
      url := edge_url || '/functions/v1/auto-scrape-recipe',
      body := jsonb_build_object('record', row_to_json(NEW)),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || COALESCE(service_key, current_setting('supabase.service_role_key', true))
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Create the trigger on INSERT
CREATE TRIGGER on_recipe_insert_auto_scrape
AFTER INSERT ON public.recipes
FOR EACH ROW
EXECUTE FUNCTION public.trigger_auto_scrape();
