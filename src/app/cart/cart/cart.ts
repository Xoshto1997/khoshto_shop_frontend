  import { Component, DestroyRef, inject, isDevMode, OnInit, signal, computed } from '@angular/core';
  import { CommonModule } from '@angular/common';
  import { RouterModule, Router } from '@angular/router';
  import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
  import { firstValueFrom } from 'rxjs';
  import { HttpErrorResponse } from '@angular/common/http';

  import { CartService } from '../../core/services/cart-service';
  import { CurrencyService } from '../../core/services/currency-service';
  import { AuthService } from '../../core/services/auth';
  import { OrderService } from '../../core/services/order-service';
  import { DirectOrderRequest, OrderItemRequest, PaymentMethod } from '../../models/order.model';
  import { CartItem } from '../../models/cart.model';
  import { ToastService } from '../../core/services/toast';
  import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

  type CheckoutPaymentOption = PaymentMethod | 'MESSENGER';

  @Component({
    selector: 'app-cart',
    imports: [CommonModule, RouterModule, ReactiveFormsModule],
    templateUrl: './cart.html'
  })
  export class Cart implements OnInit {
    private static readonly ORDER_COOLDOWN_SECONDS = 300;
    private static readonly ORDER_COOLDOWN_STORAGE_PREFIX = 'checkout-order-cooldown:';
    private readonly destroyRef = inject(DestroyRef);
    public readonly cartService = inject(CartService);
    public readonly currencyService = inject(CurrencyService);
    private readonly orderService = inject(OrderService);
    private readonly authService = inject(AuthService);
    private readonly router = inject(Router);
    private readonly formBuilder = inject(FormBuilder);
    private readonly toastService = inject(ToastService);

    public isLoading = signal<boolean>(false);
    public remainingSeconds = signal<number>(0);
    public cooldownMessage = signal<string | null>(null);

    public readonly isLoggedIn = computed(() => Boolean(this.authService.currentUserEmail()?.trim()));
    private cooldownTimer: ReturnType<typeof setInterval> | undefined;

    public readonly checkoutForm = this.formBuilder.nonNullable.group({
      customerName: ['', Validators.required],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9\s()-]{6,18}[0-9]$/)]],
      city: ['', Validators.required],
      address: ['', Validators.required],
      notes: [''],
      paymentMethod: this.formBuilder.nonNullable.control<CheckoutPaymentOption>('BANK_TRANSFER', Validators.required),
      userEmail: [this.authService.currentUserEmail() ?? '', [Validators.email]],
    });

    ngOnInit(): void {
      const email = this.authService.currentUserEmail()?.trim();
      if (email) {
        this.checkoutForm.controls.userEmail.setValue(email);
      } else {
        this.checkoutForm.controls.paymentMethod.setValue('BANK_TRANSFER');
      }

      if (!this.authService.isAdmin()) {
        this.refreshCooldown();
      }
      this.destroyRef.onDestroy(() => {
        if (this.cooldownTimer) clearInterval(this.cooldownTimer);
      });
    }

    public formatCooldown(seconds: number): string {
      const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
      const remainingSeconds = (seconds % 60).toString().padStart(2, '0');
      return `${minutes}:${remainingSeconds}`;
    }

    private getCooldownStorageKey(): string {
      const email = this.authService.currentUserEmail()?.trim().toLowerCase();
      return `${Cart.ORDER_COOLDOWN_STORAGE_PREFIX}${email || 'guest'}`;
    }

    private refreshCooldown(): void {
      const storageKey = this.getCooldownStorageKey();
      const cooldownEnd = Number(localStorage.getItem(storageKey));
      const secondsRemaining = Number.isFinite(cooldownEnd)
        ? Math.ceil((cooldownEnd - Date.now()) / 1000)
        : 0;

      if (secondsRemaining <= 0) {
        localStorage.removeItem(storageKey);
        this.remainingSeconds.set(0);
        this.cooldownMessage.set(null);
        if (this.cooldownTimer) {
          clearInterval(this.cooldownTimer);
          this.cooldownTimer = undefined;
        }
        return;
      }

      this.remainingSeconds.set(secondsRemaining);
      if (!this.cooldownMessage()) {
        this.cooldownMessage.set('შემდეგი შეკვეთის გაგზავნა შესაძლებელია');
      }
      if (!this.cooldownTimer) {
        this.cooldownTimer = setInterval(() => this.refreshCooldown(), 1000);
      }
    }

    private startCooldown(seconds: number, message?: string): void {
      const cooldownEnd = Date.now() + seconds * 1000;
      if (seconds <= 0) {
        localStorage.removeItem(this.getCooldownStorageKey());
        this.remainingSeconds.set(0);
        this.cooldownMessage.set(null);
        if (this.cooldownTimer) {
          clearInterval(this.cooldownTimer);
          this.cooldownTimer = undefined;
        }
        return;
      }

      localStorage.setItem(this.getCooldownStorageKey(), String(cooldownEnd));
      this.cooldownMessage.set(message?.trim() || 'შემდეგი შეკვეთის გაგზავნა შესაძლებელია');
      this.refreshCooldown();
    }

    private buildColorVariant(item: CartItem): { colorName?: string; hexCode?: string } | undefined {
      const colorName = this.getItemColorName(item) ?? undefined;
      const hexCode = this.getItemColorHexCode(item) ?? undefined;
      if (!colorName && !hexCode) return undefined;
      return { colorName, hexCode };
    }

    public increaseQuantity(item: CartItem): void {
      const productId = this.getItemProductId(item);
      if (!productId) return;

      this.cartService.updateQuantity(productId, item.quantity + 1, this.buildColorVariant(item))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          error: (err) => console.error('რაოდენობის გაზრდა ჩავარდა:', err)
        });
    }

    public decreaseQuantity(item: CartItem): void {
      const productId = this.getItemProductId(item);
      if (!productId) return;

      if (item.quantity > 1) {
        this.cartService.updateQuantity(productId, item.quantity - 1, this.buildColorVariant(item))
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            error: (err) => console.error('რაოდენობის შემცირება ჩავარდა:', err)
          });
      } else {
        this.removeItem(item);
      }
    }

    public removeItem(item: CartItem): void {
      const productId = this.getItemProductId(item);
      if (!productId) return;

      this.cartService.removeFromCart(productId, this.buildColorVariant(item))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          error: (err) => console.error('წაშლა ჩავარდა:', err)
        });
    }

    public getItemProductId(item: CartItem): number | undefined {
      return item.product?.id ?? item.productId;
    }

    public getItemTrackKey(item: CartItem, index: number): string | number {
      return item.id ?? item.cartItemId ??
        `${this.getItemProductId(item) ?? 'unknown'}:${this.getItemColorName(item) ?? ''}:${this.getItemColorHexCode(item) ?? ''}:${index}`;
    }

    public getItemProductName(item: CartItem): string {
      return item.product?.productName ?? item.productName ?? '3D ნივთი';
    }

    public getItemPrice(item: CartItem): number {
      return item.product?.price ?? item.price ?? 0;
    }

    public getItemImage(item: CartItem): string | null {
      const selectedColorName = this.getItemColorName(item);
      const selectedVariantImage = item.product?.colorVariants?.find(
        (variant) => variant.colorName === selectedColorName,
      )?.imageUrl;

      return item.selectedColorImageUrl
        ?? item.selectedColor?.imageUrl
        ?? selectedVariantImage
        ?? item.imageUrl
        ?? item.coverImage
        ?? item.product?.coverImage
        ?? item.product?.carouselImages?.[0]
        ?? item.product?.colorVariants?.[0]?.imageUrl
        ?? null;
    }

    public getItemColorName(item: CartItem): string | null {
      return item.selectedColorName
        ?? item.selectedColor?.name
        ?? item.selectedColor?.colorName
        ?? item.colorName
        ?? (item.product?.colorVariants?.length === 1
          ? item.product.colorVariants[0].colorName
          : null)
        ?? null;
    }

    public getItemColorHexCode(item: CartItem): string | null {
      return item.selectedColor?.hexCode
        ?? item.selectedColorHexCode
        ?? item.hexCode
        ?? item.colorHexCode
        ?? (item.product?.colorVariants?.length === 1
          ? item.product.colorVariants[0].hexCode
          : null)
        ?? null;
    }

    public getItemSelectedColorImageUrl(item: CartItem): string | null {
      const selectedColorName = this.getItemColorName(item);
      return item.selectedColorImageUrl
        ?? item.selectedColor?.imageUrl
        ?? item.product?.colorVariants?.find((variant) => variant.colorName === selectedColorName)?.imageUrl
        ?? null;
    }

    public async onCheckout(): Promise<void> {
      if (this.remainingSeconds() > 0) {
        return;
      }

      const authEmail = this.authService.currentUserEmail()?.trim() ?? '';
      const isGuestOrder = !authEmail;
      const formValue = this.checkoutForm.getRawValue();

      const effectivePaymentOption: CheckoutPaymentOption = isGuestOrder
        ? 'BANK_TRANSFER'
        : formValue.paymentMethod;

      const hasRequiredCustomerDetails = [
        formValue.customerName,
        formValue.phoneNumber,
        formValue.city,
        formValue.address
      ].every((value) => value.trim().length > 0);

      const hasSelectedPaymentMethod = ['BANK_TRANSFER', 'CASH_ON_DELIVERY', 'MESSENGER']
        .includes(effectivePaymentOption);

      if (this.checkoutForm.invalid || !hasRequiredCustomerDetails || !hasSelectedPaymentMethod) {
        this.checkoutForm.markAllAsTouched();
        this.toastService.show('გთხოვთ შეავსოთ ყველა სავალდებულო ველი (მათ შორის ტელეფონის ნომერი).', 'info');
        return;
      }

      if (!isGuestOrder && effectivePaymentOption === 'MESSENGER') {
        window.open('https://m.me/61587657993668', '_blank', 'noopener,noreferrer');
        return;
      }

      const currentCart = this.cartService.cart();

      if (!currentCart || !currentCart.items || currentCart.items.length === 0) {
        this.toastService.show('კალათა ცარიელია!', 'info');
        return;
      }

      const orderItems: OrderItemRequest[] = currentCart.items.map((item: CartItem) => {
        const productId = this.getItemProductId(item);
        const colorName = this.getItemColorName(item);
        const hexCode = this.getItemColorHexCode(item);
        const selectedColorImageUrl = this.getItemSelectedColorImageUrl(item);
        const rawPrice = this.getItemPrice(item);
        return {
          productId: typeof productId === 'number' && Number.isSafeInteger(productId) && productId > 0
            ? productId
            : null,
          productName: this.getItemProductName(item),
          quantity: item.quantity,
          price: rawPrice > 0 ? rawPrice : Number.NaN,
          ...(colorName ? { colorName, selectedColorName: colorName } : {}),
          ...(hexCode ? { hexCode, selectedColorHexCode: hexCode } : {}),
          ...(selectedColorImageUrl ? { selectedColorImageUrl } : {}),
        };
      });

      const hasValidItems = orderItems.length > 0 && orderItems.every((item) =>
        typeof item.productName === 'string' &&
        item.productName.trim().length > 0 &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1 &&
        Number.isFinite(item.price) &&
        item.price > 0
      );

      if (!hasValidItems) {
        this.toastService.show('გთხოვთ შეამოწმოთ კალათის პროდუქტები.', 'danger');
        return;
      }

      const paymentMethod: PaymentMethod = isGuestOrder
        ? 'BANK_TRANSFER'
        : (effectivePaymentOption === 'CASH_ON_DELIVERY' ? 'CASH_ON_DELIVERY' : 'BANK_TRANSFER');

      const normalizedEmail = authEmail || formValue.userEmail?.trim() || 'guest@3dstudio.ge';

      const checkoutData: DirectOrderRequest = {
        userEmail: normalizedEmail,
        customerName: formValue.customerName.trim(),
        phoneNumber: formValue.phoneNumber.trim(),
        city: formValue.city.trim(),
        address: formValue.address.trim(),
        notes: formValue.notes?.trim() || '',
        companyName: null,
        taxId: null,
        companyAddress: null,
        paymentMethod,
        items: orderItems
      };

      try {
        this.isLoading.set(true);

        const createdOrder = await firstValueFrom<{ id: number }>(
          this.orderService.createDirectOrder(checkoutData)
        );

        if (!this.authService.isAdmin()) {
          this.startCooldown(Cart.ORDER_COOLDOWN_SECONDS);
        }
        this.cartService.clearCart();
        this.toastService.show('შეკვეთა გაფორმდა! დანიშნულებაში მიუთითეთ Order #' + createdOrder.id, 'success');

        this.router.navigate(['/order-success'], {
          queryParams: {
            orderId: createdOrder.id,
            method: paymentMethod,
            phone: checkoutData.phoneNumber
          }
        });

      } catch (error) {
        if (isDevMode()) {
          console.error('Order creation failed. Failed request payload:', checkoutData, error);
        }
        if (this.getErrorStatus(error) === 429) {
          this.startCooldown(this.getCooldownSeconds(error), this.getBackendOrderMessage(error) ?? undefined);
        }
        this.toastService.show(this.getOrderErrorMessage(error), 'danger');
      } finally {
        this.isLoading.set(false);
      }
    }

    private getErrorStatus(error: unknown): number | undefined {
      if (error instanceof HttpErrorResponse) return error.status;
      const errorRecord = this.asRecord(error);
      const response = this.asRecord(errorRecord?.['response']);
      const status = errorRecord?.['status'] ?? response?.['status'];
      return typeof status === 'number' ? status : undefined;
    }

    private getCooldownSeconds(error: unknown): number {
      const errorRecord = this.asRecord(error);
      const response = this.asRecord(errorRecord?.['response']);
      const responseData = this.asRecord(response?.['data']);
      const errorBody = this.asRecord(errorRecord?.['error']);
      const retryAfterSeconds = responseData?.['retryAfterSeconds']
        ?? errorRecord?.['retryAfterSeconds']
        ?? errorBody?.['retryAfterSeconds'];

      if (typeof retryAfterSeconds === 'number' && Number.isSafeInteger(retryAfterSeconds) && retryAfterSeconds >= 0) {
        return retryAfterSeconds;
      }
      if (typeof retryAfterSeconds === 'string' && /^\d+$/.test(retryAfterSeconds.trim())) {
        const parsedSeconds = Number(retryAfterSeconds);
        if (Number.isSafeInteger(parsedSeconds)) return parsedSeconds;
      }

      const retryAfterHeader = error instanceof HttpErrorResponse
        ? error.headers.get('Retry-After')
        : this.getRetryAfterHeader(response?.['headers']);
      if (retryAfterHeader && /^\s*\d+\s*$/.test(retryAfterHeader)) {
        const parsedSeconds = Number(retryAfterHeader.trim());
        if (Number.isSafeInteger(parsedSeconds)) return parsedSeconds;
      }

      return Cart.ORDER_COOLDOWN_SECONDS;
    }

    private getRetryAfterHeader(headers: unknown): string | null {
      if (typeof headers !== 'object' || headers === null || !('get' in headers)) return null;
      const get = headers.get;
      if (typeof get !== 'function') return null;
      const value = get.call(headers, 'Retry-After');
      return typeof value === 'string' ? value : null;
    }

    private getBackendOrderMessage(error: unknown): string | null {
      const errorRecord = this.asRecord(error);
      const response = this.asRecord(errorRecord?.['response']);
      const responseData = response?.['data'];
      const errorBodyValue = errorRecord?.['error'];
      for (const value of [responseData, errorBodyValue]) {
        if (typeof value === 'string' && value.trim()) return value;
        const body = this.asRecord(value);
        if (!body) continue;
        for (const key of ['message', 'error', 'detail']) {
          const message = body[key];
          if (typeof message === 'string' && message.trim()) return message;
        }
      }
      return null;
    }

    private asRecord(value: unknown): Record<string, unknown> | null {
      return typeof value === 'object' && value !== null
        ? value as Record<string, unknown>
        : null;
    }

    private getOrderErrorMessage(error: unknown): string {
      if (error instanceof HttpErrorResponse) {
        const backendMessage = this.getBackendOrderMessage(error);
        if (backendMessage) return backendMessage;
        const body: unknown = error.error;
        if (typeof body === 'string' && body.trim()) {
          return body;
        }

        if (typeof body === 'object' && body !== null) {
          for (const key of ['message', 'error', 'detail']) {
            const value = (body as Record<string, unknown>)[key];
            if (typeof value === 'string' && value.trim()) {
              return value;
            }
          }
        }

        if (error.message) {
          return error.message;
        }
      }

      return 'შეკვეთის შექმნა ვერ მოხერხდა. გთხოვთ სცადოთ თავიდან.';
    }
  }