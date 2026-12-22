import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from 'src/app/services/api.service';
import { BranchService } from 'src/app/services/branch.service';
import { LanguageService } from 'src/app/services/language.service';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';
import { Observable, Subscription, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { CartCountService } from 'src/app/services/cart-count.service';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.scss']
})
export class CheckoutComponent implements OnInit, OnDestroy {
  trackByIndex = (index: number): number => index;


  readonly FulfillmentType = {
    Delivery: 1,
    Pickup: 2,
  } as const;

  orderForm!: FormGroup;
  loading = false;
  submitted = false;

  userId!: string;
  cartId!: number;

  cartItems: any[] = [];
  totalamount: number = 0;
  deliveryFee: number = 0;
  branchId: number | null = null;
  branches: any[] = [];

  addresses: any[] = [];
  paymentMethods: any[] = [];
  private branchSub?: Subscription;
  private destroyed = false;

  discountRatio = 0;
  discountError: string | null = null;
  applydiscount = false;

  /** The customer's current position, shared from the device (optional). */
  location: { latitude: number; longitude: number; accuracy: number } | null = null;
  locating = false;
  locationError = '';

  constructor(
    private fb: FormBuilder,
    private api: ApiService,
    private router: Router,
    public languageService: LanguageService,
    public branchService: BranchService,
    private toastr: ToastrService,
    private translate: TranslateService,
    private cartCountService: CartCountService
  ) { }

//   ngOnInit(): void {
//     this.orderForm = this.fb.group({
//       addressId: [null, Validators.required],
//       paymentMethodId: [null, Validators.required],
//       code: [''],
//       source: [1]
//     });

//     this.loadPaymentMethods();

//     this.api.GetUserId().subscribe(res => {
//       this.userId = res.userId;

//       this.loadAddresses();

// this.api.GetUserBranch(this.userId).subscribe(branch => {

//   this.getCartId(this.userId, branch.id);
// });
//     });
//   }


  // =============================
  // Cart
  // =============================

  ngOnInit(): void {
    this.orderForm = this.fb.group({
      fulfillmentType: [this.FulfillmentType.Delivery, Validators.required],
      addressId: [null, Validators.required],
      paymentMethodId: [null, Validators.required],
      code: [''],
      source: [1],
    });

    this.orderForm
      .get('fulfillmentType')
      ?.valueChanges.subscribe((type) => this.onFulfillmentTypeChange(type));

    this.onFulfillmentTypeChange(this.orderForm.get('fulfillmentType')?.value);

    this.loadPaymentMethods();
    this.loadBranches();

    this.api.GetUserId().subscribe(res => {
      if (this.destroyed) return;
      this.userId = res.userId;
      this.loadAddresses();


      const currentBranchId = this.branchService.getCurrentBranch();

      if (currentBranchId) {
        this.branchId = Number(currentBranchId);
        this.setDeliveryFeeByBranch(this.branchId);
        this.getCartId(this.userId, currentBranchId);
      } else {

        this.api.GetUserBranch(this.userId).subscribe(branch => {
          this.branchId = Number(branch.id);
          this.setDeliveryFeeByBranch(this.branchId);
          this.getCartId(this.userId, branch.id);
        });
      }

      this.branchSub = this.branchService.currentBranch$.subscribe((newBranchId) => {
        if (!newBranchId || !this.userId) return;
        if (newBranchId === this.branchId) return;

        this.branchId = newBranchId;
        this.setDeliveryFeeByBranch(newBranchId);
        this.getCartId(this.userId, newBranchId);
      });
    });
}

  ngOnDestroy(): void {
    this.destroyed = true;
    this.branchSub?.unsubscribe();
  }

  loadBranches() {
    this.api.getAllBranches().subscribe({
      next: (res: any[]) => {
        this.branches = res || [];
        this.setDeliveryFeeByBranch(this.branchId);
      },
      error: () => {
        this.deliveryFee = 0;
      }
    });
  }

