
-- Create recipes table
CREATE TABLE public.recipes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '#',
  source_domain TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  prep_time INTEGER NOT NULL DEFAULT 30,
  tags TEXT[] NOT NULL DEFAULT '{}',
  ingredients TEXT[] NOT NULL DEFAULT '{}',
  instructions TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;

-- Public read access
CREATE POLICY "Anyone can read recipes"
  ON public.recipes FOR SELECT
  USING (true);

-- Public insert access
CREATE POLICY "Anyone can insert recipes"
  ON public.recipes FOR INSERT
  WITH CHECK (true);

-- Public update access
CREATE POLICY "Anyone can update recipes"
  ON public.recipes FOR UPDATE
  USING (true);

-- Public delete access
CREATE POLICY "Anyone can delete recipes"
  ON public.recipes FOR DELETE
  USING (true);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_recipes_updated_at
  BEFORE UPDATE ON public.recipes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
