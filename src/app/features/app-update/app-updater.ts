import type { SwUpdate } from '@angular/service-worker';

/** Remplacée à la compilation par scripts/build-app.mjs ; « dev » hors build publié. */
declare const OURFINANCE_VERSION: string;

/** Version du JavaScript en cours d'exécution, jamais celle du serveur. */
export const runningVersion: string = typeof OURFINANCE_VERSION === 'string' ? OURFINANCE_VERSION : 'dev';

/** Le SHA qui suit le « + » sert aux comparaisons ; l'écran montre la date et l'heure. */
export function versionLabel(version: string): string {
  return version === 'dev' ? version : `v${version.split('+')[0]}`;
}

/** Reconnaît trois appuis rapprochés ; un ou deux appuis ne font rien. */
export class TapSequence {
  private taps = 0;
  private lastTap = Number.NEGATIVE_INFINITY;
  constructor(private readonly count = 3, private readonly maxGapMs = 1000) {}
  tap(now: number): boolean {
    this.taps = now - this.lastTap <= this.maxGapMs ? this.taps + 1 : 1;
    this.lastTap = now;
    if (this.taps < this.count) return false;
    this.taps = 0;
    this.lastTap = Number.NEGATIVE_INFINITY;
    return true;
  }
}

export type UpdateOutcome = 'current' | 'offline' | 'failed' | 'cancelled' | 'reloading';
export type UpdateChannel = Pick<SwUpdate, 'isEnabled' | 'versionUpdates' | 'checkForUpdate' | 'activateUpdate'>;

/** Accès au navigateur, isolés pour les tests. */
export interface UpdateBrowser {
  fetch(input: string, init: RequestInit): Promise<Response>;
  now(): number;
  controlled(): boolean;
  forgetAppCache(): Promise<void>;
  reload(): void;
}

export const pageBrowser: UpdateBrowser = {
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  controlled: () => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller,
  // Seuls les fichiers de l'application partent. La session et les données locales
  // (IndexedDB, localStorage, sessionStorage) ne sont pas touchées.
  forgetAppCache: async () => {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(registration => registration.unregister()));
    }
    if ('caches' in globalThis) {
      const names = (await caches.keys()).filter(name => name.startsWith('ngsw:'));
      await Promise.all(names.map(name => caches.delete(name)));
    }
  },
  reload: () => location.reload(),
};

const versionTimeoutMs = 15_000;
const downloadTimeoutMs = 60_000;
const foregroundIntervalMs = 60_000;

export class AppUpdater {
  private lastForegroundCheck = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly updates: UpdateChannel,
    private readonly browser: UpdateBrowser = pageBrowser,
    private readonly running: string = runningVersion,
  ) {}

  /** Passe à la version déployée. `confirm` n'est appelé que s'il y en a une autre à charger. */
  async update(confirm: () => Promise<boolean>, started: () => void): Promise<UpdateOutcome> {
    let response: Response;
    try {
      response = await this.browser.fetch('/version.json', {
        cache: 'no-store', headers: { 'ngsw-bypass': 'true' }, signal: AbortSignal.timeout(versionTimeoutMs),
      });
    } catch { return 'offline'; }
    let deployed: unknown;
    try { deployed = response.ok ? (await response.json() as { version?: unknown } | null)?.version : undefined; }
    catch { return 'failed'; }
    if (typeof deployed !== 'string' || !deployed) return 'failed';
    if (deployed === this.running) return 'current';
    if (!(await confirm())) return 'cancelled';
    started();
    // Si le service worker ne peut pas servir la version déployée, il est retiré :
    // le rechargement vient alors du réseau, et l'app le réinstalle ensuite.
    if (!(await this.activateDeployed())) await this.browser.forgetAppCache().catch(() => undefined);
    this.browser.reload();
    return 'reloading';
  }

  /**
   * Un appareil Android rouvre souvent l'app sans la recharger, donc sans que le service
   * worker cherche une mise à jour. Au retour au premier plan, on la télécharge en
   * arrière-plan ; la page ouverte ne change pas.
   */
  checkInBackground(): void {
    if (!this.updates.isEnabled || !this.browser.controlled()) return;
    const now = this.browser.now();
    if (now - this.lastForegroundCheck < foregroundIntervalMs) return;
    this.lastForegroundCheck = now;
    this.updates.checkForUpdate().catch(() => undefined);
  }

  private async activateDeployed(): Promise<boolean> {
    if (!this.updates.isEnabled || !this.browser.controlled()) return false;
    // checkForUpdate() répond « false » aussi bien pour une version déjà téléchargée que
    // pour un échec ; seul cet événement distingue les deux.
    let alreadyDownloaded = false;
    const subscription = this.updates.versionUpdates.subscribe(event => {
      if (event.type === 'NO_NEW_VERSION_DETECTED') alreadyDownloaded = true;
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), downloadTimeoutMs); });
    const activation = (async () => {
      const downloaded = await this.updates.checkForUpdate();
      return (downloaded || alreadyDownloaded) && await this.updates.activateUpdate();
    })();
    try { return await Promise.race([activation, timeout]); }
    catch { return false; }
    finally { clearTimeout(timer); subscription.unsubscribe(); }
  }
}
