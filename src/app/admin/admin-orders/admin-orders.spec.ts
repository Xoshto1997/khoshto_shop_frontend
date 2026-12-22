import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdminOrders } from './admin-orders';
import { OrderItem } from '../../models/order.model';

describe('AdminOrders', () => {
  let component: AdminOrders;
  let fixture: ComponentFixture<AdminOrders>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminOrders],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminOrders);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('resolves the selected color for order rows and invoices', () => {
    const item: OrderItem = {
      quantity: 1,
      price: 20,
      selectedColorName: 'წითელი',
      selectedColorHexCode: '#bb1111',
      selectedColorImageUrl: 'https://example.com/red.png',
    };

    expect(component.getItemColorName(item)).toBe('წითელი');
    expect(component.getItemColorHexCode(item)).toBe('#bb1111');
    expect(component.getItemImage(item)).toBe('https://example.com/red.png');
  });
});
