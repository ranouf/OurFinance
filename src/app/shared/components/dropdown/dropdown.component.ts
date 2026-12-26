import { LucideDynamicIcon } from '@lucide/angular';
import { Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, booleanAttribute, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { UiIconBadge, type UiIconTone } from '../ui-icon-badge/ui-icon-badge';
import { UiGroupCard } from '../ui-group-card/ui-group-card';

export interface DropdownOption {
  readonly value: string;
  readonly label: string;
  readonly swatch?: string;
  readonly iconSrc?: string;
  readonly iconName?: 'house' | 'plane' | 'utensils' | 'shopping-cart' | 'tram-front' | 'graduation-cap' | 'heart-pulse' | 'ticket' | 'gift' | 'wrench' | 'map-pin';
  readonly tone?: UiIconTone;
  readonly flag?: string;
  readonly suffixIconSrc?: string;
  readonly disabled?: boolean;
  readonly detail?: string;
  readonly cardTitle?: string;
  readonly amount?: string;
  readonly amountTone?: 'positive' | 'negative' | 'neutral';
}

/** Écart entre le champ et sa liste, et marge gardée avec le bord utile de l'écran. */
const PANEL_GAP = 8;
const PANEL_MAX_HEIGHT = 400;
const PANEL_MIN_HEIGHT = 120;

interface DropdownPanel {
  readonly left: number;
  readonly width: number;
  /** Une seule des deux ancres est définie : `top` sous le champ, `bottom` au-dessus. */
  readonly top: number | null;
  readonly bottom: number | null;
  readonly maxHeight: number;
}

@Component({
  selector: 'app-dropdown',
  host: { class: 'block' },
  imports: [LucideDynamicIcon, UiIconBadge, UiGroupCard],
  templateUrl: './dropdown.component.html',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DropdownComponent), multi: true }],
})
export class DropdownComponent implements ControlValueAccessor, OnDestroy {
  @Input({ required: true }) controlId = '';
  @Input() options: readonly DropdownOption[] = [];
  @Input() placeholder = '';
  @Input() invalid = false;
  @Input() describedBy = '';
  @Input() label = '';
  readonly open = signal(false);
  readonly activeIndex = signal(0);
  @Input() value = '';
  @Output() readonly selectionChange = new EventEmitter<string>();
  @Input() disabled = false;
  @Input({ transform: booleanAttribute }) required = false;
  @Input() searchable = false;
  @Input() searchLabel = 'Search options';
  readonly searchTerm = signal('');
  readonly panel = signal<DropdownPanel>({ left: 0, width: 0, top: 0, bottom: null, maxHeight: PANEL_MAX_HEIGHT });
  private above = false;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  filteredOptions(): readonly DropdownOption[] {
    const term = this.searchTerm().trim().toLocaleLowerCase();
    return term ? this.options.filter(option => `${option.label} ${option.value}`.toLocaleLowerCase().includes(term)) : this.options;
  }
  selected(): DropdownOption | undefined { return this.options.find(option => option.value === this.value); }
  writeValue(value: string | null): void { this.value = value ?? ''; }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled = disabled; }

  toggle(): void {
    if (this.disabled) return;
    if (this.open()) this.close(); else this.show();
    this.onTouched();
  }

  choose(option: DropdownOption): void {
    if (option.disabled) return;
    this.value = option.value;
    this.onChange(option.value);
    this.selectionChange.emit(option.value);
    this.onTouched();
    this.close();
    this.searchTerm.set('');
    this.trigger()?.focus();
  }

  ngOnDestroy(): void { this.stopFollowing(); }

  private show(): void {
    this.searchTerm.set('');
    this.activeIndex.set(Math.max(0, this.options.findIndex(option => option.value === this.value)));
    this.place(true);
    this.open.set(true);
    document.addEventListener('scroll', this.follow, true);
    window.visualViewport?.addEventListener('resize', this.follow);
    this.revealActiveOption();
    // Au clavier et à la souris, la recherche reçoit la saisie ; au doigt, le clavier virtuel masquerait la liste.
    if (this.searchable && !window.matchMedia('(pointer: coarse)').matches) setTimeout(() => this.host.nativeElement.querySelector<HTMLInputElement>('[data-dropdown-panel] input')?.focus({ preventScroll: true }));
  }

  private close(): void {
    this.open.set(false);
    this.stopFollowing();
  }

  private stopFollowing(): void {
    document.removeEventListener('scroll', this.follow, true);
    window.visualViewport?.removeEventListener('resize', this.follow);
  }

  /** La liste suit son champ au défilement et se ferme quand il quitte l'écran, comme `UiPeriodRange`. */
  private readonly follow = (event: Event): void => {
    const panel = this.host.nativeElement.querySelector('[data-dropdown-panel]');
    if (event.target instanceof Node && panel?.contains(event.target)) return;
    const field = this.trigger()?.getBoundingClientRect();
    if (!field || field.bottom <= 0 || field.top >= document.documentElement.clientHeight) {
      if (!panel?.contains(document.activeElement)) { this.close(); return; }
    }
    this.place(false);
  };

  private trigger(): HTMLButtonElement | null { return this.host.nativeElement.querySelector<HTMLButtonElement>('[role="combobox"]'); }

  /**
   * Place la liste juste sous le champ, à la même largeur. Elle ne passe au-dessus que si la place manque
   * réellement en dessous ; ce choix est gardé pendant le défilement pour ne pas faire sauter la liste.
   */
  private place(chooseSide: boolean): void {
    const field = this.trigger()?.getBoundingClientRect();
    if (!field) return;
    const view = window.visualViewport;
    const pageHeight = document.documentElement.clientHeight;
    const viewTop = view?.offsetTop ?? 0;
    const viewBottom = Math.min(viewTop + (view?.height ?? pageHeight), this.bottomBarTop());
    const below = viewBottom - field.bottom - 2 * PANEL_GAP;
    const above = field.top - viewTop - 2 * PANEL_GAP;
    if (chooseSide) {
      const rowHeight = this.options.some(option => option.detail) ? 60 : 48;
      const wanted = this.options.length * rowHeight + (this.searchable ? 64 : 16);
      this.above = below < Math.min(wanted, 1.5 * PANEL_MIN_HEIGHT) && above > below;
    }
    this.panel.set({
      left: field.left,
      width: field.width,
      top: this.above ? null : field.bottom + PANEL_GAP,
      bottom: this.above ? pageHeight - field.top + PANEL_GAP : null,
      maxHeight: Math.max(PANEL_MIN_HEIGHT, Math.min(PANEL_MAX_HEIGHT, this.above ? above : below)),
    });
  }

  /** Haut de la barre de navigation mobile quand elle est fixée à l'écran : la liste s'arrête avant elle. */
  private bottomBarTop(): number {
    const bar = document.querySelector<HTMLElement>('[data-bottom-bar]');
    if (!bar || getComputedStyle(bar).position !== 'fixed') return Infinity;
    const bounds = bar.getBoundingClientRect();
    return bounds.height ? bounds.top : Infinity;
  }

  /** Garde l'option active visible dans une longue liste sans faire défiler la page. */
  private revealActiveOption(): void {
    setTimeout(() => {
      const list = this.host.nativeElement.querySelector<HTMLElement>('[role="listbox"]');
      const option = list?.querySelectorAll<HTMLElement>('[role="option"]')[this.activeIndex()];
      if (!list || !option) return;
      const listBounds = list.getBoundingClientRect();
      const bounds = option.getBoundingClientRect();
      if (bounds.top < listBounds.top) list.scrollTop -= listBounds.top - bounds.top;
      else if (bounds.bottom > listBounds.bottom) list.scrollTop += bounds.bottom - listBounds.bottom;
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    // Échap ferme la liste seule : sans cela, la fenêtre qui la contient se fermerait avec elle.
    if (event.key === 'Escape' && this.open()) { event.preventDefault(); event.stopPropagation(); }
    if (event.key === 'Escape' || event.key === 'Tab') { this.close(); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) { this.show(); return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      let index = this.activeIndex();
      const choices = this.filteredOptions();
      for (let count = 0; count < choices.length; count++) {
        index = (index + step + choices.length) % choices.length;
        if (!choices[index].disabled) { this.activeIndex.set(index); break; }
      }
      this.revealActiveOption();
    } else if ((event.key === 'Enter' || event.key === ' ') && this.open()) {
      event.preventDefault();
      const option = this.filteredOptions()[this.activeIndex()];
      if (option) this.choose(option);
    }
  }

  onSearch(event: Event): void { this.searchTerm.set((event.target as HTMLInputElement).value); this.activeIndex.set(0); }
  onSearchKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    // Entrée et les flèches servent d'abord à valider une saisie japonaise en cours.
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') { event.preventDefault(); this.close(); this.trigger()?.focus(); }
    else if (event.key === 'Enter' && !this.filteredOptions().length) event.preventDefault();
    // Les flèches et Entrée agissent sur la liste ; l'espace reste une lettre de la recherche.
    else if (event.key !== ' ') this.onKeydown(event);
  }

  @HostListener('document:click', ['$event'])
  closeOutside(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('window:resize')
  onResize(): void {
    const field = this.trigger();
    if (!this.open() || !field) return;
    // Écran tourné ou réduit : le champ revient en vue au lieu de laisser sa liste se fermer.
    const bounds = field.getBoundingClientRect();
    const viewBottom = Math.min(document.documentElement.clientHeight, this.bottomBarTop());
    if (bounds.top < 0 || bounds.bottom > viewBottom) field.scrollIntoView({ block: 'center', behavior: 'instant' });
    this.place(true);
  }

  /** Le bouton Retour du téléphone change de page : la liste ne doit pas rester ouverte par-dessus. */
  @HostListener('window:popstate')
  onBack(): void { if (this.open()) this.close(); }
}
