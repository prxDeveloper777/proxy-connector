import { EXTENSION_NAME } from './manifest';

export interface BrandConfig {
  name: string;
}

const knownBrands = new Set(['asocks', 'akenet', 'sx']);

const defaultBrand = import.meta.env.VITE_BRAND || 'sx';

export function getBrandConfig(): BrandConfig {
  if (!knownBrands.has(defaultBrand)) {
    throw new Error(`Неизвестный бренд расширения: ${defaultBrand}`);
  }

  return {
    name: EXTENSION_NAME,
  };
}
