import { generateKeyPair } from 'jose';

// A Playwright worker reuses the Worker's cached remote JWK set across tests.
export const testKeys = generateKeyPair('RS256', { extractable: true });
export const testKeyId = 'ui-worker-key';
