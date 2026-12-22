export type ProductType =
  | 'MIRROR_HANGING'
  | 'AIR_VENT_MOUNT'
  | 'KEYCHAIN'
  | 'HOME';

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  MIRROR_HANGING: 'სარკეზე ჩამოსაკიდი',
  AIR_VENT_MOUNT: 'საჰაერო ჩამამაგრებელი',
  KEYCHAIN: 'ბრელოკი',
  HOME: 'სახლისთვის',
};

export const PRODUCT_TYPES = Object.keys(PRODUCT_TYPE_LABELS) as ProductType[];

export interface ColorVariant {
  id?: number;
  colorName: string;
  hexCode: string;
  imageUrl?: string | null;
}

export interface ProductResponse {
  id: number;
  productName: string;
  price: number;
  description?: string | null;
  category?: string | null;
  coverImage?: string | null;
  active: boolean;
  carouselImages: string[];
  productTypes: ProductType[];
  colorVariants: ColorVariant[];
}

export interface ProductUpsertRequest {
  productName: string;
  price: number;
  description?: string | null;
  category?: string | null;
  coverImage?: string | null;
  active?: boolean;
  productTypes: ProductType[];
  colorVariants: ColorVariant[];
}

export interface ProductQuery {
  q?: string | null;
  category?: string | null;
  productType?: ProductType | null;
  color?: string | null;
  includeInactive?: boolean | null;
  page?: number | null;
  size?: number | null;
}

export type Product = ProductResponse;