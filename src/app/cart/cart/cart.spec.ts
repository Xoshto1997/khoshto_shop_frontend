import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Cart } from './cart';
import { CartItem } from '../../models/cart.model';

describe('Cart', () => {
  let component: Cart;
  let fixture: ComponentFixture<Cart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Cart],
    }).compileComponents();

    fixture = TestBed.createComponent(Cart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('uses the selected variant fields returned by the cart API', () => {
    const item: CartItem = {
      quantity: 1,
      selectedColorName: 'ფირუზისფერი',
      selectedColorHexCode: '#10d59a',
      selectedColorImageUrl: 'https://example.com/turquoise.png',
      product: {
        id: 3,
        productName: 'დაისის მოცეკვავე გოგო',
        price: 20,
        active: true,
        carouselImages: [],
        productTypes: ['HOME'],
        colorVariants: [],
      },
    };

    expect(component.getItemColorName(item)).toBe('ფირუზისფერი');
    expect(component.getItemColorHexCode(item)).toBe('#10d59a');
    expect(component.getItemImage(item)).toBe('https://example.com/turquoise.png');
  });

  it('tracks the same product in different colors as separate cart rows', () => {
    const turquoise: CartItem = {
      productId: 3,
      quantity: 1,
      selectedColorName: 'ფირუზისფერი',
      selectedColorHexCode: '#10d59a',
    };
    const black: CartItem = {
      productId: 3,
      quantity: 1,
      selectedColorName: 'შავი',
      selectedColorHexCode: '#000000',
    };

    expect(component.getItemTrackKey(turquoise, 0))
      .not.toBe(component.getItemTrackKey(black, 1));
  });
});
