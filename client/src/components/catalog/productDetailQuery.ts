import { queryOptions } from '@tanstack/react-query';
import { apiGet } from '../../services/api';
import type { DataResponse, ProductDetail } from '../../types/catalog';

export function productDetailQuery(slug: string) {
  return queryOptions({
    queryKey: ['product', slug],
    queryFn: () => apiGet<DataResponse<ProductDetail>>('/api/products/' + encodeURIComponent(slug)),
    staleTime: 30_000,
  });
}
