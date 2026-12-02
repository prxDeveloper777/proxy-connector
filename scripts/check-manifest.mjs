import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('../dist/manifest.json', import.meta.url), 'utf8'));
const expectedPermissions = ['proxy', 'storage', 'browsingData', 'webRequest', 'webRequestAuthProvider'];
const serialized = JSON.stringify(manifest);
const errors = [];

if (manifest.manifest_version !== 3) {
  errors.push('manifest_version должен быть 3');
}

if (JSON.stringify(manifest.permissions) !== JSON.stringify(expectedPermissions)) {
  errors.push(`неожиданные permissions: ${manifest.permissions.join(', ')}`);
}

if (!Array.isArray(manifest.host_permissions) || JSON.stringify(manifest.host_permissions) !== JSON.stringify(['<all_urls>'])) {
  errors.push('для автоматической proxy-auth нужен единственный host permission <all_urls>');
}

if (manifest.content_scripts || manifest.optional_permissions) {
  errors.push('content scripts и optional permissions не нужны');
}

for (const forbidden of ['tabs', 'scripting', 'history', 'webRequestBlocking']) {
  if (serialized.includes(forbidden)) {
    errors.push(`запрещённое значение в manifest: ${forbidden}`);
  }
}

if (manifest.background?.service_worker !== 'background.js' || manifest.background?.type !== 'module') {
  errors.push('service worker должен быть module background.js');
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
