import { useState } from 'react';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { SelectBuscador } from '@/shared/components/SelectBuscador';
import { aCentavos, aMonto } from '@/features/ventas/dinero';
import { hoyISO } from '@/features/productos/fechas';
import { ReportePdfModal } from '@/features/reportes/ReportePdfModal';
import { cajaApi, useArqueo, type CajaArqueo, type TipoDetalleArqueo } from './api';
import { BalanceCaja } from './BalanceCaja';
import { DetalleArqueoModal } from './DetalleArqueoModal';
import { useTurnoActual, useTurnosDelDia, type TurnoCaja } from './turnos';
import { AbrirCajaModal, BarraTurno, CerrarCajaModal, TicketCajaModal } from './TurnoCaja';
import { useAuth } from '@/features/auth/AuthContext';
import { formatearFechaHoraCorta } from '@/features/ventas/fechas';
import { AlertaError } from '@/shared/components/AlertaError';
import { CampoFecha } from '@/shared/components/CampoFecha';
import { Arbol, type NodoArbol } from '@/shared/components/Arbol';
import { LineasEsqueleto } from '@/shared/components/Cargando';
import { Tooltip } from '@/shared/components/Tooltip';
import { InputMonto } from '@/shared/components/InputMonto';
import type { Arqueo } from './api';

const ayerISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('en-CA');
};

