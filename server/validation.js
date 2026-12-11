export const CATEGORIES = ['Starters', 'Main Course', 'Desserts', 'Beverages'];
export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Delivered', 'Cancelled'];

export function validateMenuItem(value) {
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  const description = typeof value.description === 'string' ? value.description.trim() : '';
  const category = typeof value.category === 'string' ? value.category : '';
  const price = typeof value.price === 'number'
    ? value.price
    : typeof value.price === 'string' && value.price.trim() ? Number(value.price) : Number.NaN;
  if (!name || !description || !category || !Number.isFinite(price) || price <= 0) {
    return 'Add a name, description, category, and price greater than $0.';
  }
  if (!CATEGORIES.includes(category)) return 'Choose a valid menu category.';
  return null;
}
