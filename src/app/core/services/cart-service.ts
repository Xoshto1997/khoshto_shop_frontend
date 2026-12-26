import { inject, signal, computed, Service } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Cart, CartItem } from '../../models/cart.model';
import { ColorVariant } from '../../models/product.model';
import { environment } from '../../../environments/environment';

type CartItemDetails = Pick<
  CartItem,
  'productName' | 'price' | 'coverImage' | 'selectedColorImageUrl'
>;

@Service()
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/cart`;

  public readonly cart = signal<Cart | null>(null);

  public readonly cartItemsCount = computed(() => {
    const currentCart = this.cart();
    if (!currentCart?.items) return 0;
    return currentCart.items.length;
  });

  public readonly cartTotalQuantity = computed(() => {
    const currentCart = this.cart();
    if (!currentCart?.items) return 0;
    return currentCart.items.reduce((sum, item) => sum + item.quantity, 0);
  });

  public readonly cartTotalPrice = computed(() => {
    const currentCart = this.cart();
    if (!currentCart?.items) return 0;
    return currentCart.items.reduce(
      (sum: number, item: CartItem) =>
        sum + (item.product?.price ?? item.price ?? 0) * item.quantity,
      0,
    );
  });

  private getHeaders() {
    const token = localStorage.getItem('token');
    let headers = new HttpHeaders();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return { headers };
  }

  private buildColorParams(
    colorVariant?: Partial<Pick<ColorVariant, 'colorName' | 'hexCode'>>,
  ): HttpParams {
    let params = new HttpParams();
    if (colorVariant?.colorName) {
      params = params.set('colorName', colorVariant.colorName);
    }
    if (colorVariant?.hexCode) {
      params = params.set('hexCode', colorVariant.hexCode);
    }
    return params;
  }

  public loadCart(): void {
    this.http.get<Cart>(this.API_URL, this.getHeaders()).subscribe({
      next: (data) => this.cart.set(data),
      error: (err: Error) => console.error('კალათის წამოღება ჩავარდა:', err.message),
    });
  }

  public addToCart(
    productId: number,
    quantity: number = 1,
    colorVariant?: Pick<ColorVariant, 'colorName' | 'hexCode'>,
    itemDetails?: CartItemDetails,
  ): Observable<Cart> {
    const request = {
      productId,
      quantity,
      ...(colorVariant
        ? { colorName: colorVariant.colorName, hexCode: colorVariant.hexCode }
        : {}),
    };
    return this.http
      .post<Cart>(`${this.API_URL}/items`, request, this.getHeaders())
      .pipe(
        tap((updatedCart) => {
          if (!updatedCart || !Array.isArray(updatedCart.items)) {
            return;
          }

          const items = updatedCart.items.map((item) =>
            this.matchesItem(item, productId, colorVariant)
              ? {
                  ...item,
                  productName: item.productName ?? itemDetails?.productName,
                  price: item.price ?? itemDetails?.price,
                  coverImage: item.coverImage ?? itemDetails?.coverImage,
                  selectedColorImageUrl:
                    item.selectedColorImageUrl ?? itemDetails?.selectedColorImageUrl,
                }
              : item,
          );
          this.cart.set(this.preserveExistingItems({ ...updatedCart, items }));
        }),
      );
  }

  public updateQuantity(
    productId: number,
    quantity: number,
    colorVariant?: Partial<Pick<ColorVariant, 'colorName' | 'hexCode'>>,
  ): Observable<Cart> {
    const params = this.buildColorParams(colorVariant)
      .set('productId', productId)
      .set('quantity', quantity);

    return this.http
      .put<Cart>(`${this.API_URL}/update`, {}, { ...this.getHeaders(), params })
      .pipe(
        tap((updatedCart) => {
          if (this.hasItem(updatedCart, productId, colorVariant)) {
            this.cart.set(this.preserveExistingItems(updatedCart));
            return;
          }

          const currentCart = this.cart();
          if (currentCart) {
            const cartWithExistingItems = this.preserveExistingItems(updatedCart) ?? currentCart;
            this.cart.set({
              ...cartWithExistingItems,
              items: cartWithExistingItems.items.map((item) =>
                this.matchesItem(item, productId, colorVariant)
                  ? { ...item, quantity }
                  : item,
              ),
            });
          } else {
            this.cart.set(updatedCart);
          }
        }),
      );
  }

  public removeFromCart(
    productId: number,
    colorVariant?: Partial<Pick<ColorVariant, 'colorName' | 'hexCode'>>,
  ): Observable<Cart> {
    const params = this.buildColorParams(colorVariant);

    return this.http
      .delete<Cart>(`${this.API_URL}/remove/${productId}`, {
        ...this.getHeaders(),
        params,
      })
      .pipe(
        tap((updatedCart) => {
          const currentCart = this.cart();
          const cartResponse =
            updatedCart && Array.isArray(updatedCart.items) ? updatedCart : currentCart;

          if (!cartResponse) {
            return;
          }

          const responseWithoutTarget = {
            ...cartResponse,
            items: cartResponse.items.filter(
              (item) => !this.matchesItem(item, productId, colorVariant),
            ),
          };
          const currentItemsWithoutTarget =
            currentCart?.items.filter(
              (item) => !this.matchesItem(item, productId, colorVariant),
            ) ?? [];

          this.cart.set(
            this.mergeExistingItems(responseWithoutTarget, currentItemsWithoutTarget),
          );
        }),
      );
  }

  public clearCart(): void {
    this.cart.set(null);
  }

  private hasItem(
    cart: Cart | null | undefined,
    productId: number,
    colorVariant?: Partial<Pick<ColorVariant, 'colorName' | 'hexCode'>>,
  ): cart is Cart {
    return Array.isArray(cart?.items) &&
      cart.items.some((item) => this.matchesItem(item, productId, colorVariant));
  }

  private matchesItem(
    item: CartItem,
    productId: number,
    colorVariant?: Partial<Pick<ColorVariant, 'colorName' | 'hexCode'>>,
  ): boolean {
    const itemProductId = item.productId ?? item.product?.id;
    const itemColorName =
      item.selectedColorName ?? item.selectedColor?.colorName ?? item.selectedColor?.name ?? item.colorName;
    const itemHexCode =
      item.selectedColorHexCode ?? item.selectedColor?.hexCode ?? item.hexCode ?? item.colorHexCode;

    if (itemProductId !== productId) {
      return false;
    }

    if (!colorVariant) {
      return !itemColorName && !itemHexCode;
    }

    return Boolean(itemColorName || itemHexCode) &&
      (!itemColorName || !colorVariant.colorName || itemColorName === colorVariant.colorName) &&
      (!itemHexCode || !colorVariant.hexCode || itemHexCode === colorVariant.hexCode);
  }

  private preserveExistingItems(updatedCart: Cart | null | undefined): Cart | null {
    const currentCart = this.cart();
    if (!updatedCart || !Array.isArray(updatedCart.items)) {
      return currentCart;
    }

    if (!currentCart) {
      return updatedCart;
    }

    return this.mergeExistingItems(updatedCart, currentCart.items);
  }

  private mergeExistingItems(updatedCart: Cart, existingItems: CartItem[]): Cart {
    const missingItems = existingItems.filter((currentItem) => {
      const productId = currentItem.productId ?? currentItem.product?.id;
      if (productId === undefined) {
        return !updatedCart.items.some(
          (updatedItem) => updatedItem.id === currentItem.id ||
            updatedItem.cartItemId === currentItem.cartItemId,
        );
      }

      const colorVariant = {
        colorName:
          currentItem.selectedColorName ??
          currentItem.selectedColor?.colorName ??
          currentItem.selectedColor?.name ??
          currentItem.colorName ??
          undefined,
        hexCode:
          currentItem.selectedColorHexCode ??
          currentItem.selectedColor?.hexCode ??
          currentItem.hexCode ??
          currentItem.colorHexCode ??
          undefined,
      };
      const hasColor = Boolean(colorVariant.colorName || colorVariant.hexCode);
      return !updatedCart.items.some((updatedItem) =>
        this.matchesItem(updatedItem, productId, hasColor ? colorVariant : undefined),
      );
    });

    return missingItems.length
      ? { ...updatedCart, items: [...updatedCart.items, ...missingItems] }
      : updatedCart;
  }
}