import { Component, DestroyRef, inject, isDevMode, OnInit, signal } from '@angular/core';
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
  private readonly destroyRef = inject(DestroyRef);
  public readonly cartService = inject(CartService);
  public readonly currencyService = inject(CurrencyService);
  private readonly orderService = inject(OrderService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  public isLoading = signal<boolean>(false);
  public readonly checkoutForm = this.formBuilder.nonNullable.group({
    customerName: ['', Validators.required],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9\s()-]{6,18}[0-9]$/)]],
    city: ['', Validators.required],
    address: ['', Validators.required],
    notes: [''],
    paymentMethod: this.formBuilder.nonNullable.control<CheckoutPaymentOption>('BANK_TRANSFER', Validators.required),
    userEmail: [this.authService.currentUserEmail() ?? '', [Validators.required, Validators.email]],
  });

  ngOnInit(): void {
    const email = this.authService.currentUserEmail();
    if (email) {
      this.checkoutForm.controls.userEmail.setValue(email);
    }
  }

  public increaseQuantity(productId: number, currentQty: number): void {
  this.cartService.updateQuantity(productId, currentQty + 1).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
    error: (err) => console.error('რაოდენობის გაზრდა ჩავარდა:', err)
  });
}

  public decreaseQuantity(productId: number, currentQty: number): void {
    if (currentQty > 1) {
      this.cartService.updateQuantity(productId, currentQty - 1).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
    error: (err) => console.error('რაოდენობის შემცირება ჩავარდა:', err)
    });
    } else {
      this.removeItem(productId);
    }
  }

  public removeItem(productId: number): void {
  this.cartService.removeFromCart(productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
    error: (err) => console.error('წაშლა ჩავარდა:', err)
  });
}

  public async onCheckout(): Promise<void> {
    const email = this.authService.currentUserEmail();
    const formValue = this.checkoutForm.getRawValue();
    const hasRequiredCustomerDetails = [
      formValue.customerName,
      formValue.phoneNumber,
      formValue.city,
      formValue.address
    ].every((value) => value.trim().length > 0);
    const hasSelectedPaymentMethod = ['BANK_TRANSFER', 'CASH_ON_DELIVERY', 'MESSENGER']
      .includes(formValue.paymentMethod);

    if (this.checkoutForm.invalid || !hasRequiredCustomerDetails || !hasSelectedPaymentMethod) {
      this.checkoutForm.markAllAsTouched();
      if (!hasRequiredCustomerDetails || !hasSelectedPaymentMethod) {
        this.toastService.show('გთხოვთ შეავსოთ ყველა სავალდებულო ველი.', 'info');
      }
      return;
    }

    if (formValue.paymentMethod === 'MESSENGER') {
      window.open('https://m.me/61587657993668', '_blank', 'noopener,noreferrer');
      return;
    }
    
    if (!email) {
      this.toastService.show('გთხოვთ გაიაროთ ავტორიზაცია ყიდვამდე!', 'danger');
      return;
    }

    const currentCart = this.cartService.cart();

    if (!currentCart || !currentCart.items || currentCart.items.length === 0) {
      this.toastService.show('კალათა ცარიელია!', 'info');
      return;
    }

    const orderItems: OrderItemRequest[] = currentCart.items.map((item: CartItem) => {
      const productId = item.product?.id;
      return {
        productId: typeof productId === 'number' && Number.isSafeInteger(productId) && productId > 0
          ? productId
          : null,
        productName: typeof item.product?.productName === 'string' ? item.product.productName : '',
        quantity: item.quantity,
        price: item.product?.price ?? Number.NaN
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

    const paymentMethod: PaymentMethod = formValue.paymentMethod === 'CASH_ON_DELIVERY'
      ? 'CASH_ON_DELIVERY'
      : 'BANK_TRANSFER';
    const checkoutData: DirectOrderRequest = {
      userEmail: email,
      customerName: formValue.customerName,
      phoneNumber: formValue.phoneNumber,
      city: formValue.city,
      address: formValue.address,
      notes: formValue.notes,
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

      this.cartService.clearCart();
      this.toastService.show('Order placed successfully', 'success');

      this.router.navigate(['/order-success'], { 
        queryParams: { 
          orderId: createdOrder.id, 
          method: formValue.paymentMethod
        } 
      });

    } catch (error) {
      if (isDevMode()) {
        console.error('Order creation failed. Failed request payload:', checkoutData, error);
      }
      this.toastService.show(this.getOrderErrorMessage(error), 'danger');
    } finally {
      this.isLoading.set(false);
    }
  }

  private getOrderErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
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
