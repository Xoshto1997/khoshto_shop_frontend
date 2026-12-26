import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { CartService } from './cart-service';
import { Cart } from '../../models/cart.model';

describe('CartService', () => {
  let service: CartService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CartService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('counts product rows separately from total quantity', () => {
    service.cart.set({
      id: 1,
      items: [
        { id: 1, product: {} as Cart['items'][number]['product'], quantity: 3 },
        { id: 2, product: {} as Cart['items'][number]['product'], quantity: 1 },
      ],
    });

    expect(service.cartItemsCount()).toBe(2);
    expect(service.cartTotalQuantity()).toBe(4);
  });

  it('removes only the selected color when the server response omits remaining rows', () => {
    service.cart.set({
      id: 1,
      items: [
        {
          productId: 3,
          quantity: 1,
          selectedColorName: 'წითელი',
          selectedColorHexCode: '#ff0000',
        },
        {
          productId: 3,
          quantity: 2,
          selectedColorName: 'შავი',
          selectedColorHexCode: '#000000',
        },
      ],
    });

    service.removeFromCart(3, { colorName: 'წითელი', hexCode: '#ff0000' }).subscribe();

    const request = httpTestingController.expectOne((req) =>
      req.url.endsWith('/cart/remove/3'),
    );
    expect(request.request.params.get('colorName')).toBe('წითელი');
    expect(request.request.params.get('hexCode')).toBe('#ff0000');
    request.flush({ id: 1, items: [] });

    expect(service.cart()?.items).toHaveLength(1);
    expect(service.cart()?.items[0].selectedColorName).toBe('შავი');
  });
});
