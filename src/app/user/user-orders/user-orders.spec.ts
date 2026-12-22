import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UserOrders } from './user-orders';
import { OrderItem } from '../../models/order.model';

describe('UserOrders', () => {
  let component: UserOrders;
  let fixture: ComponentFixture<UserOrders>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserOrders],
    }).compileComponents();

    fixture = TestBed.createComponent(UserOrders);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the selected variant color returned with an order item', () => {
    const item: OrderItem = {
      quantity: 1,
      price: 20,
      selectedColorName: 'ფირუზისფერი',
      selectedColorHexCode: '#10d59a',
      selectedColorImageUrl: 'https://example.com/turquoise.png',
      product: {
        productName: 'დაისის მოცეკვავე გოგო',
        colorVariants: [],
      },
    };

    expect(component.getItemColorName(item)).toBe('ფირუზისფერი');
    expect(component.getItemColorHexCode(item)).toBe('#10d59a');
    expect(component.getItemImage(item)).toBe('https://example.com/turquoise.png');
  });

  it('renders the selected color fields in the order history', () => {
    component.myOrders.set([{
      id: 123,
      userEmail: 'customer@example.com',
      totalAmount: 150,
      status: 'PENDING',
      createdAt: '2026-12-16T10:00:00',
      orderItems: [{
        quantity: 1,
        price: 150,
        productName: 'Phanduri',
        selectedColorName: 'Brown',
        selectedColorHexCode: '#8B4513',
      }],
    }]);

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('ფერი: Brown');
    const swatch = fixture.nativeElement.querySelector('.w-3.h-3') as HTMLElement;
    expect(swatch.style.backgroundColor).toBe('rgb(139, 69, 19)');
  });
});