// Arqueo de caja del día: cuánto se vendió, cuánto se ganó y cuánto efectivo debe haber en caja.
export function ArqueoPage() {
  const { puede, usuario } = useAuth();
  const esAdmin = !!usuario?.esAdmin;
  // El administrador ve por defecto todo el día; los demás, su caja (la abierta o la última del día).
  const cajaPorDefecto: CajaArqueo = esAdmin ? 'dia' : null;
  const [fecha, setFechaElegida] = useState(hoyISO);
  const [caja, setCaja] = useState<CajaArqueo>(cajaPorDefecto);
  const [usuarioId, setUsuarioId] = useState<number | null>(null);
  const [borrador, setBorrador] = useState({ id: 0, contado: '', observacion: '' });
  const [confirmando, setConfirmando] = useState(false);
  const [verPdf, setVerPdf] = useState(false);
  const { data: a, isFetching, isPlaceholderData, error } = useArqueo(fecha, usuarioId, caja);
  const { data: turnos } = useTurnosDelDia(fecha, true);
  const [ticketTurno, setTicketTurno] = useState<TurnoCaja | null>(null);
  const [detalle, setDetalle] = useState<TipoDetalleArqueo | null>(null);
  const setFecha = (f: string) => {
    setFechaElegida(f);
    setCaja(cajaPorDefecto);
    setBorrador({ id: 0, contado: '', observacion: '' });
  };
  // Con una caja elegida todo es de esa caja; sin caja (solo admin) es el resumen de todas las cajas del día.
  const porCaja = !!a?.caja;
  const opcionesCaja = [
    ...(esAdmin ? [{ id: 0, texto: 'Todo el día (todas las cajas)' }] : []),
    ...(turnos ?? []).map((t) => ({
      id: t.id,
      texto: `Caja N° ${String(t.id).padStart(5, '0')} · ${t.usuario.nombre}`,
      detalle: `${formatearFechaHoraCorta(t.abiertaEn)}${t.abierta ? ' (abierta)' : ' (cerrada)'}`,
    })),
  ];
  const cajaElegida = caja === 'dia' ? 0 : typeof caja === 'number' ? caja : (a?.caja?.id ?? null);
  // Mi propia caja: se puede abrir, ver su ticket y cerrar desde aquí (no solo desde Nueva venta).
  const vendo = puede('nueva_venta');
  const miTurno = useTurnoActual(vendo);
  const [abriendo, setAbriendo] = useState(false);
  const turnosVisibles = (turnos ?? []).filter((t) => porCaja || !usuarioId || t.usuario.id === usuarioId);

  const id = a?.caja?.id ?? 0;
  const turno = turnos?.find((t) => t.id === id);
  const cerrada = !!a?.caja?.cerradaEn;
  const propia = vendo && id > 0 && miTurno.data?.id === id && !cerrada;
  const editable = id > 0 && !cerrada && !isPlaceholderData && !error;
  const contado = cerrada ? turno?.contado ?? '' : borrador.id === id ? borrador.contado : '';
  const observacion = cerrada ? turno?.observacion ?? '' : borrador.id === id ? borrador.observacion : '';
  const contadoCentavos = contado.trim() ? aCentavos(contado) : null;
  const esperado = a ? Math.round(Number(a.efectivoEnCaja) * 100) : 0;
  const diferencia = cerrada && turno?.diferencia != null ? Math.round(Number(turno.diferencia) * 100)
    : contadoCentavos === null ? null : contadoCentavos - esperado;
  const elegirTurno = (t: TurnoCaja) => {
    setFechaElegida(new Date(t.abiertaEn).toLocaleDateString('en-CA'));
    setCaja(t.id);
    setUsuarioId(null);
    setBorrador({ id: 0, contado: '', observacion: '' });
  };
  const hoy = hoyISO();

  return (
    <>
      <div className="filtros-reporte filtros-arqueo">
        <div className="btn-group btn-group-sm filtro-periodo" role="group" aria-label="Día">
          <button type="button" className={`btn ${fecha === hoy ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(hoy)}>Hoy</button>
          <button type="button" className={`btn ${fecha === ayerISO() ? 'btn-primary' : 'btn-default'}`} onClick={() => setFecha(ayerISO())}>Ayer</button>
        </div>
        <CampoFecha tamano="sm" className="fecha-arqueo" ariaLabel="Fecha del arqueo" valor={fecha} max={hoy} permitirVacio={false}
          onCambiar={(v) => v && setFecha(v)} />
        <div className="caja-arqueo">
          <SelectBuscador
            valor={cajaElegida}
            onCambiar={(id) => {
              setUsuarioId(null);
              setCaja(id === null ? cajaPorDefecto : id === 0 ? 'dia' : id);
              setBorrador({ id: 0, contado: '', observacion: '' });
            }}
            opciones={opcionesCaja}
            placeholder={esAdmin ? 'Todo el día' : 'Mi caja'}
          />
        </div>
        {esAdmin && !porCaja && (
          <div className="vendedor-arqueo">
            <SelectBuscador
              valor={usuarioId}
              onCambiar={(id) => setUsuarioId(id)}
              opciones={a?.porVendedor.map((v) => ({ id: v.id, texto: v.nombre, detalle: `${v.ventas} ventas` }))}
              placeholder="Todos los vendedores"
              limpiable
            />
          </div>
        )}
        {isFetching && <i className="fa fa-spinner fa-spin text-muted" aria-hidden="true" />}
        <button type="button" className="btn btn-sm btn-primary boton-derecha" onClick={() => setVerPdf(true)} disabled={!a}>
          <i className="ace-icon fa fa-eye" aria-hidden="true" /> Vista previa
        </button>
      </div>

      {vendo && miTurno.isSuccess && (
        miTurno.data ? (
          <BarraTurno turno={miTurno.data} onElegir={() => elegirTurno(miTurno.data!)} onCerrada={setTicketTurno} />
        ) : (
          <div className="barra-turno barra-turno-cerrada">
            <span><i className="ace-icon fa fa-lock red" aria-hidden="true" /> No tienes una caja abierta</span>
            <span className="barra-turno-acciones">
              <button type="button" className="btn btn-minier btn-white btn-success" onClick={() => setAbriendo(true)}>
                <i className="ace-icon fa fa-unlock" aria-hidden="true" /> Abrir caja
              </button>
            </span>
          </div>
        )
      )}

      {error && <AlertaError error={error} />}

      <div className="arqueo-layout">
        <div className="arqueo-trabajo">
          {/* Lo que debe entregar la caja: efectivo, QR y el total (el detalle está en el árbol). */}
          <div className="infobox-container fila-indicadores">
            <Infobox color="green" icono="money" valor={a && `Bs ${a.resumen.saldo.efectivo}`} titulo="Efectivo"
              ayuda={porCaja ? 'Lo que debe haber en el cajón de esta caja.' : 'Suma de lo que debía haber en cada caja del día.'} />
            <Infobox color="purple" icono="qrcode" valor={a && `Bs ${a.resumen.saldo.cuentas}`} titulo="QR" ayuda="Lo que debe haber en la cuenta QR (referencia)." />
            <Infobox color="blue" icono="calculator" valor={a && `Bs ${a.resumen.saldo.total}`} titulo="Saldo neto" ayuda="Efectivo + QR: ingresos menos egresos." />
          </div>

          <div className="arqueo-paneles">
            <div className="arqueo-desglose">
              <Widget titulo="Ingresos y egresos que afectan el arqueo" icono="sitemap" sinRelleno>
                {a ? <Arbol nodos={arbolArqueo(a, setDetalle)} /> : <div className="padding-8"><LineasEsqueleto lineas={8} /></div>}
              </Widget>
            </div>
            <div className="arqueo-conteo">
              <Widget titulo="Conteo de efectivo" icono="calculator" sinRelleno>
                <div className="vs-sistema">
                  {!id ? (
                    <>
                      <p>{porCaja ? 'No hay caja para esta fecha.' : 'Selecciona una caja para contar el efectivo de ese turno.'}</p>
                      {vendo && miTurno.data && <button type="button" className="btn btn-primary btn-sm btn-block"
                        onClick={() => elegirTurno(miTurno.data!)}>Ir a mi caja abierta</button>}
                    </>
                  ) : (
                    <>
                      <div className="vs-fila"><b>Efectivo esperado</b><strong>Bs {a?.efectivoEnCaja}</strong></div>
                      <label htmlFor="contado">Efectivo contado</label>
                      <div className="input-group input-group-sm">
                        <span className="input-group-addon">Bs</span>
                        <InputMonto id="contado" className="form-control text-right" placeholder={cerrada ? '—' : '0.00'} value={contado}
                          disabled={!editable} onChange={(e) => setBorrador({ id, contado: e.target.value, observacion })} />
                      </div>
                      <div role="status" className={`vs-fila vs-diferencia ${diferencia === null ? '' : diferencia === 0 ? 'cuadra' : diferencia > 0 ? 'sobra' : 'falta'}`}>
                        <b>{diferencia === null ? 'Diferencia' : diferencia === 0 ? '✓ La caja cuadra' : diferencia > 0 ? 'Sobrante' : 'Faltante'}</b>
                        <strong>{diferencia === null ? '—' : `Bs ${aMonto(Math.abs(diferencia))}`}</strong>
                      </div>
                    </>
                  )}
                  <div className="vs-fila"><span>Saldo QR de referencia</span><strong>Bs {a?.qrEnCuenta ?? '…'}</strong></div>
                  <div className="vs-fila"><b>Total esperado</b><strong>Bs {turno?.esperadoTotal ?? a?.resumen.saldo.total ?? '…'}</strong></div>
                  {(propia || observacion) && <>
                    <label htmlFor="nota-arqueo">Observación (opcional)</label>
                    <textarea id="nota-arqueo" className="form-control" rows={2} maxLength={300} disabled={!editable}
                      value={observacion} onChange={(e) => setBorrador({ id, contado, observacion: e.target.value })} />
                  </>}
                  {propia && <button type="button" className="btn btn-primary btn-block btn-sm" disabled={!editable || contadoCentavos === null}
                    onClick={() => setConfirmando(true)}><i className="fa fa-lock" aria-hidden="true" /> Cerrar caja</button>}
                  {cerrada && turno && <button type="button" className="btn btn-sm btn-block btn-default" onClick={() => setTicketTurno(turno)}>Ver ticket de cierre</button>}
                </div>
              </Widget>
            </div>
          </div>

          {esAdmin && (
            <Widget titulo="Aperturas y cierres de caja" icono="lock" sinRelleno>
              {turnosVisibles.length ? (
                <div className="table-responsive">
                  <table className="table table-condensed table-striped tabla-arqueo">
                    <thead>
                      <tr>
                        <th>Caja</th><th>Vendedor</th><th>Abrió</th><th>Cerró</th><th className="text-right hidden-xs">Fondo</th><th className="text-right hidden-xs">Ventas</th>
                        <th className="text-right">Esperado total</th><th className="text-right">Contado (ef.)</th><th className="text-right">Diferencia (ef.)</th><th aria-label="Ticket" />
                      </tr>
                    </thead>
                    <tbody>
                      {turnosVisibles.map((t) => {
                        const dif = t.diferencia === null ? null : Number(t.diferencia);
                        return (
                          <tr key={t.id} className={t.id === id ? 'turno-elegido' : undefined}>
                            <td><button type="button" className="arbol-valor-enlace" onClick={() => elegirTurno(t)}>{String(t.id).padStart(5, '0')}</button></td>
                            <td>{t.usuario.nombre}</td>
                            <td>{formatearFechaHoraCorta(t.abiertaEn)}</td>
                            <td>{t.cerradaEn ? formatearFechaHoraCorta(t.cerradaEn) : <span className="label label-success">Abierta</span>}</td>
                            <td className="text-right hidden-xs" title={`Efectivo Bs ${t.montoInicial} · QR Bs ${t.montoInicialQr}`}>{t.fondoInicialTotal}</td>
                            <td className="text-right hidden-xs">{t.ventas}</td>
                            <td className="text-right" title={`Efectivo Bs ${t.esperado} · QR Bs ${t.cuentaQr.esperado}`}>{t.esperadoTotal}</td>
                            <td className="text-right">{t.contado ?? '—'}</td>
                            <td className={`text-right ${dif === null ? '' : dif === 0 ? 'green' : dif > 0 ? 'blue' : 'red'}`} title={t.observacion || undefined}>
                              {dif === null ? '—' : dif === 0 ? 'Cuadra' : <strong>{dif > 0 ? '+' : ''}{t.diferencia}</strong>}
                              {t.observacion && <> <i className="ace-icon fa fa-comment-o light-grey" title={t.observacion} aria-hidden="true" /></>}
                            </td>
                            <td className="text-center">
                              <Tooltip texto={t.abierta ? 'Ticket de caja (datos actuales, sin cerrar)' : 'Ticket del cierre de caja'}>
                                <button type="button" className="btn-icono blue"
                                  aria-label={`Ticket de la caja de ${t.usuario.nombre}`} onClick={() => setTicketTurno(t)}>
                                  <i className="ace-icon fa fa-print bigger-120" aria-hidden="true" />
                                </button>
                              </Tooltip>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="padding-8 text-muted">No se abrieron cajas este día.</p>
              )}
            </Widget>
          )}

        </div>
        {a && <BalanceCaja arqueo={a} contado={contadoCentavos === null ? null : aMonto(contadoCentavos)}
          diferencia={diferencia} observacion={observacion} />}
      </div>
      {confirmando && propia && miTurno.data && <CerrarCajaModal turno={miTurno.data} inicial={{ contado, observacion }}
        onCerrar={() => setConfirmando(false)} onCerrada={(t) => {
          setConfirmando(false);
          setTicketTurno(t);
          elegirTurno(t);
        }} />}
      {detalle && <DetalleArqueoModal tipo={detalle} fecha={fecha} usuarioId={usuarioId} caja={caja} onCerrar={() => setDetalle(null)} />}
      {ticketTurno && <TicketCajaModal turno={ticketTurno} onCerrar={() => setTicketTurno(null)} />}
      {abriendo && <AbrirCajaModal onCerrar={() => setAbriendo(false)} />}
      {verPdf && (
        <ReportePdfModal
          titulo="Arqueo de caja"
          nombreArchivo={`arqueo_${fecha}.pdf`}
          cargar={() => cajaApi.arqueoPdf(fecha, usuarioId, caja, porCaja && contadoCentavos !== null && contado.trim() ? aMonto(contadoCentavos) : undefined)}
          onCerrar={() => setVerPdf(false)}
        />
      )}
    </>
  );
}

/** Árbol de ingresos y egresos del día (fondo, ventas, gastos y saldo). */
function arbolArqueo(a: Arqueo, verDetalle: (tipo: TipoDetalleArqueo) => void): NodoArbol[] {
  const r = a.resumen;
  const g = r.egresos.gastos;
  const hoja = (id: string, etiqueta: string, valor: string, icono: string): NodoArbol => ({ id, etiqueta, valor, icono });
  return [
    {
      id: 'ingresos',
      etiqueta: 'Ingresos',
      valor: r.ingresos.total,
      tono: 'titulo',
      hijos: [
        {
          ...hoja('fondo', `Fondo inicial${r.ingresos.fondo.cajas > 1 ? ` (${r.ingresos.fondo.cajas} cajas)` : ''}`, r.ingresos.fondo.total, 'inbox'),
          ayuda: 'Cambio con el que se abrió la caja y saldo de la cuenta QR al abrir.',
          hijos: [hoja('f-efectivo', 'Efectivo', r.ingresos.fondo.efectivo, 'money'), hoja('f-qr', 'QR', r.ingresos.fondo.qr, 'qrcode')],
        },
        {
          id: 'ventas',
          etiqueta: `Ventas (${a.ventas})`,
          valor: r.ingresos.ventas.total,
          onVerDetalle: () => verDetalle('ventas'),
          hijos: [
            hoja('v-efectivo', 'Efectivo', r.ingresos.ventas.efectivo, 'money'),
            hoja('v-qr', 'QR', r.ingresos.ventas.qr, 'qrcode'),
            {
              id: 'v-tipo', plegado: true,
              etiqueta: 'Por tipo',
              hijos: [
                { ...hoja('v-productos', 'Productos', r.ingresos.ventas.productos, 'medkit'), onVerDetalle: () => verDetalle('productos') },
                { ...hoja('v-servicios', 'Servicios', r.ingresos.ventas.servicios, 'stethoscope'), onVerDetalle: () => verDetalle('servicios') },
              ],
            },
            ...(a.anuladas.cantidad
              ? [{
                  ...hoja('v-anuladas', `Anuladas (${a.anuladas.cantidad})`, a.anuladas.total, 'ban'),
                  tono: 'referencia' as const,
                  ayuda: 'Ventas anuladas: no suman.',
                  onVerDetalle: () => verDetalle('anuladas'),
                }]
              : []),
          ],
        },
        ...(Number(r.ingresos.otros.total)
          ? [
              {
                id: 'otros', plegado: true,
                etiqueta: `Otros ingresos (${a.otrosIngresos.cantidad})`,
                valor: r.ingresos.otros.total,
                onVerDetalle: () => verDetalle('ingresos'),
                hijos: [
                  hoja('o-efectivo', 'Efectivo', r.ingresos.otros.efectivo, 'money'),
                  hoja('o-qr', 'QR', r.ingresos.otros.qr, 'qrcode'),
                ],
              },
            ]
          : []),
        { ...hoja('descuentos', 'Descuentos (ref.)', r.ingresos.descuentos, 'tag'), tono: 'referencia', ayuda: 'Ya descontados de las ventas.' },
      ],
    },
    {
      id: 'egresos',
      etiqueta: 'Egresos',
      valor: r.egresos.total,
      tono: 'titulo',
      hijos: [
        {
          id: 'gastos', plegado: true,
          etiqueta: `Gastos (${a.gastos.cantidad})`,
          valor: g.total,
          onVerDetalle: () => verDetalle('gastos'),
          hijos: [
            hoja('g-efectivo', 'Efectivo', g.efectivo, 'money'),
            hoja('g-qr', 'QR', g.qr, 'qrcode'),
            ...(a.gastos.porCategoria.length
              ? [{ id: 'g-categorias', etiqueta: 'Por categoría', plegado: true, hijos: a.gastos.porCategoria.map((c) => hoja(`g-${c.nombre}`, `${c.nombre} (${c.cantidad})`, c.total, 'folder-open-o')) }]
              : []),
          ],
        },
        ...(r.egresos.compras.cantidad
          ? [{
              ...hoja('compras-caja', `Compras pagadas de la caja (${r.egresos.compras.cantidad})`, r.egresos.compras.total, 'truck'),
              onVerDetalle: () => verDetalle('compras'),
              ayuda: 'Pagos a proveedores con "Descontar de caja".',
              hijos: [
                hoja('c-efectivo', 'Efectivo', r.egresos.compras.efectivo, 'money'),
                hoja('c-qr', 'QR', r.egresos.compras.qr, 'qrcode'),
              ],
            }]
          : []),
        ...(a.compras.cantidad && !a.caja
          ? [{
              ...hoja('compras', `Compras de mercadería (${a.compras.cantidad})`, a.compras.total, 'truck'),
              tono: 'referencia' as const,
              ayuda: r.egresos.compras.cantidad ? 'Solo referencia: todo lo comprado hoy. Lo pagado con la caja ya está arriba.' : 'Solo referencia: no sale de la caja.',
            }]
          : []),
      ],
    },
    {
      id: 'saldo', plegado: true,
      etiqueta: 'Saldo neto',
      valor: r.saldo.total,
      tono: 'titulo',
      hijos: [
        { ...hoja('s-efectivo', 'Efectivo', r.saldo.efectivo, 'money'), tono: 'total' },
        { ...hoja('s-cuentas', 'QR', r.saldo.cuentas, 'qrcode'), tono: Number(r.saldo.cuentas) < 0 ? 'negativo' : undefined },
      ],
    },
  ];
}
