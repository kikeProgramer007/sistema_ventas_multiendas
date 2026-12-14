import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { useListado } from '@/shared/hooks/useListado';
import { useFiltros } from '@/shared/hooks/useFiltros';
import { exportar } from '@/shared/utils/exportar';
import { BarraFiltros, CampoFiltro } from '@/shared/components/BarraFiltros';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { notificar } from '@/shared/utils/notificar';
import { iniciales } from '@/shared/utils/texto';
import { BotonesFila, BotonIcono } from '@/shared/components/BotonesFila';
import { TablaPaginada, type Columna } from '@/shared/components/TablaPaginada';
import { Tooltip } from '@/shared/components/Tooltip';
import { Widget } from '@/shared/components/Widget';
import { useDesactivarUsuario, usePermisos, useUsuarios } from './hooks';
import { UsuarioModal } from './UsuarioModal';
import { ClaveModal } from './ClaveModal';
import type { Usuario } from './types';

type Dialogo = { tipo: 'editar'; usuario: Usuario | null } | { tipo: 'clave'; usuario: Usuario } | null;

export function UsuariosPage() {
  const { usuario: sesion } = useAuth();
  const listado = useListado(10);
  const filtros = useFiltros<{ rol: '' | 'administrador' | 'usuario'; permisos: string[] }>({ rol: '', permisos: [] }, listado.reiniciarPagina);
  const parametros = { rol: filtros.aplicados.rol || undefined, permisos: filtros.aplicados.permisos.join(',') || undefined };
  const consulta = useUsuarios({ ...listado.parametros, ...parametros });
  const permisos = usePermisos();
  const desactivar = useDesactivarUsuario();
  const [dialogo, setDialogo] = useState<Dialogo>(null);

  const nombrePermiso = (clave: string) => permisos.data?.find((p) => p.clave === clave)?.nombre ?? clave;

  const eliminar = async (u: Usuario) => {
    const ok = await notificar.confirmar('¿Desactivar usuario?', `${u.nombre} ya no podrá entrar al sistema. Sus ventas registradas se conservan.`, 'Sí, desactivar');
    if (!ok) return;
    try {
      await desactivar.mutateAsync(u.id);
      notificar.exito('Usuario desactivado');
    } catch (error) {
      notificar.error(error);
    }
  };

  const columnas: Columna<Usuario>[] = [
    {
      titulo: 'Usuario',
      orden: 'nombre',
      celda: (u) => (
        <div className="celda-persona">
          <span className={`avatar-iniciales${u.esAdmin ? ' avatar-admin' : ''}`}>{iniciales(u.nombre)}</span>
          <span>
            <strong className="producto-nombre">
              {u.nombre} {u.id === sesion?.id && <span className="badge badge-info">Tú</span>}
            </strong>
            <small className="producto-sub">@{u.usuario}</small>
          </span>
        </div>
      ),
    },
    { titulo: 'Correo', orden: 'correo', ocultarEnMovil: true, celda: (u) => u.correo || <span className="text-muted">—</span> },
    {
      titulo: 'Rol',
      orden: 'rol',
      celda: (u) =>
        u.esAdmin ? (
          <span className="label label-info"><i className="ace-icon fa fa-shield" aria-hidden="true" /> Administrador</span>
        ) : (
          <span className="label label-light" title={u.permisos.map(nombrePermiso).join(', ')}>
            {u.permisos.length} {u.permisos.length === 1 ? 'permiso' : 'permisos'}
          </span>
        ),
    },
    {
      titulo: 'Accesos', ocultarEnMovil: true,
      celda: (u) =>
        u.esAdmin ? (
          <span className="text-muted">Todo el sistema</span>
        ) : (
          <span className="lista-permisos">{u.permisos.map(nombrePermiso).join(' · ') || '—'}</span>
        ),
    },
    {
      titulo: 'Acciones',
      className: 'col-acciones',
      celda: (u) => (
        <BotonesFila
          nombre={u.nombre}
          onEditar={() => setDialogo({ tipo: 'editar', usuario: u })}
          onEliminar={u.id === sesion?.id ? undefined : () => eliminar(u)}
          deshabilitado={desactivar.isPending}
        >
          <BotonIcono icono="key" color="orange" titulo="Restablecer clave" etiqueta={`Restablecer contraseña de ${u.nombre}`} onClick={() => setDialogo({ tipo: 'clave', usuario: u })} />
        </BotonesFila>
      ),
    },
  ];

  return (
    <>
      <Widget
        titulo="Usuarios del sistema"
        icono="user"
        acciones={
          <Tooltip texto="Nuevo usuario">
            <button type="button" className="btn btn-sm btn-primary btn-accion" onClick={() => setDialogo({ tipo: 'editar', usuario: null })}>
              <i className="ace-icon fa fa-plus" aria-hidden="true" /> Nuevo usuario
            </button>
          </Tooltip>
        }
      >
        <BarraFiltros
          onConsultar={filtros.aplicar}
          hayCambios={filtros.hayCambios}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          tituloExportacion="Usuarios"
          archivo="usuarios"
          exportar={(formato) => exportar('/usuarios/exportar', formato, { ...parametros, q: listado.parametros.q, orden: listado.parametros.orden, dir: listado.parametros.dir })}
        >
          <CampoFiltro etiqueta="Rol" id="f-rol" ancho="sm">
            <select id="f-rol" className="form-control input-sm" value={filtros.borrador.rol} onChange={(e) => filtros.cambiar('rol', e.target.value as '' | 'administrador' | 'usuario')}>
              <option value="">Todos</option>
              <option value="administrador">Administrador</option>
              <option value="usuario">Usuario</option>
            </select>
          </CampoFiltro>
          <CampoFiltro etiqueta="Con acceso a" id="f-permiso" ancho="lg">
            <MultiSelect
              id="f-permiso"
              valor={filtros.borrador.permisos}
              onCambiar={(v) => filtros.cambiar('permisos', v)}
              opciones={permisos.data?.map((p) => ({ valor: p.clave, texto: p.nombre }))}
              placeholder="Todos los permisos"
              cargando={permisos.isLoading}
            />
          </CampoFiltro>
        </BarraFiltros>
        <TablaPaginada
          ocultarBuscador
          columnas={columnas}
          resultado={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.isError ? consulta.error : null}
          claveFila={(u) => u.id}
          busqueda={listado.busqueda}
          onBuscar={listado.setBusqueda}
          porPagina={listado.parametros.porPagina}
          onCambiarPorPagina={listado.setPorPagina}
          onCambiarPagina={listado.setPagina}
          orden={listado.orden}
          onOrdenar={listado.ordenar}
        />
      </Widget>

      {dialogo?.tipo === 'editar' && (
        <UsuarioModal usuario={dialogo.usuario} esUnoMismo={dialogo.usuario?.id === sesion?.id} onCerrar={() => setDialogo(null)} />
      )}
      {dialogo?.tipo === 'clave' && <ClaveModal usuario={dialogo.usuario} onCerrar={() => setDialogo(null)} />}
    </>
  );
}
