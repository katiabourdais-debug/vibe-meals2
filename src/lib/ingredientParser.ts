/**
 * Parses ingredient strings and aggregates quantities for identical items.
 *
 * Handles formats like:
 *   "4 tomates"
 *   "500 g de chair à saucisse"
 *   "2 c. à soupe Crème fraîche"
 *   "sel"
 *   "1 5 kg bœuf" (= 1.5 kg — space used as decimal separator)
 */

interface ParsedIngredient {
  quantity: number | null;
  unit: string;
  name: string;
}

export interface AggregatedIngredient {
  label: string;
  name: string;
  quantity: number | null;
  unit: string;
}

// Recognized units mapped to their canonical form
const UNIT_MAP: Record<string, string> = {
  'g': 'g',
  'gr': 'g',
  'gramme': 'g',
  'grammes': 'g',
  'kg': 'kg',
  'kilo': 'kg',
  'kilos': 'kg',
  'kilogramme': 'kg',
  'kilogrammes': 'kg',
  'ml': 'ml',
  'cl': 'cl',
  'dl': 'dl',
  'l': 'l',
  'litre': 'l',
  'litres': 'l',
  'unité': '',
  'unités': '',
  'unite': '',
  'unites': '',
  'pièce': '',
  'pièces': '',
  'piece': '',
  'pieces': '',
  'c. à soupe': 'c. à soupe',
  'cas': 'c. à soupe',
  'cuillère à soupe': 'c. à soupe',
  'cuillères à soupe': 'c. à soupe',
  'cuillière à soupe': 'c. à soupe',
  'cuillières à soupe': 'c. à soupe',
  'c. à café': 'c. à café',
  'cac': 'c. à café',
  'cuillère à café': 'c. à café',
  'cuillères à café': 'c. à café',
  'gousse': 'gousse',
  'gousses': 'gousse',
  'brin': 'brin',
  'brins': 'brin',
  'brin(s)': 'brin',
  'branche': 'branche',
  'branches': 'branche',
  'branche(s)': 'branche',
  'pincée': 'pincée',
  'pincées': 'pincée',
  'pincée(s)': 'pincée',
  'verre': 'verre',
  'verres': 'verre',
  'tranche': 'tranche',
  'tranches': 'tranche',
  'sachet': 'sachet',
  'sachets': 'sachet',
  'boîte': 'boîte',
  'boîtes': 'boîte',
  'boite': 'boîte',
  'boites': 'boîte',
  'bouquet': 'bouquet',
  'bouquets': 'bouquet',
  'bouquet(s)': 'bouquet',
  'feuille': 'feuille',
  'feuilles': 'feuille',
  'clou': 'clou',
  'clous': 'clou',
  'clou(s)': 'clou',
};

// Multi-word units to try first (longest match)
const MULTI_WORD_UNITS = [
  'c. à soupe',
  'c. à café',
  'cuillère à soupe',
  'cuillères à soupe',
  'cuillière à soupe',
  'cuillières à soupe',
  'cuillère à café',
  'cuillères à café',
];

function normalizeSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Normalize an ingredient name for grouping:
 * - lowercase, trim
 * - remove common articles/prepositions at start: "de ", "d'", "du ", "des ", "le ", "la ", "les ", "l'"
 * - remove parenthetical notes like "(ou 8 petites)", "(évidemment)"
 * - strip trailing 's' for simple plurals
 */
function normalizeName(raw: string): string {
  let name = raw.toLowerCase().trim();
  // Remove parenthetical content
  name = name.replace(/\(.*?\)/g, '').trim();
  // Remove leading articles/prepositions
  name = name.replace(/^(de |d'|du |des |le |la |les |l'|un |une )/i, '').trim();
  // Normalize spaces
  name = normalizeSpaces(name);
  // Basic singular (only if > 3 chars to avoid breaking short words)
  if (name.length > 3 && name.endsWith('s') && !name.endsWith('ss')) {
    name = name.slice(0, -1);
  }
  return name;
}

export function parseIngredient(raw: string): ParsedIngredient {
  let text = normalizeSpaces(raw);

  // Try to extract a leading number (supports "1 5" = 1.5, "1/2", decimals)
  // Pattern: optional number at start
  const numPattern = /^(\d+[\s,/.]\d+|\d+)/;
  const numMatch = text.match(numPattern);

  let quantity: number | null = null;
  if (numMatch) {
    let numStr = numMatch[1];
    // "1 5" → "1.5" (space as decimal)
    if (/^\d+\s\d+$/.test(numStr)) {
      numStr = numStr.replace(' ', '.');
    }
    // "1/2" → 0.5
    if (numStr.includes('/')) {
      const [a, b] = numStr.split('/').map(Number);
      quantity = b ? a / b : a;
    } else {
      numStr = numStr.replace(',', '.');
      quantity = parseFloat(numStr);
    }
    if (isNaN(quantity)) quantity = null;
    text = text.slice(numMatch[0].length).trim();
  }

  // Try to match a unit
  let unit = '';
  const lowerText = text.toLowerCase();

  // Try multi-word units first
  for (const mwu of MULTI_WORD_UNITS) {
    if (lowerText.startsWith(mwu)) {
      unit = UNIT_MAP[mwu] || mwu;
      text = text.slice(mwu.length).trim();
      break;
    }
  }

  if (!unit) {
    // Try single-word unit (first word)
    const firstWordMatch = text.match(/^(\S+)/);
    if (firstWordMatch) {
      const candidate = firstWordMatch[1].toLowerCase().replace(/[()]/g, '');
      if (UNIT_MAP[candidate] !== undefined) {
        unit = UNIT_MAP[candidate];
        text = text.slice(firstWordMatch[0].length).trim();
      }
    }
  }

  // Remove leading "de ", "d'" from the remaining name
  text = text.replace(/^(de |d')/i, '').trim();

  return {
    quantity,
    unit,
    name: text || raw.trim(),
  };
}

export function aggregateIngredients(allIngredients: string[]): AggregatedIngredient[] {
  const map = new Map<string, AggregatedIngredient>();

  for (const raw of allIngredients) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const parsed = parseIngredient(trimmed);
    const normalizedName = normalizeName(parsed.name);
    const key = `${normalizedName}||${parsed.unit}`;

    const existing = map.get(key);
    if (existing) {
      if (parsed.quantity !== null && existing.quantity !== null) {
        existing.quantity += parsed.quantity;
      } else if (parsed.quantity !== null) {
        existing.quantity = parsed.quantity;
      }
    } else {
      map.set(key, {
        name: parsed.name,
        quantity: parsed.quantity,
        unit: parsed.unit,
        label: '', // will be computed
      });
    }
  }

  // Build labels
  const results: AggregatedIngredient[] = [];
  for (const item of map.values()) {
    let label = '';
    if (item.quantity !== null) {
      // Format number nicely (remove trailing .0)
      const qStr = Number.isInteger(item.quantity)
        ? item.quantity.toString()
        : item.quantity.toFixed(1).replace(/\.0$/, '');
      label = item.unit ? `${qStr} ${item.unit} ${item.name}` : `${qStr} ${item.name}`;
    } else {
      label = item.name;
    }
    // Capitalize first letter
    label = label.charAt(0).toUpperCase() + label.slice(1);
    item.label = label;
    results.push(item);
  }

  // Sort alphabetically by name
  results.sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  return results;
}
