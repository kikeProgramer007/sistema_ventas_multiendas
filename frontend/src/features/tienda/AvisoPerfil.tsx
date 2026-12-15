import { useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import type { Perfil } from '@/shared/types/tienda';
import { perfil } from './perfil';

const mismo = (a: Perfil, b: Perfil) => (Object.keys(a) as (keyof Perfil)[]).every((k) => a[k] === b[k]);

// Si el administrador cambia los módulos desde otra PC, esta pantalla sigue con los de antes:
// se consulta la tienda cada 2 minutos (y al volver a la ventana) y se avisa para recargar.
// No recarga sola para no perder una venta a medio cobrar.
export function AvisoPerfil() {
  const { data } = useQuery({
    queryKey: ['tienda', 'perfil-vigente'],
    queryFn: () => http<{ perfil: Perfil | null }>('/tienda'),
    refetchInterval: 2 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
  if (!data?.perfil || mismo(data.perfil, perfil)) return null;
  return (
    <div className="alert alert-info aviso-version" role="status">
      <span>
        <i className="ace-icon fa fa-sliders" aria-hidden="true" /> <strong>El administrador cambió los módulos de la tienda.</strong> Recarga la pantalla para verlos.
      </span>
      <button type="button" className="btn btn-minier btn-primary" onClick={() => window.location.reload()}>
        <i className="ace-icon fa fa-refresh" aria-hidden="true" /> Recargar
      </button>
    </div>
  );
}
