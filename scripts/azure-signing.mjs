// Turns on Azure Artifact Signing for the Windows build (release.yml), by adding
// win.azureSignOptions to the electron-builder config in the given package.json.
// electron-builder then signs the app, the installer and the portable exe, and reads
// AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET from the environment itself.
// See docs/SIGNING.md for where each value comes from.
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/azure-signing.mjs <package.json>');

const need = ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET', 'AZURE_SIGNING_ENDPOINT', 'AZURE_SIGNING_ACCOUNT', 'AZURE_SIGNING_PROFILE', 'AZURE_SIGNING_PUBLISHER'];
const missing = need.filter((name) => !process.env[name]);
if (missing.length) {
  // Half-configured signing should fail loudly, not quietly ship an unsigned build.
  console.error(`Missing secrets for Windows signing: ${missing.join(', ')}`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(file, 'utf8'));
pkg.build.win.azureSignOptions = {
  // Must match the certificate's subject CN exactly, which is the validated legal name.
  publisherName: process.env.AZURE_SIGNING_PUBLISHER,
  endpoint: process.env.AZURE_SIGNING_ENDPOINT,
  codeSigningAccountName: process.env.AZURE_SIGNING_ACCOUNT,
  certificateProfileName: process.env.AZURE_SIGNING_PROFILE,
};
writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`Windows signing on: ${pkg.build.win.azureSignOptions.codeSigningAccountName}/${pkg.build.win.azureSignOptions.certificateProfileName} as "${pkg.build.win.azureSignOptions.publisherName}"`);
