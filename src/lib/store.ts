import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PRODUCTS as INITIAL_PRODUCTS, Product } from './data';

interface ProductStore {
  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, product: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  stats: {
      totalUsers: number;
      activeSubs: number;
      totalRevenue: number;
  };
  updateStats: (newStats: Partial<{ totalUsers: number; activeSubs: number; totalRevenue: number }>) => void;
}

export const useProductStore = create<ProductStore>()(
  persist(
    (set) => ({
      products: INITIAL_PRODUCTS,
      addProduct: (product) => set((state) => ({
        products: [...state.products, { ...product, id: Math.random().toString(36).substr(2, 9) }]
      })),
      updateProduct: (id, updated) => set((state) => ({
        products: state.products.map((p) => (p.id === id ? { ...p, ...updated } : p))
      })),
      deleteProduct: (id) => set((state) => ({
        products: state.products.filter((p) => p.id !== id)
      })),
      stats: {
          totalUsers: 154,
          activeSubs: 89,
          totalRevenue: 12450
      },
      updateStats: (newStats) => set((state) => ({
          stats: { ...state.stats, ...newStats }
      }))
    }),
    {
      name: 'product-storage',
    }
  )
);
