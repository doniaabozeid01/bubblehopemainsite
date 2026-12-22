import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { CarouselComponent, OwlOptions } from 'ngx-owl-carousel-o';
import { ApiService } from '../../../services/api.service';
import { BranchService } from '../../../services/branch.service';
import { LanguageService } from '../../../services/language.service';
import { Subscription } from 'rxjs';

export interface MaterialPillar {
  num: string;
  image: string;
  /** Up to 4 product shots from the category — shown as one collage body */
  images: string[];
  title: string;
  titleAr: string;
  desc: string;
  descAr: string;
  category: string;
  categoryAr: string;
  categoryId: number | null;
}

@Component({
  selector: 'app-materials-section',
  templateUrl: './materials-section.component.html',
  styleUrls: ['./materials-section.component.scss'],
})
export class MaterialsSectionComponent implements OnInit, AfterViewInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  @ViewChild('materialsCarousel') materialsCarousel?: CarouselComponent;

  /** Desktop shows every category as a card; phones keep the swipe carousel. */
  isDesktop = false;

  /** Strip that is currently open on desktop. */
  active = 0;
  private hoverTimer?: ReturnType<typeof setTimeout>;

  /** Small delay so the layout shift of one strip opening doesn't flip-flop the next. */
  hover(index: number): void {
    this.cancelHover();
    if (index === this.active) return;
    this.hoverTimer = setTimeout(() => {
      this.active = index;
      this.cdr.markForCheck();
    }, 70);
  }

  cancelHover(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.hoverTimer = undefined;
  }

  activate(index: number): void {
    this.cancelHover();
    this.active = index;
  }

  mobileOptions: OwlOptions = {
    loop: false,
    center: true,
    dots: true,
    nav: false,
    margin: 14,
    mouseDrag: true,
    touchDrag: true,
    pullDrag: true,
    rtl: false,
    items: 1,
    stagePadding: 18,
    smartSpeed: 550,
  };

  /** Preferred display order when the API returns these names. */
  private readonly categoryOrder = [
    'Milk Tea',
    'Matcha Classic',
    'Our Signature',
    'Mojito',
    'Ice Tea',
    'Hot Coffee',
    'Iced Coffee',
    'Frappe&Smothie',
    'Soft Drinks',
    'seasonal drinks',
  ];

  /** Keep the home section short — only the first 5 categories. */
  private readonly maxPillars = 5;
  /** How many drink shots to cluster per category collage (mobile carousel). */
  private readonly maxImagesPerPillar = 3;

  pillars: MaterialPillar[] = this.buildFallbackPillars();

  private mediaQuery?: MediaQueryList;
  private mediaListener?: (e: MediaQueryListEvent) => void;
  private langSub?: { unsubscribe: () => void };
  private branchSub?: Subscription;
  private loadedBranchId = 0;

  constructor(
    public languageService: LanguageService,
    private api: ApiService,
    private branchService: BranchService,
    private cdr: ChangeDetectorRef
  ) {}

  get isAr(): boolean {
    return document.documentElement.dir === 'rtl';
  }

  pillarTitle(p: MaterialPillar): string {
    return this.isAr ? p.titleAr || p.title : p.title || p.titleAr;
  }

  pillarDesc(p: MaterialPillar): string {
    return this.isAr ? p.descAr || p.desc : p.desc || p.descAr;
  }

  pillarCategory(p: MaterialPillar): string {
    return this.isAr ? p.categoryAr || p.category : p.category || p.categoryAr;
  }

  ngOnInit(): void {
    this.syncMobileRtl();
    this.langSub = this.languageService.languageChanged$.subscribe(() => {
      this.syncMobileRtl();
      this.cdr.markForCheck();
    });

    this.branchSub = this.branchService.currentBranch$.subscribe((id) => {
      const next = Number(id) || Number(this.branchService.getCurrentBranch()) || 2;
      if (!next || next === this.loadedBranchId) return;
      this.loadedBranchId = next;
      this.loadPillars(next);
    });
  }

  ngAfterViewInit(): void {
    this.mediaQuery = window.matchMedia('(min-width: 1024px)');
    this.isDesktop = this.mediaQuery.matches;
    this.mediaListener = (e: MediaQueryListEvent) => {
      this.isDesktop = e.matches;
      this.cdr.detectChanges();
    };
    this.mediaQuery.addEventListener('change', this.mediaListener);
    this.cdr.detectChanges();
  }

  ngOnDestroy(): void {
    if (this.mediaQuery && this.mediaListener) {
      this.mediaQuery.removeEventListener('change', this.mediaListener);
    }
    this.cancelHover();
    this.langSub?.unsubscribe();
    this.branchSub?.unsubscribe();
  }

  private syncMobileRtl(): void {
    this.mobileOptions = {
      ...this.mobileOptions,
      rtl: this.isAr,
    };
  }

  private loadPillars(branchId: number): void {
    this.api.GetAllProducts(branchId).subscribe({
      next: (res) => {
        const next = this.pickAcrossCategories(res);
        if (next.length >= 1) {
          this.pillars = next;
          this.cdr.markForCheck();
        }
      },
      error: () => {
        this.pillars = this.buildFallbackPillars();
        this.cdr.markForCheck();
      },
    });
  }

  private pickAcrossCategories(payload: any): MaterialPillar[] {
    const groups = Array.isArray(payload) ? payload : [];
    const byName = new Map<string, any>();
    for (const g of groups) {
      const key = String(g?.categoryName || '').trim().toLowerCase();
      if (key) byName.set(key, g);
    }

    const ordered: any[] = [];
    const seen = new Set<string>();

    for (const name of this.categoryOrder) {
      const g = byName.get(name.toLowerCase());
      if (g) {
        ordered.push(g);
        seen.add(name.toLowerCase());
      }
    }

    for (const g of groups) {
      const key = String(g?.categoryName || '').trim().toLowerCase();
      if (key && !seen.has(key)) ordered.push(g);
    }

    const picked: MaterialPillar[] = [];
    let index = 1;

    for (const group of ordered) {
      if (picked.length >= this.maxPillars) break;

      const catName = group?.categoryName || 'Category';
      const products = (Array.isArray(group?.products) ? group.products : []).filter(
        (p: any) => !!p?.imagePath
      );
      if (!products.length) continue;

      const images = this.uniqueImages(
        products.map((p: any) => p.imagePath),
        this.maxImagesPerPillar
      );
      const product = products[0];

      picked.push({
        num: String(index).padStart(2, '0'),
        image: images[0],
        images,
        title: product.name || catName,
        titleAr: product.name_ar || product.name || catName,
        desc:
          this.cleanDesc(product.ingredients) ||
          `A signature pick from our ${catName} menu.`,
        descAr:
          this.cleanDesc(product.ingredients_ar) ||
          `اختيار مميز من قائمة ${group?.categoryName_ar || catName}.`,
        category: catName,
        categoryAr: group?.categoryName_ar || catName,
        categoryId: Number(group?.categoryId ?? product?.categoryId ?? product?.category?.id) || null,
      });
      index += 1;
    }

    this.topUpCollages(picked, groups);
    return picked;
  }

  /**
   * A category with fewer than `maxImagesPerPillar` drinks (e.g. Milk Tea has only two)
   * would show a thinner collage than the rest. Fill the gap with other menu drinks,
   * preferring ones not already shown in any collage.
   */
  private topUpCollages(pillars: MaterialPillar[], groups: any[]): void {
    const pool: string[] = [];
    for (const g of groups) {
      for (const p of Array.isArray(g?.products) ? g.products : []) {
        const path = String(p?.imagePath || '').trim();
        if (path && !pool.includes(path)) pool.push(path);
      }
    }

    const shown = new Set(pillars.flatMap((p) => p.images));

    for (const pillar of pillars) {
      if (pillar.images.length >= this.maxImagesPerPillar) continue;
      const own = new Set(pillar.images);
      const candidates = [
        ...pool.filter((path) => !shown.has(path)),
        ...pool.filter((path) => shown.has(path) && !own.has(path)),
      ];
      for (const path of candidates) {
        if (pillar.images.length >= this.maxImagesPerPillar) break;
        if (own.has(path)) continue;
        own.add(path);
        shown.add(path);
        pillar.images.push(path);
      }
    }
  }

  private uniqueImages(paths: string[], limit: number): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const path of paths) {
      const key = String(path || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(key);
      if (out.length >= limit) break;
    }
    return out;
  }

  private cleanDesc(value?: string): string {
    if (!value) return '';
    return String(value).replace(/\s+/g, ' ').replace(/\.\.+/g, '.').trim();
  }

  private buildFallbackPillars(): MaterialPillar[] {
    const withImages = (
      base: Omit<MaterialPillar, 'images'>,
      extras: string[] = []
    ): MaterialPillar => ({
      ...base,
      images: this.uniqueImages([base.image, ...extras], this.maxImagesPerPillar),
    });

    return [
      withImages(
        {
          num: '01',
          image:
            'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444609/categories/z1g1g18lmcbqeffqduzv.png',
          title: 'Brown Sugar Milk Tea Boba',
          titleAr: 'براون شوجر ميلك تي بوبا',
          desc: 'Creamy black tea with fresh brown sugar boba.',
          descAr: 'شاي أسود كريمي مع حبوب براون شوجر فريش.',
          category: 'Milk Tea',
          categoryAr: 'ميلك تي',
          categoryId: 8,
        },
        [
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445418/categories/spsn4omownb5l1atmtwj.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445009/categories/pbwyere0xxw9agj99s9k.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444895/categories/a6yylqur6ifgnlx9mp02.png',
        ]
      ),
      withImages(
        {
          num: '02',
          image:
            'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445009/categories/pbwyere0xxw9agj99s9k.png',
          title: 'Matcha Mango Boba',
          titleAr: 'ماتشا مانجو بوبا',
          desc: 'Earthy matcha layered with bright mango and chewy pearls.',
          descAr: 'ماتشا غني مع مانجو منعشة ولآلئ مطاطية.',
          category: 'Matcha Classic',
          categoryAr: 'ماتشا كلاسيك',
          categoryId: 4,
        },
        [
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444609/categories/z1g1g18lmcbqeffqduzv.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444875/categories/tnnt8qxl1ok02yq2gynl.png',
        ]
      ),
      withImages(
        {
          num: '03',
          image:
            'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445418/categories/spsn4omownb5l1atmtwj.png',
          title: 'Chocolate Lava Boba',
          titleAr: 'شوكولاتة لافا بوبا',
          desc: 'Rich chocolate milk tea with melting chocolate notes.',
          descAr: 'ميلك تي بالشوكولاتة الغنية مع لمسة شوكولاتة سايحة.',
          category: 'Our Signature',
          categoryAr: 'توقيعنا',
          categoryId: 2,
        },
        [
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444609/categories/z1g1g18lmcbqeffqduzv.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445309/categories/hwggjyyy3azfxtfg1b5x.png',
        ]
      ),
      withImages(
        {
          num: '04',
          image:
            'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444895/categories/a6yylqur6ifgnlx9mp02.png',
          title: 'Mix Berries Mojito',
          titleAr: 'مكس بيريز موهيتو',
          desc: 'A refreshing berries mojito made for sunny sips.',
          descAr: 'موهيتو توت منعش مثالي لأي وقت.',
          category: 'Mojito',
          categoryAr: 'موهيتو',
          categoryId: 5,
        },
        [
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444875/categories/tnnt8qxl1ok02yq2gynl.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772445009/categories/pbwyere0xxw9agj99s9k.png',
        ]
      ),
      withImages(
        {
          num: '05',
          image:
            'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444875/categories/tnnt8qxl1ok02yq2gynl.png',
          title: 'Peach Black Tea',
          titleAr: 'شاي أسود بالخوخ',
          desc: 'Iced black tea with ripe peach flavor.',
          descAr: 'آيس تي أسود بنكهة الخوخ الناضج.',
          category: 'Ice Tea',
          categoryAr: 'آيس تي',
          categoryId: 3,
        },
        [
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444895/categories/a6yylqur6ifgnlx9mp02.png',
          'https://res.cloudinary.com/dvo2qoi4s/image/upload/v1772444609/categories/z1g1g18lmcbqeffqduzv.png',
        ]
      ),
    ];
  }
}
