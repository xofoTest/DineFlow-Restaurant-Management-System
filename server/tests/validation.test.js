import { describe, expect, it } from 'vitest';
import { validateMenuItem } from '../validation.js';

const validItem = {
  name: 'Roasted tomato soup',
  description: 'Slow-roasted tomatoes and basil cream',
  category: 'Starters',
  price: 12.5,
};

describe('menu item validation', () => {
  it('accepts a complete item with a positive price', () => {
    expect(validateMenuItem(validItem)).toBeNull();
  });

  it.each([
    [{ ...validItem, name: '  ' }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, description: '' }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, category: '' }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, category: 'Mains' }, 'Choose a valid menu category.'],
    [{ ...validItem, price: 0 }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, price: -1 }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, price: 'not a price' }, 'Add a name, description, category, and price greater than $0.'],
    [{ ...validItem, price: true }, 'Add a name, description, category, and price greater than $0.'],
  ])('rejects invalid item data', (item, message) => {
    expect(validateMenuItem(item)).toBe(message);
  });
});
