import { apiClient } from './client';
import { NftCatalog, NftListResponse, CreateNftPayload, UpdateNftPayload } from '@/types/nfts';

type FetchNftsParams = {
  search?: string;
  blockchain_network?: string;
  prot_id?: string;
  page?: number;
  limit?: number;
};

export const nftsApi = {
  async getAll(params?: FetchNftsParams): Promise<NftListResponse> {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          query.set(key, String(value));
        }
      });
    }
    const qStr = query.toString();
    return apiClient.get<NftListResponse>(`/nfts${qStr ? `?${qStr}` : ''}`);
  },

  async getAdminAll(params?: FetchNftsParams): Promise<NftListResponse> {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          query.set(key, String(value));
        }
      });
    }
    const qStr = query.toString();
    return apiClient.get<NftListResponse>(`/nfts/admin${qStr ? `?${qStr}` : ''}`);
  },

  async getById(id: string): Promise<NftCatalog> {
    return apiClient.get<NftCatalog>(`/nfts/${id}`);
  },

  async getBySlug(slug: string): Promise<NftCatalog> {
    return apiClient.get<NftCatalog>(`/nfts/slug/${slug}`);
  },

  async create(data: CreateNftPayload): Promise<NftCatalog> {
    return apiClient.post<NftCatalog>('/nfts', data);
  },

  async update(id: string, data: UpdateNftPayload): Promise<NftCatalog> {
    return apiClient.patch<NftCatalog>(`/nfts/${id}`, data);
  },

  async publish(id: string): Promise<NftCatalog> {
    return apiClient.post<NftCatalog>(`/nfts/${id}/publish`);
  },

  async unpublish(id: string): Promise<NftCatalog> {
    return apiClient.post<NftCatalog>(`/nfts/${id}/unpublish`);
  },

  async remove(id: string): Promise<void> {
    return apiClient.delete(`/nfts/${id}`);
  },
};
