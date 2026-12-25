import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { App } from '../../app';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { UiDialog } from '../../shared/components/ui-dialog/ui-dialog';
import { UiTabs } from '../../shared/components/ui-tabs/ui-tabs';
import { AuthPageTemplate } from '../../templates/auth-page-template';
import { UiSectionNavigation } from '../../shared/components/ui-section-navigation/ui-section-navigation';
import { t } from '../../shared/utils/i18n';
import { ProfilePanel } from '../profile/profile-panel';
import { ExportPanel } from '../import-export/export-panel';
import { ImportPanel } from '../import-export/import-panel';
import { RestorePanel } from '../import-export/restore-panel';
import { accountText } from './account-text';

type AccountSection = 'profile' | 'preferences' | 'security' | 'data';
type DataView = 'import' | 'export' | 'backup' | 'restore';
const sections: readonly AccountSection[] = ['profile', 'preferences', 'security', 'data'];
const dataViews: readonly DataView[] = ['import', 'export', 'backup', 'restore'];
const visibleDataViews: readonly DataView[] = ['import', 'backup', 'restore'];

@Component({
  imports: [RouterLink, UiAlert, UiButton, UiDialog, UiTabs, AuthPageTemplate, UiSectionNavigation, ProfilePanel, ExportPanel, ImportPanel, RestorePanel],
  templateUrl: './account-page.html',
})
export class AccountPage {
  readonly app = inject(App);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly fragment = toSignal(this.route.fragment, { initialValue: this.route.snapshot.fragment });
  readonly explicitSection = computed(() => sections.includes(this.params().get('section') as AccountSection));
  readonly section = computed<AccountSection>(() => this.explicitSection() ? this.params().get('section') as AccountSection : 'profile');
  private readonly detailQuery = window.matchMedia('(min-width: 768px)');
  private readonly detailBesideNavigation = signal(this.detailQuery.matches);
  readonly activeSection = computed<AccountSection | ''>(() => this.explicitSection() || this.detailBesideNavigation() ? this.section() : '');
  readonly view = computed<DataView>(() => dataViews.includes(this.query().get('view') as DataView) ? this.query().get('view') as DataView : 'import');
  readonly exportGroupId = computed(() => this.query().get('exportGroup') ?? this.app.selectedGroupId());
  readonly text = accountText;
  readonly t = t;
  readonly sectionKeys = sections;
  readonly sectionNavigationItems = computed(() => sections.map(key => ({ id: key, label: this.text(key), href: ['/account', key] })));
  readonly dataTabs = computed(() => visibleDataViews.map(key => ({ value: key, label: this.text(key) })));

  selectDataView(value: string): void {
    if (!dataViews.includes(value as DataView)) return;
    void this.router.navigate(['/account/data'], { queryParams: { view: value } });
  }

  constructor() {
    const onWidthChange = (event: MediaQueryListEvent): void => this.detailBesideNavigation.set(event.matches);
    this.detailQuery.addEventListener('change', onWidthChange);
    inject(DestroyRef).onDestroy(() => this.detailQuery.removeEventListener('change', onWidthChange));
    effect(() => {
      if (this.params().get('section') === 'activity') {
        void this.router.navigateByUrl('/groups', { replaceUrl: true });
        return;
      }
      const old = this.fragment();
      if (old === 'export-history') {
        void this.router.navigate(['/account/data'], {
          queryParams: { view: 'export', exportGroup: this.query().get('exportGroup') },
          replaceUrl: true,
        });
        return;
      }
      const destination: Record<string, string> = { activity: '/groups', 'import-expenses': '/account/data?view=import' };
      if (old && destination[old]) void this.router.navigateByUrl(destination[old], { replaceUrl: true });
    });
  }
}
