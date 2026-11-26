import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnDestroy, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProductService } from '../../../core/services/product';
import { ToastService } from '../../../core/services/toast';
import {
  ColorVariant,
  ProductType,
  ProductUpsertRequest,
  PRODUCT_TYPE_LABELS,
  PRODUCT_TYPES,
} from '../../../models/product.model';

interface ColorVariantDraft extends ColorVariant {
  imageFile: File | null;
  previewUrl: string | null;
}

@Component({
  selector: 'app-product-form',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './product-form.html',
})
export class ProductFormComponent implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly productId = Number(this.route.snapshot.paramMap.get('id')) || null;
  public readonly isLoadingProduct = signal(this.productId !== null);
  public readonly productTypes = PRODUCT_TYPES;
  public readonly productTypeLabels = PRODUCT_TYPE_LABELS;
  public readonly isSaving = signal(false);
  public readonly submitError = signal<string | null>(null);
  public hasSubmitted = false;
  public selectedProductTypes: ProductType[] = [];
  public colorVariants: ColorVariantDraft[] = [];
  public coverFile: File | null = null;
  public coverPreviewUrl: string | null = null;
  public existingCoverImage: string | null = null;
  public existingCarouselImages: string[] = [];
  public carouselFiles: File[] = [];
  public carouselPreviewUrls: string[] = [];

  public readonly productForm = this.fb.nonNullable.group({
    productName: ['', [Validators.required, Validators.minLength(3)]],
    price: [0, [Validators.required, Validators.min(0.01)]],
    category: [''],
    description: ['', Validators.maxLength(500)],
    active: [true],
  });

  constructor() {
    if (this.productId !== null) {
      this.productService.getProductById(this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (product) => {
          this.productForm.patchValue({
            productName: product.productName,
            price: product.price,
            category: product.category ?? '',
            description: product.description ?? '',
            active: product.active,
          });
          this.selectedProductTypes = [...product.productTypes];
          this.colorVariants = product.colorVariants.map((variant) => ({
            ...variant,
            imageFile: null,
            previewUrl: variant.imageUrl ?? null,
          }));
          this.existingCoverImage = product.coverImage ?? null;
          this.existingCarouselImages = [...product.carouselImages];
          this.isLoadingProduct.set(false);
        },
        error: (error: unknown) => {
          console.error('Failed to load product:', error);
          this.isLoadingProduct.set(false);
          this.toastService.show('პროდუქტის ჩატვირთვა ვერ მოხერხდა', 'danger');
          void this.router.navigate(['/']);
        },
      });
    }
  }

  public ngOnDestroy(): void {
    if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl);
    this.colorVariants.forEach((variant) => this.revokeDraftPreview(variant));
    this.carouselPreviewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
  }

  public toggleProductType(type: ProductType, checked: boolean): void {
    this.selectedProductTypes = checked
      ? [...this.selectedProductTypes, type]
      : this.selectedProductTypes.filter((selected) => selected !== type);
  }

  public isChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  public inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  public addColorVariant(): void {
    this.colorVariants = [
      ...this.colorVariants,
      { colorName: '', hexCode: '#000000', imageUrl: null, imageFile: null, previewUrl: null },
    ];
  }

  public updateColorVariant(index: number, field: 'colorName' | 'hexCode', value: string): void {
    this.colorVariants = this.colorVariants.map((variant, variantIndex) =>
      variantIndex === index ? { ...variant, [field]: value } : variant,
    );
  }

  public removeColorVariant(index: number): void {
    const variant = this.colorVariants[index];
    if (variant) this.revokeDraftPreview(variant);
    this.colorVariants = this.colorVariants.filter((_, variantIndex) => variantIndex !== index);
  }

  public onColorImageSelected(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const variant = this.colorVariants[index];
    if (!file || !variant) return;

    this.revokeDraftPreview(variant);
    this.colorVariants = this.colorVariants.map((item, variantIndex) =>
      variantIndex === index
        ? { ...item, imageFile: file, imageUrl: null, previewUrl: URL.createObjectURL(file) }
        : item,
    );
    input.value = '';
  }

  public onCoverSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl);
    this.coverFile = file;
    this.coverPreviewUrl = URL.createObjectURL(file);
    input.value = '';
  }

  public removeCoverFile(): void {
    if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl);
    this.coverFile = null;
    this.coverPreviewUrl = null;
  }

  public onCarouselSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      const selectedFiles = Array.from(input.files);
      this.carouselFiles = [...this.carouselFiles, ...selectedFiles];
      this.carouselPreviewUrls = [
        ...this.carouselPreviewUrls,
        ...selectedFiles.map((file) => URL.createObjectURL(file)),
      ];
      input.value = '';
    }
  }

  public removeCarouselFile(index: number): void {
    const previewUrl = this.carouselPreviewUrls[index];
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    this.carouselFiles = this.carouselFiles.filter((_, fileIndex) => fileIndex !== index);
    this.carouselPreviewUrls = this.carouselPreviewUrls.filter((_, fileIndex) => fileIndex !== index);
  }

  public isColorVariantInvalid(variant: ColorVariantDraft): boolean {
    return !variant.colorName.trim() || !/^#[0-9A-Fa-f]{6}$/.test(variant.hexCode);
  }

  public onSubmit(): void {
    this.hasSubmitted = true;
    this.submitError.set(null);
    this.productForm.markAllAsTouched();

    if (this.productForm.invalid || this.colorVariants.some((variant) => this.isColorVariantInvalid(variant))) {
      return;
    }

    const values = this.productForm.getRawValue();
    const product: ProductUpsertRequest = {
      productName: values.productName.trim(),
      price: values.price,
      category: values.category.trim() || null,
      description: values.description.trim() || null,
      active: values.active,
      productTypes: [...this.selectedProductTypes],
      colorVariants: this.colorVariants.map(({ colorName, hexCode, imageUrl }) => ({
        colorName: colorName.trim(),
        hexCode,
        imageUrl: imageUrl ?? null,
      })),
    };

    const colorVariantFiles = this.colorVariants.map((variant) => variant.imageFile);
    this.isSaving.set(true);
    const saveRequest = this.productId === null
      ? this.productService.createProduct(product, this.coverFile, this.carouselFiles, colorVariantFiles)
      : this.productService.updateProduct(
          this.productId,
          product,
          this.coverFile,
          this.carouselFiles,
          colorVariantFiles,
        );

    saveRequest.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.toastService.show(
          this.productId === null ? 'პროდუქტი წარმატებით დაემატა!' : 'პროდუქტი წარმატებით განახლდა!',
          'success',
        );
        void this.router.navigate(['/']);
      },
      error: (error: unknown) => {
        console.error('Failed to save product:', error);
        this.isSaving.set(false);
        this.submitError.set(this.getBackendErrorMessage(error));
      },
    });
  }

  private revokeDraftPreview(variant: ColorVariantDraft): void {
    if (variant.imageFile && variant.previewUrl) URL.revokeObjectURL(variant.previewUrl);
  }

  private getBackendErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      if (typeof body === 'string' && body.trim()) return body;
      if (body && typeof body === 'object' && 'message' in body) {
        const message = body.message;
        if (typeof message === 'string' && message.trim()) return message;
      }
      if (body && typeof body === 'object' && 'error' in body) {
        const backendError = body.error;
        if (typeof backendError === 'string' && backendError.trim()) return backendError;
      }
      if (body && typeof body === 'object' && 'errors' in body && Array.isArray(body.errors)) {
        const messages = body.errors.filter((message): message is string => typeof message === 'string');
        if (messages.length) return messages.join(' ');
      }
    }
    return 'პროდუქტის შენახვა ვერ მოხერხდა. შეამოწმეთ მონაცემები და სცადეთ ხელახლა.';
  }
}
