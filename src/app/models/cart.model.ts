import { Product } from './product.model'; 

export interface SelectedColor {
  name?: string;
  colorName?: string;
  hexCode: string;
  imageUrl?: string | null;
}

export interface CartItem {
  id?: number;
  cartItemId?: number;
  productId?: number;
  productName?: string;
  price?: number;
  coverImage?: string | null;
  imageUrl?: string | null;
  product?: Product;
  quantity: number;
  selectedColor?: SelectedColor | null;
  selectedColorName?: string | null;
  selectedColorHexCode?: string | null;
  selectedColorImageUrl?: string | null;
  colorName?: string | null;
  colorHexCode?: string | null;
  hexCode?: string | null;
}

export interface Cart {
  id?: number;
  items: CartItem[];
}