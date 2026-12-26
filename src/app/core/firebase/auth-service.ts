import { signal } from '@angular/core';
import {
  Auth, GoogleAuthProvider, User, createUserWithEmailAndPassword,
  onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';

/** Firebase boundary kept injectable so every authentication path can be checked without real accounts. */
export interface AuthOperations {
  observe(auth: Auth, next: (user: User | null) => void): () => void;
  register(auth: Auth, email: string, password: string): Promise<User>;
  login(auth: Auth, email: string, password: string): Promise<unknown>;
  loginWithGoogle(auth: Auth): Promise<unknown>;
  sendVerification(user: User): Promise<void>;
  sendReset(auth: Auth, email: string): Promise<void>;
  logout(auth: Auth): Promise<void>;
}

const firebaseOperations: AuthOperations = {
  observe: (auth, next) => onAuthStateChanged(auth, next),
  register: async (auth, email, password) => (await createUserWithEmailAndPassword(auth, email, password)).user,
  login: (auth, email, password) => signInWithEmailAndPassword(auth, email, password),
  loginWithGoogle: auth => signInWithPopup(auth, new GoogleAuthProvider()),
  sendVerification: user => sendEmailVerification(user),
  sendReset: (auth, email) => sendPasswordResetEmail(auth, email),
  logout: auth => signOut(auth),
};

/**
 * Après une confirmation d'adresse suivie d'un simple rechargement, le compte est vérifié mais son jeton
 * dit encore le contraire pendant une heure, et le Worker refuse tout. Hors ligne, l'app s'ouvre quand même.
 */
async function renewOutdatedVerification(user: User): Promise<void> {
  const renew = async () => {
    if ((await user.getIdTokenResult()).claims['email_verified'] !== true) await user.getIdToken(true);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    renew().catch(() => { /* Le réseau peut manquer : les requêtes suivantes donneront leur propre message. */ }),
    new Promise<void>(resolve => { timer = setTimeout(resolve, 4000); }),
  ]);
  clearTimeout(timer);
}

export class AuthService {
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);
  private readonly unsubscribe: () => void;
  private observedVersion = 0;

  constructor(private readonly auth: Auth, private readonly operations: AuthOperations = firebaseOperations) {
    this.unsubscribe = operations.observe(auth, user => {
      const version = ++this.observedVersion;
      const publish = () => { if (version === this.observedVersion) { this.user.set(user); this.ready.set(true); } };
      if (user?.emailVerified) void renewOutdatedVerification(user).finally(publish);
      else publish();
    });
  }

  async register(email: string, password: string): Promise<void> {
    const user = await this.operations.register(this.auth, email, password);
    await this.operations.sendVerification(user);
  }

  async login(email: string, password: string): Promise<void> {
    await this.operations.login(this.auth, email, password);
  }

  async loginWithGoogle(): Promise<void> {
    await this.operations.loginWithGoogle(this.auth);
  }

  async resetPassword(email: string): Promise<void> {
    await this.operations.sendReset(this.auth, email);
  }

  async refreshVerification(): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) return;
    await user.reload();
    if (user.emailVerified) await user.getIdToken(true);
    this.user.set(null);
    this.user.set(this.auth.currentUser);
  }

  async resendVerification(): Promise<void> {
    const user = this.auth.currentUser;
    if (!user || user.emailVerified) return;
    await this.operations.sendVerification(user);
  }

  async logout(): Promise<void> {
    await this.operations.logout(this.auth);
  }

  destroy(): void { this.unsubscribe(); }
}
