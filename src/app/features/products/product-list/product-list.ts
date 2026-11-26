import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, EMPTY, finalize, switchMap, tap, timer } from 'rxjs';
import { ProductQuery, ProductType, PRODUCT_TYPES, PRODUCT_TYPE_LABELS } from '../../../models/product.model';
import { ProductService } from '../../../core/services/product';
import { AuthService } from '../../../core/services/auth';
import { ProductCard } from '../product-card/product-card';

const PRODUCT_FILTER_DEBOUNCE_MS = 3000;

interface ProductQueryChange {
  query: ProductQuery;
  delayMs: number;
}

@Component({
  selector: 'app-product-list',
  imports: [CommonModule, FormsModule, ProductCard],
  templateUrl: './product-list.html',
})
export class ProductListComponent implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queryChanges = new Subject<ProductQueryChange>();

  @ViewChild('productsSection') private productsSection!: ElementRef<HTMLElement>;

  public readonly currentPage = this.productService.currentPage;
  public readonly totalPages = this.productService.totalPages;
  public readonly pageNumbers = computed(() =>
    Array.from({ length: this.totalPages() }, (_, pageIndex) => pageIndex),
  );
  public readonly products = this.productService.products;
  public readonly isLoading = signal(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly productTypes = PRODUCT_TYPES;
  public readonly productTypeLabels = PRODUCT_TYPE_LABELS;
  public searchQuery = '';
  public selectedProductType: ProductType | '' = '';
  public selectedCategory = '';
  public selectedColor = '';
  public availableCategories: string[] = [];
  public availableColors: string[] = [];

  public ngOnInit(): void {
    this.queryChanges
      .pipe(
        switchMap(({ query, delayMs }) => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
          return timer(delayMs).pipe(
            switchMap(() =>
              this.productService.getProducts(query).pipe(
                tap((data) => {
                  const visibleProducts = this.authService.isAdmin()
                    ? data.content
                    : data.content.filter((product) => product.active);
                  this.productService.products.set(visibleProducts);
                  this.productService.currentPage.set(data.number);
                  this.productService.totalPages.set(data.totalPages);
                  this.productService.totalElements.set(data.totalElements);
                  this.availableCategories = [...new Set([
                    ...this.availableCategories,
                    ...visibleProducts.map((product) => product.category?.trim()).filter((category): category is string => !!category),
                  ])].sort((a, b) => a.localeCompare(b));
                  this.availableColors = [...new Set([
                    ...this.availableColors,
                    ...visibleProducts.flatMap((product) => product.colorVariants.map((variant) => variant.colorName)),
                  ])].sort((a, b) => a.localeCompare(b));
                }),
                catchError((error: Error) => {
                  console.error('Error fetching products:', error.message);
                  this.errorMessage.set('პროდუქტების ჩატვირთვა ვერ მოხერხდა. სცადეთ ხელახლა.');
                  return EMPTY;
                }),
                finalize(() => this.isLoading.set(false)),
              ),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.requestProducts(0);
  }

  public scrollToProducts(): void {
    this.productsSection.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  public onSearchChange(): void {
    this.requestProducts(0, PRODUCT_FILTER_DEBOUNCE_MS);
  }

  public clearSearch(): void {
    this.searchQuery = '';
    this.requestProducts(0, PRODUCT_FILTER_DEBOUNCE_MS);
  }

  public resetFilters(): void {
    this.searchQuery = '';
    this.selectedProductType = '';
    this.selectedCategory = '';
    this.selectedColor = '';
    this.requestProducts(0, PRODUCT_FILTER_DEBOUNCE_MS);
  }

  public onPageChange(pageIndex: number): void {
    if (pageIndex >= 0 && pageIndex < this.totalPages()) {
      this.requestProducts(pageIndex);
      window.scrollTo({ top: 400, behavior: 'smooth' });
    }
  }

  private requestProducts(page: number, delayMs = 0): void {
    const isAdmin = this.authService.isAdmin();
    if (!isAdmin) {
      this.productService.products.update((products) => products.filter((product) => product.active));
    }

    this.queryChanges.next({
      query: {
        q: this.searchQuery.trim(),
        productType: this.selectedProductType || undefined,
        category: this.selectedCategory || undefined,
        color: this.selectedColor || undefined,
        includeInactive: isAdmin,
        page,
        size: 10,
      },
      delayMs,
    });
  }
}
