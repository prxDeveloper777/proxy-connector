export const EXTENSION_PERMISSIONS = [
  'proxy',
  'storage',
  'browsingData',
  'webRequest',
  'webRequestAuthProvider',
] as const;

export interface ExtensionManifest {
  manifest_version: 3;
  name: string;
  version: string;
  description: string;
  minimum_chrome_version: string;
  permissions: string[];
  host_permissions: string[];
  background: {
    service_worker: string;
    type: 'module';
  };
  action: {
    default_popup: string;
    default_title: string;
    default_icon: Record<string, string>;
  };
  icons: Record<string, string>;
}

export const EXTENSION_NAME = 'Proxy Connector';

export function createManifest(): ExtensionManifest {
  return {
    manifest_version: 3,
    name: EXTENSION_NAME,
    version: '0.1.0',
    description: 'Включает выбранный прокси для трафика обычных окон Chrome.',
    minimum_chrome_version: '108',
    permissions: [...EXTENSION_PERMISSIONS],
    host_permissions: ['<all_urls>'],
    background: {
      service_worker: 'background.js',
      type: 'module',
    },
    action: {
      default_popup: 'src/popup/index.html',
      default_title: EXTENSION_NAME,
      default_icon: {
        16: 'icons/16.png',
        48: 'icons/48.png',
        128: 'icons/128.png',
      },
    },
    icons: {
      16: 'icons/16.png',
      48: 'icons/48.png',
      128: 'icons/128.png',
    },
  };
}
