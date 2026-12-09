import { Component, ViewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { TranslatePipe } from '@ngx-translate/core';
import { Timestamp } from 'firebase/firestore';
import type { ActivityEntry } from '../../core/firebase/activity-service';
import { CalendarComponent } from '../../shared/components/calendar/calendar.component';
import { CheckboxComponent } from '../../shared/components/checkbox/checkbox.component';
import { ControlErrorsComponent } from '../../shared/components/control-errors/control-errors.component';
import { DropdownComponent } from '../../shared/components/dropdown/dropdown.component';
import { FieldComponent } from '../../shared/components/field/field.component';
import { InputComponent } from '../../shared/components/input/input.component';
import { NumberInputComponent } from '../../shared/components/input/number-input.component';
import { PasswordInputComponent } from '../../shared/components/input/password-input.component';
import { TextInputComponent } from '../../shared/components/input/text-input.component';
import { InviteQrCode } from '../../shared/components/invite-qr-code/invite-qr-code';
import { RadioGroupComponent } from '../../shared/components/radio-group/radio-group.component';
import { TextareaComponent } from '../../shared/components/textarea/textarea.component';
import { ToggleComponent } from '../../shared/components/toggle/toggle.component';
import { UiAccordion } from '../../shared/components/ui-accordion/ui-accordion';
import { UiActivityItem } from '../../shared/components/ui-activity-item/ui-activity-item';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import {
  UiAutocomplete,
  type UiAutocompleteSection,
} from '../../shared/components/ui-autocomplete/ui-autocomplete';
import { UiAvatarStack } from '../../shared/components/ui-avatar-stack/ui-avatar-stack';
import { UiBadge } from '../../shared/components/ui-badge/ui-badge';
import { UiBanner } from '../../shared/components/ui-banner/ui-banner';
import { UiButton, uiButtonVariants } from '../../shared/components/ui-button/ui-button';
import { UiCard } from '../../shared/components/ui-card/ui-card';
import { UiChip } from '../../shared/components/ui-chip/ui-chip';
import { UiDialog } from '../../shared/components/ui-dialog/ui-dialog';
import { UiDonutChart } from '../../shared/components/ui-donut-chart/ui-donut-chart';
import { UiEmptyState } from '../../shared/components/ui-empty-state/ui-empty-state';
import { UiGroupCard } from '../../shared/components/ui-group-card/ui-group-card';
import { UiListItem } from '../../shared/components/ui-list-item/ui-list-item';
import { UiMetricCard } from '../../shared/components/ui-metric-card/ui-metric-card';
import { UiPagination } from '../../shared/components/ui-pagination/ui-pagination';
import {
  type UiAppliedRange,
  UiPeriodRange,
} from '../../shared/components/ui-period-range/ui-period-range';
import { UiProgressBar } from '../../shared/components/ui-progress-bar/ui-progress-bar';
import { UiQuickAction } from '../../shared/components/ui-quick-action/ui-quick-action';
import { UiSection } from '../../shared/components/ui-section/ui-section';
import { UiSkeleton } from '../../shared/components/ui-skeleton/ui-skeleton';
import { UiStepper } from '../../shared/components/ui-stepper/ui-stepper';
import { UiTable } from '../../shared/components/ui-table/ui-table';
import { UiTabs } from '../../shared/components/ui-tabs/ui-tabs';
import { UiTooltip } from '../../shared/components/ui-tooltip/ui-tooltip';
import { t } from '../../shared/utils/i18n';
import { galleryAmount, galleryDate } from './gallery-format';

@Component({
  selector: 'app-gallery',
  imports: [
    LucideDynamicIcon,
    CalendarComponent,
    CheckboxComponent,
    ControlErrorsComponent,
    DropdownComponent,
    FieldComponent,
    InputComponent,
    NumberInputComponent,
    PasswordInputComponent,
    TextInputComponent,
    InviteQrCode,
    RadioGroupComponent,
    ReactiveFormsModule,
    TextareaComponent,
    ToggleComponent,
    UiAccordion,
    UiActivityItem,
    UiAlert,
    UiAutocomplete,
    UiAvatarStack,
    UiBadge,
    UiBanner,
    UiButton,
    UiCard,
    UiChip,
    UiDialog,
    UiDonutChart,
    UiEmptyState,
    UiGroupCard,
    UiListItem,
    UiMetricCard,
    UiPagination,
    UiProgressBar,
    UiQuickAction,
    UiSection,
    UiSkeleton,
    UiStepper,
    UiTable,
    UiTabs,
    UiPeriodRange,
    UiTooltip,
    TranslatePipe,
  ],
  templateUrl: './gallery.component.html',
})
export class GalleryComponent {
  readonly t = t;
  readonly activityExamples: readonly ActivityEntry[] = [
    {
      id: 'example-expense',
      actorId: 'me',
      action: 'expense_created',
      expenseId: 'repas',
      at: Timestamp.now(),
    },
    { id: 'example-settlement', actorId: 'me', action: 'settlement_recorded', at: Timestamp.now() },
  ];
  @ViewChild('searchDemo') searchDemo?: UiAutocomplete;
  readonly searchDemoStates = ['closed', 'focused', 'typing', 'empty', 'partial', 'all'] as const;
  searchDemoState: (typeof this.searchDemoStates)[number] | 'custom' = 'closed';
  searchDemoQuery = '';
  searchDemoLoading = false;
  showSearchDemo(state: (typeof this.searchDemoStates)[number], event: MouseEvent): void {
    event.stopPropagation();
    this.searchDemoState = state;
    this.searchDemoQuery = {
      closed: '',
      focused: '',
      typing: 'Te',
      empty: 'xyz',
      partial: 'Repas',
      all: 'Test',
    }[state];
    this.searchDemoLoading = state === 'typing';
    if (!this.searchDemo) return;
    this.searchDemo.query = this.searchDemoQuery;
    this.searchDemo.open.set(state !== 'closed' && state !== 'focused');
    if (state === 'focused')
      document.querySelector<HTMLInputElement>('#autocomplete-demo input')?.focus();
  }
  updateSearchDemo(query: string): void {
    this.searchDemoState = 'custom';
    this.searchDemoQuery = query;
    this.searchDemoLoading = false;
  }
  searchDemoSections(): readonly UiAutocompleteSection[] {
    const matches = (title: string): boolean =>
      title.toLocaleLowerCase().includes(this.searchDemoQuery.toLocaleLowerCase());
    return [
      {
        kind: 'expenses',
        title: t('navExpenses'),
        emptyLabel: t('noSearchExpenses'),
        options: [1, 2, 3, 4]
          .map((index) => ({
            id: `expense-${index}`,
            title: `Test ${index}`,
            detail: '50 % · 50 %',
            parts: [
              { label: 'Moi', percent: 50, amount: `${index * 5},00 $` },
              { label: 'Autre membre', percent: 50, amount: `${index * 5},00 $` },
            ],
            amount: `${index * 10},00 $`,
            impact: {
              label: 'À recevoir pour cette dépense',
              amount: `${index * 5},00 $`,
              positive: true,
            },
            icon: '◉',
          }))
          .concat([
            {
              id: 'expense-repas',
              title: 'Repas fictif',
              detail: '50 % · 50 %',
              parts: [
                { label: 'Moi', percent: 50, amount: '21,00 $' },
                { label: 'Autre membre', percent: 50, amount: '21,00 $' },
              ],
              amount: '42,00 $',
              impact: { label: 'À recevoir pour cette dépense', amount: '21,00 $', positive: true },
              icon: '◉',
            },
          ])
          .filter((option) => matches(option.title)),
      },
      {
        kind: 'groups',
        title: t('navGroups'),
        emptyLabel: t('noSearchGroups'),
        options: [1, 2, 3, 4]
          .map((index) => ({
            id: `group-${index}`,
            title: `Test ${index}`,
            detail: 'CAD',
            icon: '⌂',
          }))
          .filter((option) => matches(option.title)),
      },
      {
        kind: 'participants',
        title: t('searchParticipants'),
        emptyLabel: t('noSearchParticipants'),
        options: [1, 2, 3, 4]
          .map((index) => ({
            id: `member-${index}`,
            title: `Test ${index}`,
            detail: `Groupe ${index}`,
          }))
          .filter((option) => matches(option.title)),
      },
    ];
  }
  readonly buttonVariants = uiButtonVariants;
  readonly demoAmount = galleryAmount;
  readonly demoDate = galleryDate;
  activeTab = 'all';
  activePage = 1;
  periodRange: UiAppliedRange = { start: '2026-11-17', end: '2026-11-17', unit: 'days' };
  activeSplit = 'equal';
  quantity = 2;
  chipSelected = false;
  splitPercentage = 60;
  readonly textControl = new FormControl('Famille fictive');
  readonly numberControl = new FormControl<number | null>(42);
  readonly emailControl = new FormControl('incorrect', [Validators.email]);
  readonly phoneControl = new FormControl('555-0100');
  readonly passwordControl = new FormControl('exemple123');
  readonly searchControl = new FormControl('Restaurant');
  readonly urlControl = new FormControl('https://example.invalid');
  readonly dateControl = new FormControl('2026-11-17');
  readonly timeControl = new FormControl('12:30');
  readonly selectControl = new FormControl('cad');
  readonly textareaControl = new FormControl('Dépense fictive pour la démonstration.');
  readonly checkboxControl = new FormControl(true);
  readonly checkboxOffControl = new FormControl(false);
  readonly toggleControl = new FormControl(false);
  readonly radioControl = new FormControl('equal');
  readonly calendarControl = new FormControl('2026-11-17');
  readonly exampleDescription = new FormControl('Dîner entre amis');
  readonly exampleAmount = new FormControl<number | null>(86.4);
  readonly exampleCategory = new FormControl('restaurant');
  readonly disabledControl = new FormControl({ value: '', disabled: true });
  readonly examplePayer = new FormControl('Alex');
  readonly fieldDefaultControl = new FormControl('Ma dépense');
  readonly fieldFocusControl = new FormControl('Ma dépense');
  readonly fieldErrorControl = new FormControl('', [Validators.required]);
  readonly selectorCategory = new FormControl('restaurant');
  readonly selectorErrorCategory = new FormControl('', [Validators.required]);

  constructor() {
    this.emailControl.markAsTouched();
    this.fieldErrorControl.markAsTouched();
    this.selectorErrorCategory.markAsTouched();
  }
}