  setDeliveryFeeByBranch(branchId: number | null) {
    const numericBranchId = Number(branchId);
    if (!numericBranchId || !this.branches?.length) {
      this.deliveryFee = 0;
      return;
    }

    const currentBranch = this.branches.find((b: any) => b.id === numericBranchId);
    this.deliveryFee = Number(currentBranch?.deliveryFee ?? 0);
  }




  getCartId(userId: string, branchId: number) {
    if (!this.cartCountService.hasCart(userId, branchId)) {
      this.cartId = 0 as any;
      this.cartItems = [];
      this.totalamount = 0;
      return;
    }

    this.api.GetCartByUserIdAndBranchId(userId, branchId).subscribe({
      next: (res) => {
        // console.log(res);
        this.cartId = res.id;
        this.cartItems = res.cartItems;
        this.totalamount = res.totalAmount;
        const count = (res.cartItems || []).reduce(
          (sum: number, it: any) => sum + Number(it?.quantity ?? 1),
          0
        );
        if (count > 0) this.cartCountService.noteCart(userId, branchId);
        else this.cartCountService.forgetCart(userId, branchId);
      },
      error: (err) => {
        if (err?.status === 404) this.cartCountService.forgetCart(userId, branchId);
        else console.error('Error loading cart', err);
        this.cartId = 0 as any;
        this.cartItems = [];
        this.totalamount = 0;
      }
    });
  }

  // get isSelfPickup(): boolean {
  //   return (
  //     Number(this.orderForm?.get('fulfillmentType')?.value) ===
  //     this.FulfillmentType.Pickup
  //   );
  // }

  get isSelfPickup(): boolean {
    return Number(this.orderForm.get('fulfillmentType')?.value) === this.FulfillmentType.Pickup;
  }

  get pickupBranchName(): string {
    const branch = this.branches.find((b: any) => b.id === Number(this.branchId));
    if (!branch) return '';
    return this.translate.currentLang === 'ar'
      ? branch.name_ar ?? branch.name
      : branch.name ?? branch.name_ar;
  }

  get currencyLabel(): string {
    const item = this.cartItems[0];
    if (!item) return '';
    return this.translate.currentLang === 'ar'
      ? item.currency_ar ?? item.currency
      : item.currency ?? item.currency_ar;
  }

  get effectiveDeliveryFee(): number {
    return this.isSelfPickup ? 0 : this.deliveryFee;
  }

  // onFulfillmentTypeChange(type: number): void {
  //   const addressCtrl = this.orderForm.get('addressId');
  //   if (!addressCtrl) return;

  //   if (Number(type) === this.FulfillmentType.Pickup) {
  //     addressCtrl.clearValidators();
  //     addressCtrl.setValue(null);
  //   } else {
  //     addressCtrl.setValidators(Validators.required);
  //     const defaultAddress =
  //       this.addresses.find((a) => a.isDefault)?.id ??
  //       this.addresses[0]?.id ??
  //       null;
  //     addressCtrl.setValue(defaultAddress);
  //   }

  //   addressCtrl.updateValueAndValidity();
  // }

  onFulfillmentTypeChange(type: number): void {
    const addressCtrl = this.orderForm.get('addressId')!;
    
    if (Number(type) === this.FulfillmentType.Pickup) {
      addressCtrl.clearValidators();
      addressCtrl.setValue(null);
    } else {
      addressCtrl.setValidators(Validators.required);
      if (!addressCtrl.value && this.addresses.length) {
        const defaultAddress = this.addresses.find(a => a.isDefault)?.id || this.addresses[0].id;
        addressCtrl.setValue(defaultAddress);
      }
    }
    addressCtrl.updateValueAndValidity();
  }

  // getFinalTotal() {
  //   return this.totalamount + this.effectiveDeliveryFee;
  // }


  getFinalTotal(): number {
    return this.totalamount + this.effectiveDeliveryFee;
  }

