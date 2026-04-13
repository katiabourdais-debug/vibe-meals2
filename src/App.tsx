import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { MealPlanProvider } from "@/context/MealPlanContext";
import { Navbar } from "@/components/Navbar";
import WeeklyPlanning from "./pages/WeeklyPlanning";
import RecipeLibrary from "./pages/RecipeLibrary";
import RecipeDetail from "./pages/RecipeDetail";
import AddRecipe from "./pages/AddRecipe";
import ShoppingList from "./pages/ShoppingList";
import NotFound from "./pages/NotFound";
import CulinaryAssistant from "./components/CulinaryAssistant";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <MealPlanProvider>
          <Navbar />
          <main className="mesh-gradient-bg">
            <Routes>
              <Route path="/" element={<WeeklyPlanning />} />
              <Route path="/recipes" element={<RecipeLibrary />} />
              <Route path="/recipes/:id" element={<RecipeDetail />} />
              <Route path="/add-recipe" element={<AddRecipe />} />
              <Route path="/shopping-list" element={<ShoppingList />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>
          <CulinaryAssistant />
        </MealPlanProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
