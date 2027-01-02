import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiGet } from '../services/api';
import type { DataResponse, StorePage } from '../types/catalog';

export function ContentPage() {
  const { slug } = useParams();
  const page = useQuery({
    queryKey: ['page', slug],
    queryFn: () => apiGet<DataResponse<StorePage>>(`/api/pages/${slug}`),
    enabled: Boolean(slug),
  });

  if (page.isError) {
    const missing = page.error instanceof ApiError && page.error.status === 404;
    return (
      <main className="store-wrap py-16">
        <h1 className="type-title">{missing ? 'Página não encontrada' : 'Não foi possível carregar a página'}</h1>
        {missing
          ? <Link to="/" className="page-button mt-4 inline-flex">Voltar à loja</Link>
          : <button type="button" className="page-button mt-4" onClick={() => void page.refetch()}>Tentar novamente</button>}
      </main>
    );
  }
  if (!page.data) return <main className="store-wrap py-16" role="status">Carregando página…</main>;

  return (
    <main className="store-wrap max-w-3xl py-12">
      <h1 className="type-title break-words">{page.data.data.title}</h1>
      <div className="type-body mt-6 space-y-4">
        {page.data.data.content.split('\n\n').map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </main>
  );
}
