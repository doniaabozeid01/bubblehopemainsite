import { ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';
import { ApiService } from 'src/app/services/api.service';
import { BranchService } from 'src/app/services/branch.service';
import { LanguageService } from 'src/app/services/language.service';
import { SeoService } from 'src/app/services/seo.service';
import { WishlistCountService } from 'src/app/services/wishlist-count.service';
import { pickNewProducts, pinnedFirst } from './new-products.config';

const NEW_TAB_KEY = 'new';

export interface ProductGroup {
  key: string;
  name: string;
  nameAr: string;
  products: any[];
}

@Component({
  selector: 'app-products',
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.scss'],
})
export class ProductsComponent implements OnDestroy {
  products: any[] = [];
  groups: ProductGroup[] = [];
  cartId!: number;
  userId!: string;
  branchId!: number;
  showScrollButton = false;
  groupCategoryId = 1;
  loading = true;

  activeTab = 'all';
  /** Sidebar highlight while viewing all categories (scroll spy). */
  spyKey = 'all';
  searchQuery = '';
  searchPlaceholder = '';
  routeCategoryId: number | null = null;

  tabs: { key: string; label: string; labelAr: string; count?: number; isNew?: boolean }[] = [
    { key: 'all', label: 'All', labelAr: 'الكل' },
  ];
  filteredGroups: ProductGroup[] = [];
  /** Recently added products: first tab, and the first section of "All" (left out while searching to avoid duplicates). */
  private newGroup: ProductGroup | null = null;

  private branchSub?: Subscription;
  private destroyed = false;
  private routeSub?: Subscription;
  private querySub?: Subscription;
  private langSub?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private spyUnlockTimer?: ReturnType<typeof setTimeout>;
  /** Skip spy updates while smooth-scrolling from a tab click. */
  private suppressSpy = false;
  private readonly spyOffset = 145;
  private scrollRaf = 0;
  private cachedSpyOffset = this.spyOffset;
  private sectionTops: { key: string; top: number }[] = [];
  /** True while the pointer is over the sidebar, so the spy never scrolls it under the user. */
  private sidebarHovered = false;
  private readonly onScroll = () => {
    if (this.scrollRaf) return;
    this.scrollRaf = requestAnimationFrame(() => {
      this.scrollRaf = 0;
      const prevKey = this.spyKey;
      const prevShow = this.showScrollButton;
      this.showScrollButton = window.scrollY > 300;
      this.updateSpyFromScroll();
      if (prevKey !== this.spyKey || prevShow !== this.showScrollButton) {
        this.cdr.detectChanges();
      }
    });
  };

  /** Distance from the viewport top to where a section counts as "reached". */
  private getScrollOffset(): number {
    return this.cachedSpyOffset;
  }

  private measureScrollOffset(): void {
    const sticky = document.querySelector(
      '.menu-sidebar__sticky'
    ) as HTMLElement | null;
    // Mobile: the search + chips bar is sticky above the content.
    if (sticky && getComputedStyle(sticky).position === 'sticky') {
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      this.cachedSpyOffset = Math.ceil(top + sticky.offsetHeight + 12);
      return;
    }
    // Desktop: the sidebar sits beside the content, only the navbar covers the top.
    const sidebar = document.querySelector('.menu-sidebar') as HTMLElement | null;
    const top = sidebar ? parseFloat(getComputedStyle(sidebar).top) : NaN;
    this.cachedSpyOffset = Number.isFinite(top) ? Math.ceil(top + 12) : this.spyOffset;
  }

  constructor(
    private apiService: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private branchService: BranchService,
    private toastr: ToastrService,
    public languageService: LanguageService,
    private seoService: SeoService,
    private translate: TranslateService,
    private wishlistCountService: WishlistCountService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onResize, { passive: true });
      this.measureScrollOffset();
      this.cacheSectionTops();
    });

    this.updateSearchPlaceholder();
    this.langSub = this.translate.onLangChange.subscribe(() =>
      this.updateSearchPlaceholder()
    );

    this.seoService.updateTitleAndDescription(
      `Products | Bubble Hope`,
      `Bubble Hope - نكهة مميزة ومحبوبة في فرع حدائق الأهرام.`
    );

    const token = localStorage.getItem('token');

    if (token) {
      this.apiService.GetUserId().subscribe({
        next: (response) => {
          if (this.destroyed) return;
          this.userId = response.userId;
          this.bindBranchAndRoute();
        },
        error: () => {
          if (this.destroyed) return;
          this.bindBranchAndRoute();
        },
      });
    } else {
      this.bindBranchAndRoute();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.branchSub?.unsubscribe();
    this.routeSub?.unsubscribe();
    this.querySub?.unsubscribe();
    this.langSub?.unsubscribe();
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (this.spyUnlockTimer) clearTimeout(this.spyUnlockTimer);
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    if (this.scrollRaf) cancelAnimationFrame(this.scrollRaf);
  }

  onSidebarHover(hovered: boolean): void {
    this.sidebarHovered = hovered;
  }

  sidebarMoreAbove = false;
  sidebarMoreBelow = false;
  private sidebarScroller?: HTMLElement;
  private readonly onResize = () => {
    this.measureScrollOffset();
    this.cacheSectionTops();
    this.updateSidebarFade(true);
  };

  @ViewChild('sidebarScroller') set sidebarScrollerRef(ref: ElementRef<HTMLElement> | undefined) {
    this.sidebarScroller = ref?.nativeElement;
    if (this.sidebarScroller) requestAnimationFrame(() => this.updateSidebarFade(true));
  }

  /** Which edges of the (scrollbar-less) category list still hide items. */
  updateSidebarFade(detect = false): void {
    const el = this.sidebarScroller;
    const above = !!el && el.scrollTop > 4;
    const below = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    if (above === this.sidebarMoreAbove && below === this.sidebarMoreBelow) return;
    this.sidebarMoreAbove = above;
    this.sidebarMoreBelow = below;
    if (detect) this.cdr.detectChanges();
  }

  private updateSearchPlaceholder(): void {
    this.searchPlaceholder = this.translate.instant('Products.searchPlaceholder');
  }

  private bindBranchAndRoute(): void {
    // Deep link: /products?q=name or ?q=name1|name2 pre-fills the search box.
    this.querySub?.unsubscribe();
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      const q = params.get('q');
      if (q !== null && q !== this.searchQuery) {
        this.searchQuery = q;
        this.applyFilters();
      }
    });

    this.routeSub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.routeCategoryId = id ? Number(id) : null;
      if (this.branchId) {
        this.loadProducts(this.branchId);
      }
    });

    this.branchSub = this.branchService.currentBranch$.subscribe((branchId) => {
      if (branchId && branchId !== this.branchId) {
        this.branchId = branchId;
        this.loadProducts(branchId);
        return;
      }

      if (!branchId && !this.branchId) {
        this.loading = false;
      }
    });
  }

  get isRtl(): boolean {
    return document.documentElement.dir === 'rtl';
  }

  onSearchChange(value: string): void {
    this.searchQuery = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applyFilters(), 120);
  }

  setActiveTab(key: string): void {
    this.activeTab = key;
    this.spyKey = key;
    this.applyFilters();
    // Center after the active class paints; RTL scroll math needs the updated layout.
    requestAnimationFrame(() => {
      this.scrollSidebarTabIntoView(key);
      setTimeout(() => this.scrollSidebarTabIntoView(key), 40);
    });
    // Wait a tick so filtered sections render, then land under the sticky bar
    setTimeout(() => this.scrollToMenuTop(), 0);
  }

  isTabActive(key: string): boolean {
    if (this.activeTab === 'all') {
      return this.spyKey === key;
    }
    return this.activeTab === key;
  }

  trackByTab = (_: number, tab: { key: string }) => tab.key;
  trackByGroup = (_: number, group: ProductGroup) => group.key;
  trackByProduct = (_: number, item: any) => item.id ?? item.slug;

  tabLabel(tab: { key: string; label: string; labelAr: string }): string {
    return this.isRtl ? tab.labelAr || tab.label : tab.label;
  }

  groupTitle(group: ProductGroup): string {
    return this.isRtl ? group.nameAr || group.name : group.name;
  }

  productName(item: any): string {
    return this.isRtl ? item.name_ar || item.name : item.name;
  }

  currencyLabel(item: any): string {
    return this.isRtl ? item.currency_ar || item.currency : item.currency;
  }

  private rebuildTabs(): void {
    this.tabs = [
      ...(this.newGroup
        ? [
            {
              key: this.newGroup.key,
              label: 'New',
              labelAr: 'جديد',
              count: this.newGroup.products.length,
              isNew: true,
            },
          ]
        : []),
      {
        key: 'all',
        label: 'All',
        labelAr: 'الكل',
        count: this.groups.reduce((sum, g) => sum + g.products.length, 0),
      },
      ...this.groups.map((g) => ({
        key: g.key,
        label: g.name,
        labelAr: g.nameAr,
        count: g.products.length,
      })),
    ];
  }

  private applyFilters(): void {
    const q = this.searchQuery.trim().toLowerCase();
    // `a|b` matches any of the terms (used by deep links such as the Christmas hero CTA).
    const terms = q.split('|').map((t) => t.trim()).filter(Boolean);
    const source =
      this.activeTab === 'all'
        ? this.newGroup && !q
          ? [this.newGroup, ...this.groups]
          : this.groups
        : this.activeTab === NEW_TAB_KEY
          ? this.newGroup ? [this.newGroup] : []
          : this.groups.filter((g) => g.key === this.activeTab);

    this.filteredGroups = source
      .map((g) => ({
        ...g,
        products: !q
          ? g.products
          : g.products.filter((p) => {
              const name = String(p.name || '').toLowerCase();
              const nameAr = String(p.name_ar || '').toLowerCase();
              return terms.some((t) => name.includes(t) || nameAr.includes(t));
            }),
      }))
      .filter((g) => g.products.length > 0);

    if (this.activeTab !== 'all') {
      this.spyKey = this.activeTab;
    } else if (!this.filteredGroups.some((g) => g.key === this.spyKey)) {
      this.spyKey = 'all';
    }

    // Re-sync spy after DOM updates when showing all sections.
    if (this.activeTab === 'all') {
      setTimeout(() => {
        this.cacheSectionTops();
        this.updateSpyFromScroll();
      }, 0);
    }
  }

  private enrichProduct(p: any): any {
    p.isFavorite = !!(p?.isFavorite || p?.isFavourite);
    const n = Number(p?.newPrice ?? p?.oldPrice ?? 0);
    let badge: string | null = null;
    if (p.stock > 0) {
      if (p.discount > 0) badge = `-${p.discount}%`;
      else if (p.badge) badge = String(p.badge);
      else if (p.isBestSeller) badge = 'BESTSELLER';
    }
    p._price = Number.isFinite(n) ? n : 0;
    p._badge = badge;
    return p;
  }

  loadProducts(branchId: number): void {
    this.loading = true;
    this.apiService
      .GetAllProductsByCategoryId(Number(branchId), {
        userId: this.userId || undefined,
        groupCategoryId: this.groupCategoryId,
      })
      .subscribe({
        next: (res) => {
          this.normalizeProducts(res);
          this.loading = false;
        },
        error: () => {
          this.groups = [];
          this.products = [];
          this.filteredGroups = [];
          this.newGroup = null;
          this.rebuildTabs();
          this.loading = false;
        },
      });
  }

  private normalizeProducts(res: any): void {
    if (!Array.isArray(res) || res.length === 0) {
      this.groups = [];
      this.products = [];
      this.filteredGroups = [];
      this.newGroup = null;
      this.rebuildTabs();
      return;
    }

    const isGrouped =
      res[0]?.categoryName != null && Array.isArray(res[0]?.products);

    if (isGrouped) {
      this.groups = res.map((item: any, index: number) => {
        const name = item.categoryName || item.category?.name || `Category ${index + 1}`;
        const nameAr = item.categoryName_ar || item.category?.name_ar || name;
        const id = item.categoryId ?? item.category?.id ?? name;
        const products = pinnedFirst(
          (Array.isArray(item.products) ? item.products : []).map((p: any) => this.enrichProduct(p))
        );
        return {
          key: String(id),
          name,
          nameAr,
          products,
        };
      });
    } else {
      const buckets = new Map<string, ProductGroup>();
      for (const raw of res) {
        const p = this.enrichProduct(raw);
        const cat = p.category;
        const name = p.categoryName || cat?.name || 'Menu';
        const nameAr = p.categoryName_ar || p.categoryNameAr || cat?.name_ar || name;
        const id = p.categoryId ?? cat?.id ?? this.routeCategoryId ?? name;
        const key = String(id);
        const bucket = buckets.get(key);
        if (bucket) {
          bucket.products.push(p);
        } else {
          buckets.set(key, { key, name, nameAr, products: [p] });
        }
      }
      this.groups = Array.from(buckets.values()).map((g) => ({
        ...g,
        products: pinnedFirst(g.products),
      }));
    }

    this.products = this.groups.flatMap((g) => g.products);
    const fresh = this.routeCategoryId == null ? pickNewProducts(this.products) : [];
    this.newGroup = fresh.length
      ? { key: NEW_TAB_KEY, name: 'New arrivals', nameAr: 'وصل جديد', products: fresh }
      : null;
    this.rebuildTabs();

    if (this.routeCategoryId != null) {
      const match = this.groups.find((g) => g.key === String(this.routeCategoryId));
      this.activeTab = match ? match.key : 'all';
    } else if (
      this.activeTab !== 'all' &&
      !(this.activeTab === NEW_TAB_KEY && this.newGroup) &&
      !this.groups.some((g) => g.key === this.activeTab)
    ) {
      this.activeTab = 'all';
    }

    this.applyFilters();
  }

  scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private scrollToMenuTop(): void {
    const content = document.querySelector('.menu-content') as HTMLElement | null;
    if (!content) {
      this.scrollToTop();
      return;
    }
    const top =
      content.getBoundingClientRect().top + window.scrollY - this.getScrollOffset();
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  private scrollToCategory(key: string): void {
    const el = document.getElementById(`menu-section-${key}`);
    if (!el) return;

    this.suppressSpy = true;
    this.spyKey = key;
    this.scrollSidebarTabIntoView(key);

    const top =
      el.getBoundingClientRect().top + window.scrollY - this.getScrollOffset();
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });

    if (this.spyUnlockTimer) clearTimeout(this.spyUnlockTimer);
    this.spyUnlockTimer = setTimeout(() => {
      this.suppressSpy = false;
      this.updateSpyFromScroll();
    }, 700);
  }

  private cacheSectionTops(): void {
    this.sectionTops = Array.from(
      document.querySelectorAll<HTMLElement>('.menu-section[data-cat]')
    ).map((section) => ({
      key: section.dataset['cat'] || 'all',
      top: section.getBoundingClientRect().top + window.scrollY,
    }));
  }

  private updateSpyFromScroll(): void {
    if (this.suppressSpy || this.activeTab !== 'all') return;

    if (!this.sectionTops.length) {
      this.setSpyKey('all');
      return;
    }

    const line = window.scrollY + this.getScrollOffset();
    let current = 'all';
    for (const section of this.sectionTops) {
      if (section.top - line <= 8) current = section.key;
      else break;
    }

    this.setSpyKey(current);
  }

  private setSpyKey(key: string): void {
    if (this.spyKey === key) return;
    this.spyKey = key;
    if (!this.sidebarHovered) this.scrollSidebarTabIntoView(key);
  }

  /** Scroll only the tabs strip — never use scrollIntoView (it jumps the page). */
  private scrollSidebarTabIntoView(key: string): void {
    const btn = document.querySelector(
      `.menu-tab[data-key="${key}"]`
    ) as HTMLElement | null;
    const scroller = document.querySelector('.menu-tabs') as HTMLElement | null;
    if (!btn || !scroller) return;

    const horizontal = getComputedStyle(scroller).flexDirection !== 'column';

    if (horizontal) {
      // Visual delta works in both LTR and RTL (avoid clamping scrollLeft to 0 —
      // RTL engines often use negative scrollLeft).
      const btnRect = btn.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      const delta =
        btnRect.left +
        btnRect.width / 2 -
        (scrollerRect.left + scroller.clientWidth / 2);
      scroller.scrollBy({ left: delta, behavior: 'smooth' });
      return;
    }

    const sidebar = scroller.closest('.menu-sidebar__sticky') as HTMLElement | null;
    if (!sidebar) return;

    const btnRect = btn.getBoundingClientRect();
    const sidebarRect = sidebar.getBoundingClientRect();
    const top =
      sidebar.scrollTop +
      (btnRect.top - sidebarRect.top) -
      (sidebar.clientHeight - btnRect.height) / 2;
    sidebar.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  addToFavourite(item: any) {
    const token = localStorage.getItem('token');
    if (!token) {
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    this.apiService
      .addToFavourite({
        productId: item.id,
        userId: this.userId,
        branchId: this.branchId,
      })
      .subscribe({
        next: () => {
          this.toastr.success('Product Saved to your wishlist!');
          item.isFavorite = true;
          this.wishlistCountService.increment();
        },
      });
  }

  removeFromFavourite(item: any) {
    const token = localStorage.getItem('token');
    if (!token) {
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    this.apiService
      .removeFromFavourite(item.id, this.branchId, this.userId)
      .subscribe({
        next: () => {
          this.toastr.success('Product removed from your wishlist.');
          item.isFavorite = false;
          this.wishlistCountService.decrement();
        },
      });
  }

  gotodetails(product: any) {
    this.router.navigate(['productdetails/', product.slug], {
      queryParams: this.routeCategoryId ? { categoryId: this.routeCategoryId } : {},
    });
  }

  quickAdd(item: any, event: Event): void {
    event.stopPropagation();
    if (item.stock <= 0) return;
    this.gotodetails(item);
  }

  toggleFavourite(item: any, event: Event): void {
    event.stopPropagation();
    if (item.isFavorite) {
      this.removeFromFavourite(item);
    } else {
      this.addToFavourite(item);
    }
  }
}
