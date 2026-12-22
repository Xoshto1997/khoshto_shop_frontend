import { Component, computed, inject, input, DestroyRef } from '@angular/core';
import {ProductService } from '../../../core/services/product';

import { Router, RouterLink } from '@angular/router';
import { Product, PRODUCT_TYPE_LABELS } from '../../../models/product.model';
import { CurrencyService } from '../../../core/services/currency-service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CartService } from '../../../core/services/cart-service';
import { AuthService } from '../../../core/services/auth';
import { ToastService } from '../../../core/services/toast';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  public readonly product = input.required<Product>();
  public readonly previewProductTypes = computed(() => this.product().productTypes.slice(0, 2));
  public readonly additionalProductTypeCount = computed(() => Math.max(0, this.product().productTypes.length - 2));
  public readonly previewColorVariants = computed(() => this.product().colorVariants.slice(0, 5));
  public readonly additionalColorVariantCount = computed(() => Math.max(0, this.product().colorVariants.length - 5));
  public readonly productTypeLabels = PRODUCT_TYPE_LABELS;
  public readonly productService = inject(ProductService);
  public readonly currencyService = inject(CurrencyService);
  public readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  public addToCart(): void {
    const currentProduct = this.product();

    if (currentProduct && currentProduct.id !== undefined) {
      if (currentProduct.colorVariants.length) {
        void this.router.navigate(['/product', currentProduct.id]);
        this.toastService.show('გთხოვთ, პროდუქტის გვერდზე აირჩიოთ ფერი.', 'info');
        return;
      }

      this.cartService
        .addToCart(currentProduct.id, 1)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (): void => {
            this.toastService.show('პროდუქტი წარმატებით დაემატა კალათაში!', 'success');
          },
          error: (err): void => {
            console.error('კალათაში დამატება ჩავარდა:', err);
            this.toastService.show('გთხოვთ ჯერ გაიაროთ ავტორიზაცია!', 'danger');
          },
        });
    } else {
      this.toastService.show('პროდუქტის იდენტიფიკატორი არასწორია.', 'danger');
    }
  }

  public deleteProduct(): void {
    const productId = this.product().id;

    if (this.authService.isAdmin() && productId !== undefined && window.confirm('ნამდვილად გსურთ პროდუქტის წაშლა?')) {
      this.productService.deleteProduct(productId);
    }
  }
}
    