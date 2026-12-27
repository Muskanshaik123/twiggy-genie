/**
 * Dietary and allergen guardrails.
 *
 * Diet hierarchy (what each diet can eat):
 *   jain       → only veg + jain_friendly = true
 *   veg        → veg only  (no egg, no nonveg)
 *   eggetarian → veg + egg
 *   nonveg     → anything
 */

export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType  = 'veg' | 'egg' | 'nonveg';

export interface DishLike {
  id:           string;
  name:         string;
  veg_type:     VegType;
  jain_friendly: boolean | number;
  allergens:    string[];
}

export interface UserLike {
  diet:      DietType;
  allergens: string[];
}

export interface Violation {
  dishId:   string;
  dishName: string;
  reason:   string;
}

// ─── Single-dish checks ──────────────────────────────────────────────────────

/**
 * Returns a violation message if `dish` is not allowed for `userDiet`,
 * or null if the dish is acceptable.
 */
export function checkDietViolation(dish: DishLike, userDiet: DietType): string | null {
  const jainFriendly =
    typeof dish.jain_friendly === 'number'
      ? dish.jain_friendly === 1
      : dish.jain_friendly;

  switch (userDiet) {
    case 'jain':
      if (dish.veg_type !== 'veg') {
        return `${dish.name} is ${dish.veg_type} but your diet is jain (veg only)`;
      }
      if (!jainFriendly) {
        return `${dish.name} is not jain-friendly`;
      }
      return null;

    case 'veg':
      if (dish.veg_type !== 'veg') {
        return `${dish.name} is ${dish.veg_type} but your diet is vegetarian`;
      }
      return null;

    case 'eggetarian':
      if (dish.veg_type === 'nonveg') {
        return `${dish.name} contains non-veg ingredients but your diet is eggetarian`;
      }
      return null;

    case 'nonveg':
      return null; // No restrictions

    default:
      return null;
  }
}

/**
 * Returns a violation message if `dish` contains any of the user's allergens,
 * or null if safe.
 */
export function checkAllergenViolation(dish: DishLike, userAllergens: string[]): string | null {
  if (!userAllergens.length) return null;

  const userSet = new Set(userAllergens.map(a => a.toLowerCase()));
  const hits    = dish.allergens.filter(a => userSet.has(a.toLowerCase()));

  if (hits.length) {
    return `${dish.name} contains allergens you want to avoid: ${hits.join(', ')}`;
  }
  return null;
}

// ─── Full-cart validation ─────────────────────────────────────────────────────

export interface CartForValidation {
  items: Array<{ dish: DishLike; quantity: number }>;
}

export interface ValidationResult {
  valid:      boolean;
  violations: Violation[];
}

/**
 * Validates all dishes in a cart against the user's dietary preferences and allergens.
 */
export function validateCartForUser(
  cart: CartForValidation,
  user: UserLike
): ValidationResult {
  const violations: Violation[] = [];

  for (const { dish } of cart.items) {
    const dietMsg    = checkDietViolation(dish, user.diet);
    const allergenMsg = checkAllergenViolation(dish, user.allergens);

    if (dietMsg) {
      violations.push({ dishId: dish.id, dishName: dish.name, reason: dietMsg });
    }
    if (allergenMsg) {
      violations.push({ dishId: dish.id, dishName: dish.name, reason: allergenMsg });
    }
  }

  return { valid: violations.length === 0, violations };
}