  // =============================
  // Addresses
  // =============================
  loadAddresses() {
    this.api.GetUserAddresses().subscribe({
      next: (res) => {
        this.addresses = res;
        if (!this.isSelfPickup) {
          this.orderForm.patchValue({
            addressId: this.addresses.find((a) => a.isDefault)?.id || null,
          });
        }
      },
      error: (err) => {
        console.error('Error loading addresses', err);
      },
    });
  }

  goToAddAddress() {
    this.router.navigate(['/profile'], {
      queryParams: { returnUrl: '/checkout' }
    });
  }

  // =============================
  // Payment
  // =============================
  loadPaymentMethods() {
    this.api.GetAllPaymentMethods().subscribe(res => {
      this.paymentMethods = res;
      this.orderForm.patchValue({
        paymentMethodId: this.paymentMethods.length > 0 ? this.paymentMethods[0].id : null
      });
    });
  }

  selectPaymentMethod(id: number): void {
    this.orderForm.patchValue({ paymentMethodId: id });
    this.orderForm.get('paymentMethodId')?.markAsTouched();
  }

  isPaymentSelected(id: number): boolean {
    return this.orderForm?.value?.paymentMethodId === id;
  }

  paymentMethodLabel(method: { name?: string; nameAr?: string; name_ar?: string }): string {
    const arabic = method?.nameAr || method?.name_ar || method?.name || '';
    const english = method?.name || arabic;
    return this.translate.currentLang === 'ar' ? arabic : english;
  }

  paymentMethodIcon(name: string): string {
    const label = (name || '').toLowerCase();
    if (label.includes('cash') || label.includes('نقد')) {
      return 'fa-solid fa-money-bill-wave';
    }
    if (
      (label.includes('card') || label.includes('بطاق')) &&
      (label.includes('delivery') || label.includes('توصيل'))
    ) {
      return 'fa-solid fa-truck';
    }
    if (
      label.includes('credit') ||
      label.includes('debit') ||
      label.includes('card') ||
      label.includes('بطاق')
    ) {
      return 'fa-solid fa-credit-card';
    }
    return 'fa-solid fa-wallet';
  }

  // =============================
  // Submit Order
  // =============================
  submitOrder(): void {
    this.submitted = true;

    if (this.orderForm.invalid) {
      this.orderForm.markAllAsTouched();
      return;
    }

    if (!this.cartItems || this.cartItems.length === 0) {
      const msg = this.translate.currentLang === 'ar'
        ? 'سلة المشتريات فارغة'
        : 'Your cart is empty';
      this.toastr.warning(msg);
      return;
    }

    if (!this.cartId || !this.branchId) {
      this.toastr.error(
        this.translate.currentLang === 'ar'
          ? 'تعذر تحميل السلة، من فضلك أعد تحميل الصفحة'
          : 'Could not load your cart, please refresh the page'
      );
      return;
    }

    this.loading = true;

    // The cart is per user + branch, so tell the server exactly which one to order.
    const request = {
      addressId: this.isSelfPickup ? null : this.orderForm.value.addressId,
      paymentMethodId: this.orderForm.value.paymentMethodId,
      code: this.orderForm.value.code,
      source: 1,
      fulfillmentType: this.orderForm.value.fulfillmentType,
      branchId: this.branchId,
      cartId: this.cartId,
      userId: this.userId,
      // Optional: exact spot shared from the device (home delivery only).
      // The backend does not read these yet; it is safe to send them meanwhile.
      ...(!this.isSelfPickup && this.location
        ? {
            latitude: this.location.latitude,
            longitude: this.location.longitude,
            locationAccuracy: this.location.accuracy,
          }
        : {}),
    };
    console.log('[checkout] CreateOrderPaymob request', request);


    // The server keeps its own "current branch" per account and looks the cart up with it.
    // If it differs from the branch picked on this device (e.g. fresh login), the order
    // fails with "Cart Not Found" even though the cart is on screen. Align them first.
    this.syncServerBranch(request.branchId!).pipe(
      switchMap(() => this.api.CreateOrderPaymob(request))
    ).subscribe({
      next: (res) => {
        console.log('[checkout] CreateOrderPaymob response', res);

        this.loading = false;

        // The server can answer 200 with success:false (e.g. outside delivery range).
        // That means NO order was created: tell the customer and keep the cart.
        if (res?.success === false) {
          const isAr = this.translate.currentLang === 'ar';
          this.toastr.error(
            (isAr ? res.messageAr : res.message) ||
            res.messageAr || res.message ||
            (isAr ? 'تعذر إنشاء الطلب' : 'Could not place the order')
          );
          return;
        }

        if (res?.checkoutUrl) {
          window.location.href = res.checkoutUrl;
          return;
        }

        const successMsg = this.translate.currentLang === 'ar'
          ? 'تم تسجيل الطلب بنجاح'
          : 'Order placed successfully';

        this.toastr.success(successMsg);

        // CreateOrderPaymob already empties the cart. Only reset the screen and the badge.
        this.cartItems = [];
        this.totalamount = 0;
        this.cartCountService.clear();
        this.router.navigate(['/allorders']);
      },
      error: (err) => {
        this.loading = false;
        // console.log(err);
        
        const isAr = this.translate.currentLang === 'ar';
        const body = err?.error;
        this.toastr.error(
          (isAr ? body?.messageAr : body?.message) ||
          body?.messageAr || body?.message ||
          (isAr ? 'حدث خطأ، حاول مرة أخرى' : 'Something went wrong')
        );
      }
    });
  }

