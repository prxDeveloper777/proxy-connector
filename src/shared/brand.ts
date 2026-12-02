import { EXTENSION_NAME } from './manifest';

export interface BrandConfig {
  logoPath: string;
  name: string;
}

const defaultBrand = import.meta.env.VITE_BRAND || 'sx';

const brandConfigs: Record<string, BrandConfig> = {
  asocks: {
    logoPath: 'brand/asocks.svg',
    name: 'ASocks',
  },
  akenet: {
    logoPath: 'brand/akenet.svg',
    name: 'AkeNet',
  },
  sx: {
    logoPath: 'brand/sx.svg',
    name: 'SX',
  },
};

export function getBrandConfig(): BrandConfig {
  const configured = brandConfigs[defaultBrand];

  if (!configured) {
    throw new Error(`Неизвестный бренд расширения: ${defaultBrand}`);
  }

  return {
    ...configured,
    name: EXTENSION_NAME,
  };
}
