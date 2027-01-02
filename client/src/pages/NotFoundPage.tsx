import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="store-wrap py-20 text-center">
      <h1 className="type-title">Página não encontrada</h1>
      <Link to="/" className="btn-cart mx-auto mt-6 max-w-xs">
        Voltar à loja
      </Link>
    </main>
  );
}