  // =============================
  // Share current location
  // =============================

  /** Asks the browser for the customer's position and attaches it to the order. */
  shareLocation(): void {
    if (this.locating) return;
    this.locationError = '';

    if (!('geolocation' in navigator)) {
      this.locationError = this.translate.instant('delivery.locationUnsupported');
      return;
    }

    this.locating = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locating = false;
        this.location = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        };
      },
      (err) => {
        this.locating = false;
        const key =
          err.code === 1 ? 'delivery.locationDenied'
          : err.code === 3 ? 'delivery.locationTimeout'
          : 'delivery.locationUnavailable';
        this.locationError = this.translate.instant(key);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  clearLocation(): void {
    this.location = null;
    this.locationError = '';
  }

  /** Google Maps link for the shared position (lets the customer double-check it). */
  get locationMapUrl(): string {
    return this.location
      ? `https://www.google.com/maps?q=${this.location.latitude},${this.location.longitude}`
      : '';
  }

  /** Makes the account's saved branch on the server equal to `branchId`. Never blocks the order. */
  private syncServerBranch(branchId: number): Observable<unknown> {
    if (!this.userId) return of(null);
    return this.api.GetUserBranch(this.userId).pipe(
      switchMap((saved: any) =>
        Number(saved?.id) === Number(branchId)
          ? of(null)
          : this.api.switchBranch({ userId: this.userId, newBranchId: branchId })
      ),
      catchError((err) => {
        console.warn('[checkout] could not sync the account branch', err);
        return of(null);
      })
    );
  }

  // =============================
  // Discount
  // =============================
  checkDiscountCode() {
    const code = this.orderForm.get('code')?.value;
    if (!code) return;

    this.api.checkDiscountValidation({
      code,
      userId: this.userId
    }).subscribe({
      next: (res) => {
        // console.log(res);
        if (res?.success && !this.applydiscount) {
          this.discountRatio = res.discountValue;
          this.totalamount -= this.totalamount * (this.discountRatio / 100);
          this.applydiscount = true;
          this.toastr.success(
            this.translate.currentLang === 'ar'
              ? 'تم تطبيق الخصم'
              : 'Discount applied'
          );
        } else {
          this.discountError = res?.message || 'Invalid code';
        }
      },
      error: (err) => {
        // console.log(err);

        this.discountError = err.error?.message || 'Invalid code';
      }
    });
  }
}
