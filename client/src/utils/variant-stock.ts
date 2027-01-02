import type { Variant, VariantSelection } from '../types/catalog';

export function variantKey(selection: VariantSelection) {
  return JSON.stringify([...selection].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

export function variantCombinations(groups: Variant[]): VariantSelection[] {
  if (!groups.length || groups.some(group => !group.name.trim() || !group.options.length ||
    group.options.some(option => !option.name.trim()))) return [];
  if (groups.reduce((count, group) => count * group.options.length, 1) > 100) return [];
  return groups.reduce<VariantSelection[]>((rows, group) => rows.flatMap(selection =>
    group.options.map(option => [...selection, [group.name.trim(), option.name.trim()]] as VariantSelection),
  ), [[]]);
}
