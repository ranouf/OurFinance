import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { TextInputComponent } from '../../shared/components/input/text-input.component';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { GoogleAuthProvider, linkWithPopup } from 'firebase/auth';
import { type ProfilePreferences, ProfileService } from '../../core/firebase/profile-service';
import { type MessageKey, setLanguage, t } from '../../shared/utils/i18n';
import { accountText } from '../account/account-text';

@Component({
  selector: 'app-profile-panel',
  imports: [FieldComponent, DropdownComponent, TextInputComponent, UiAlert, UiButton, FormsModule],
  template: `
    <section [attr.aria-label]="t('myProfile')">
      @if (loading()) { <app-ui-alert variant="info">{{ t('loadingProfile') }}</app-ui-alert> }
      @else {
        <div class="grid grid-cols-1 gap-5 lg:items-start">
          @if (mode !== 'security' && !loadFailed()) {
          <form class="space-y-5 rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:p-7" (ngSubmit)="save()">
            <h2 class="text-xl font-extrabold tracking-tight sm:text-2xl">{{ mode === 'profile' ? t('myProfile') : accountText('preferences') }}</h2>
            @if (mode === 'profile') {
            <p class="text-sm text-pop-muted">{{ t('email') }} : <span class="inline-block max-w-full [overflow-wrap:anywhere]">{{ user?.email }}</span></p>
            @if (!user?.emailVerified) { <p class="text-sm font-semibold text-red-700" role="alert">{{ t('verifyEmail') }}</p> }
            }
            @if (mode === 'profile' || nameMissing()) {
            <app-field controlId="profile-name" [label]="t('displayName')">
              <app-text-input controlId="profile-name" name="profileName" [(ngModel)]="displayName" [maxLength]="80" [required]="true" />
            </app-field>
            }
            @if (mode === 'preferences') {
            <app-field controlId="profile-language" [label]="t('language')">
              <app-dropdown controlId="profile-language" name="profileLanguage" [options]="languageOptions" [(ngModel)]="preferredLanguage" (ngModelChange)="applyLanguage()" />
            </app-field>
            <app-field controlId="profile-zone" [label]="t('timeZone')">
              <app-dropdown controlId="profile-zone" name="profileZone" [options]="zoneOptions" [searchable]="true"
                [searchLabel]="t('search')" [(ngModel)]="timeZone" required />
            </app-field>
            }
            <app-ui-button variant="coral" [block]="true" size="lg" type="submit" [disabled]="busy() || !user?.emailVerified">{{ mode === 'profile' ? t('saveProfile') : accountText('savePreferences') }}</app-ui-button>
          </form>
          }
          @if (mode === 'security') {
          <div class="rounded-3xl border border-pop-border bg-white p-5 shadow-pop-card md:p-7">
            <h2 class="text-xl font-extrabold tracking-tight sm:text-2xl">{{ t('signInMethods') }}</h2>
            <p class="mt-2 text-sm text-pop-muted">{{ accountText('securityIntro') }}</p>
            @if (googleLinked()) { <p class="mt-2 text-sm text-pop-muted">{{ t('googleLinked') }}</p> }
            @else {
              <div class="mt-4"><app-ui-button variant="outline" icon="link-2" type="button"
                [disabled]="busy() || !user?.emailVerified" (click)="linkGoogle()">{{ t('linkGoogle') }}</app-ui-button></div>
            }
          </div>
          }
        </div>
      }
      @if (message(); as key) { <div class="mt-4"><app-ui-alert [variant]="key === 'profileSaved' || key === 'googleLinkDone' ? 'success' : 'error'">{{ t(key) }}</app-ui-alert></div> }
      @if (mode !== 'security' && loadFailed()) { <div class="mt-3"><app-ui-button variant="outline" type="button" (click)="retryLoad()">{{ t('retry') }}</app-ui-button></div> }
    </section>
  `,
})
export class ProfilePanel implements OnChanges {
  @Input() mode: 'profile' | 'preferences' | 'security' = 'profile';
  readonly accountText = accountText;
  readonly languageOptions: DropdownOption[] = [{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }, { value: 'ja', label: '日本語' }];
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Output() readonly preferencesSaved = new EventEmitter<ProfilePreferences>();
  zoneOptions: DropdownOption[] = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])].map(zone => ({ value: zone, label: zone }));
  readonly loading = signal(true);
  /** Sans profil lu, enregistrer remplacerait la langue et le fuseau par les valeurs par défaut. */
  readonly loadFailed = signal(false);
  readonly t = t;
  readonly busy = signal(false);
  /** Un nom est obligatoire pour enregistrer : sans nom, les préférences le demandent aussi. */
  readonly nameMissing = signal(false);
  readonly message = signal<MessageKey | null>(null);
  displayName = ''; preferredLanguage: ProfilePreferences['preferredLanguage'] = 'en'; timeZone = 'America/Toronto';
  private service?: ProfileService;
  private loadedUid?: string;
  private requestId = 0;

  constructor(private readonly changeDetector: ChangeDetectorRef) {}
  googleLinked(): boolean { return this.user?.providerData.some(provider => provider.providerId === 'google.com') ?? false; }
  ngOnChanges(): void {
    if (!this.firebaseApp || !this.user) return;
    this.service = new ProfileService(this.firebaseApp);
    if (this.loadedUid !== this.user.uid) { this.loadedUid = this.user.uid; void this.load(this.user); }
  }
  retryLoad(): void { if (this.user && this.service) void this.load(this.user); }
  private async load(user: User): Promise<void> {
    const requestId = ++this.requestId;
    this.loading.set(true); this.loadFailed.set(false); this.message.set(null);
    try {
      const value = await this.service!.load(user);
      if (requestId !== this.requestId || this.user?.uid !== user.uid) return;
      this.displayName = value.displayName; this.nameMissing.set(!value.displayName.trim()); this.preferredLanguage = value.preferredLanguage; this.timeZone = value.timeZone;
      if (!this.zoneOptions.some(option => option.value === value.timeZone)) {
        this.zoneOptions = [{ value: value.timeZone, label: value.timeZone }, ...this.zoneOptions];
      }
      this.applyLanguage();
    } catch { if (requestId === this.requestId) { this.loadFailed.set(true); this.message.set('profileUnavailable'); } }
    finally { if (requestId === this.requestId) { this.loading.set(false); this.changeDetector.markForCheck(); } }
  }
  async save(): Promise<void> {
    const user = this.user;
    if (!user || !this.service || this.busy() || this.loadFailed()) return;
    if (!this.displayName.trim() || this.displayName.trim().length > 80) { this.message.set('profileNameRequired'); return; }
    this.busy.set(true); this.message.set(null);
    try {
      await this.service.save(user, { displayName: this.displayName, preferredLanguage: this.preferredLanguage, timeZone: this.timeZone });
      this.preferencesSaved.emit({ displayName: this.displayName, preferredLanguage: this.preferredLanguage, timeZone: this.timeZone });
      this.nameMissing.set(false); this.message.set('profileSaved');
    } catch (error) { this.message.set(error instanceof Error && error.message === 'Préférences de profil invalides' ? 'profileInvalid' : 'profileSaveFailed'); }
    finally { this.busy.set(false); this.changeDetector.markForCheck(); }
  }
  applyLanguage(): void {
    setLanguage(this.preferredLanguage);
  }
  async linkGoogle(): Promise<void> {
    const user = this.user;
    if (!user?.emailVerified || this.busy() || this.googleLinked()) return;
    this.busy.set(true); this.message.set(null);
    try {
      await linkWithPopup(user, new GoogleAuthProvider());
      this.message.set('googleLinkDone');
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
      this.message.set(code === 'auth/credential-already-in-use' ? 'googleInUse' : 'googleLinkFailed');
    } finally { this.busy.set(false); this.changeDetector.markForCheck(); }
  }
}
