import { inject, signal, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ToastService } from './toast';
import {
  Product,
  ProductQuery,
  ProductResponse,
  ProductUpsertRequest,
} from '../../models/product.model';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../../models/page.model';

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/products`;
  private readonly toastService = inject(ToastService);

  public readonly products = signal<Product[]>([]);
  public readonly isLoading = signal(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly currentPage = signal(0);
  public readonly totalPages = signal(0);
  public readonly totalElements = signal(0);

  public getProducts(query: ProductQuery = {}): Observable<PageResponse<ProductResponse>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined && (typeof value !== 'string' || value.trim() !== '')) {
        params = params.set(key, String(value));
      }
    }

    return this.http.get<PageResponse<ProductResponse>>(this.apiUrl, { params });
  }

  public getAllProducts(
    page = 0,
    size = 10,
    filters: Omit<ProductQuery, 'page' | 'size'> = {},
  ): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.getProducts({ ...filters, page, size }).subscribe({
      next: (data) => {
        this.products.set(data.content);
        this.currentPage.set(data.number);
        this.totalPages.set(data.totalPages);
        this.totalElements.set(data.totalElements);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        console.error('Error fetching products:', error.message);
        this.errorMessage.set('პროდუქტების ჩატვირთვა ვერ მოხერხდა. სცადეთ ხელახლა.');
        this.isLoading.set(false);
      },
    });
  }

  public getProductById(id: number): Observable<ProductResponse> {
    return this.http.get<ProductResponse>(`${this.apiUrl}/${id}`);
  }

  public createProduct(
    product: ProductUpsertRequest,
    coverImage: File | null,
    carouselImages: File[],
    colorVariantFiles: (File | null)[],
  ): Observable<ProductResponse> {
    const formData = this.createProductFormData(product, coverImage, carouselImages, colorVariantFiles);
    return this.http.post<ProductResponse>(`${this.apiUrl}/add`, formData);
  }

  public updateProduct(
    id: number,
    product: ProductUpsertRequest,
    coverImage: File | null,
    carouselImages: File[],
    colorVariantFiles: (File | null)[],
  ): Observable<ProductResponse> {
    const formData = this.createProductFormData(product, coverImage, carouselImages, colorVariantFiles);
    return this.http.put<ProductResponse>(`${this.apiUrl}/${id}`, formData);
  }

  private createProductFormData(
    product: ProductUpsertRequest,
    coverImage: File | null,
    carouselImages: File[],
    colorVariantFiles: (File | null)[],
  ): FormData {
    const formData = new FormData();
    formData.append('product', new Blob([JSON.stringify(product)], { type: 'application/json' }));

    if (coverImage) {
      formData.append('coverImage', coverImage);
    }
    carouselImages.forEach((file) => formData.append('carouselImages', file));
    colorVariantFiles.forEach((file) => {
      if (file) {
        formData.append('colorVariantFiles', file);
      }
    });

    return formData;
  }

  public deleteProduct(id: number): void {
    this.http.delete(`${this.apiUrl}/${id}`).subscribe({
      next: () => {
        this.products.update((oldProducts) => oldProducts.filter((product) => product.id !== id));
        this.toastService.show('პროდუქტი წარმატებით წაიშალა!', 'success');
      },
      error: (error: Error) => console.error('Error while deleting:', error.message),
    });
  }
}
