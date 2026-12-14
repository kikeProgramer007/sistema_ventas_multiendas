import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { turnosApi } from '@/features/caja/turnos';
import { aMonto } from '@/features/ventas/dinero';
import { http } from '@/shared/api/http';
import { useListado } from '@/shared/hooks/useListado';
import { consulta, descargarArchivo, exportar, nombreConFecha } from '@/shared/utils/exportar';
import { notificar } from '@/shared/utils/notificar';
import { paginarLocal } from '@/shared/utils/paginarLocal';
import { Infobox } from '@/shared/components/Infobox';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { TablaPaginada, valorDeColumna, type Columna } from '@/shared/components/TablaPaginada';
import { Widget } from '@/shared/components/Widget';
import { ReportePdfModal } from './ReportePdfModal';
import { SelectorPeriodo } from './SelectorPeriodo';
import { usePeriodo } from './usePeriodo';

// Todos los importes de este reporte se reciben en centavos.
interface Cierre {
  id: number;
  cajero: string;
  apertura: string;
  cierre: string;
  ingresos: number;
  egresos: number;
  saldoNeto: number;
  esperado: number | null;
  esperadoQr: number;
  contado: number | null;
  diferencia: number | null;
  observacion: string;
}

interface Reporte {
  cierres: Cierre[];
  cajeros: { id: number; nombre: string }[];
  totales: { vendido: number; egresos: number; flujo: number };
  cuadrados: number;
  faltantes: number;
  sobrantes: number;
  recortado: boolean;
}

const fechaHora = new Intl.DateTimeFormat('es-BO', {
  day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const numero = (id: number) => String(id).padStart(5, '0');
const monto = (v: number | null) => v === null ? '—' : aMonto(v);
const totalConQr = (total: number | null, qr: number) => total === null ? '—' : (
  <span title={`Efectivo Bs ${monto(total - qr)} · QR Bs ${monto(qr)}`}>{monto(total)}</span>
);
const ruta = '/reportes/cierres';

export function ReporteCierres() {
  const { usuario } = useAuth();
  const periodo = usePeriodo('7dias');
  const lista = useListado(10, { campo: 'cierre', dir: 'desc' });
  const [usuarioIds, setUsuarios] = useState<number[]>([]);
  const [resultado, setResultado] = useState('todos');
  const [pdf, setPdf] = useState<Cierre | 'reporte' | null>(null);
  const [bajando, setBajando] = useState(false);
  const cambiarFechas = () => {
    setUsuarios([]);
    lista.reiniciarPagina();
  };
  const params = { desde: periodo.desde, hasta: periodo.hasta, usuarioIds, resultado, q: lista.parametros.q };
  const { data, error, isFetching } = useQuery({
    queryKey: ['ventas', 'cierres', usuario?.id, params],
    queryFn: ({ signal }) => http<Reporte>(ruta + consulta(params), { signal }),
  });
  const columnas: Columna<Cierre>[] = [
    { titulo: 'Caja', orden: 'id', valorOrden: (c) => c.id, celda: (c) =>
      <button className="arbol-valor-enlace" type="button" onClick={() => setPdf(c)}>{numero(c.id)}</button> },
    { titulo: 'Cajero', orden: 'cajero', valorOrden: (c) => c.cajero, celda: (c) => c.cajero },
    { titulo: 'Apertura', orden: 'apertura', valorOrden: (c) => c.apertura, celda: (c) => fechaHora.format(new Date(c.apertura)), ocultarEnMovil: true },
    { titulo: 'Cierre', orden: 'cierre', valorOrden: (c) => c.cierre, celda: (c) => fechaHora.format(new Date(c.cierre)) },
    { titulo: 'Ingresos', orden: 'ingresos', valorOrden: (c) => c.ingresos, celda: (c) => monto(c.ingresos), className: 'text-right' },
    { titulo: 'Egresos', orden: 'egresos', valorOrden: (c) => c.egresos, celda: (c) => monto(c.egresos), className: 'text-right' },
    { titulo: 'Saldo neto', orden: 'saldoNeto', valorOrden: (c) => c.saldoNeto, celda: (c) => <strong>{monto(c.saldoNeto)}</strong>, className: 'text-right' },
    { titulo: 'Esperado', orden: 'esperado', valorOrden: (c) => c.esperado, celda: (c) =>
      totalConQr(c.esperado, c.esperadoQr), className: 'text-right', ocultarEnMovil: true },
    { titulo: 'Contado', orden: 'contado', valorOrden: (c) => c.contado, celda: (c) => totalConQr(c.contado, c.esperadoQr), className: 'text-right', ocultarEnMovil: true },
    { titulo: 'Diferencia', orden: 'diferencia', valorOrden: (c) => c.diferencia, className: 'text-right', celda: ({ diferencia: d }) =>
      d === null ? '—' : <strong className={d === 0 ? 'green' : d < 0 ? 'red' : 'blue'}>{d === 0 ? 'Cuadra' : (d > 0 ? '+' : '') + monto(d)}</strong> },
    { titulo: 'Ticket', className: 'text-center', celda: (c) =>
      <button type="button" className="btn-icono" aria-label={`Ver ticket de caja ${numero(c.id)}`} onClick={() => setPdf(c)}><i className="fa fa-print" /></button> },
  ];
  const excel = async () => {
    setBajando(true);
    try {
      descargarArchivo(await exportar(ruta + '/exportar', 'excel', params), nombreConFecha('cierres-caja') + '.xlsx');
    } catch (error) {
      notificar.error(error);
    } finally {
      setBajando(false);
    }
  };
  return (
    <>
      <SelectorPeriodo incluirHoy cargando={isFetching} estado={{
        ...periodo,
        setPeriodo: (valor) => {
          if (valor !== periodo.periodo) cambiarFechas();
          periodo.setPeriodo(valor);
        },
        setRango: (valor) => { cambiarFechas(); periodo.setRango(valor); },
      }}>
        {usuario?.esAdmin && <div className="filtro-vendedor-vendido">
          <MultiSelect id="cierres-cajero" valor={usuarioIds} placeholder="Todos los cajeros" buscador
            opciones={data?.cajeros.map((c) => ({ valor: c.id, texto: c.nombre }))}
            onCambiar={(ids) => { setUsuarios(ids); lista.reiniciarPagina(); }} />
        </div>}
        <div className="filtro-vendedor-vendido">
          <select className="form-control input-sm" aria-label="Resultado del cierre" value={resultado}
            onChange={(e) => { setResultado(e.target.value); lista.reiniciarPagina(); }}>
            <option value="todos">Todos los resultados</option>
            <option value="cuadra">Cuadra</option>
            <option value="faltante">Con faltante</option>
            <option value="sobrante">Con sobrante</option>
          </select>
        </div>
      </SelectorPeriodo>
      {data && <div className="infobox-container fila-indicadores indicadores-cierres">
        <Infobox color="blue" icono="lock" titulo="Cierres" valor={String(data.cierres.length)} />
        <Infobox color="green" icono="check-circle" titulo="Cuadrados" valor={String(data.cuadrados)} />
        <Infobox color="green" icono="shopping-cart" titulo="Total vendido" valor={'Bs ' + monto(data.totales.vendido)} />
        <Infobox color="orange" icono="credit-card" titulo="Egresos" valor={'Bs ' + monto(data.totales.egresos)} ayuda="Gastos y compras pagadas desde caja, en efectivo o por QR." />
        <Infobox color="blue" icono="exchange" titulo="Flujo del período" valor={'Bs ' + monto(data.totales.flujo)}
          ayuda="Ventas y otros ingresos menos egresos. Excluye los fondos iniciales de cada turno." />
        <Infobox color="red" icono="minus-circle" titulo="Faltantes" valor={'Bs ' + monto(data.faltantes)} />
        <Infobox color="purple" icono="plus-circle" titulo="Sobrantes" valor={'Bs ' + monto(data.sobrantes)} />
      </div>}
      <Widget titulo="Cierres de caja · Por fecha de cierre · Importes en Bs" icono="lock" sinRelleno acciones={<>
        <button type="button" className="btn-enlace" disabled={!data?.cierres.length} onClick={() => setPdf('reporte')}><i className="fa fa-file-pdf-o" /> PDF</button>
        <button type="button" className="btn-enlace" disabled={bajando || !data?.cierres.length} onClick={() => void excel()}><i className="fa fa-file-excel-o" /> Excel</button>
      </>}>
        <div className="nota-arqueo text-muted">Esperado y Contado incluyen el mismo saldo QR del sistema. La diferencia corresponde al efectivo. El flujo excluye los fondos iniciales.</div>
        {data?.recortado && <div className="alert alert-warning">Se muestran y suman los 10 000 cierres más recientes. Acorta el período para ver el resto.</div>}
        <TablaPaginada columnas={columnas} claveFila={(c) => c.id} cargando={isFetching} error={error}
          resultado={paginarLocal(data?.cierres, { ...lista.parametros, q: '' }, () => '', valorDeColumna(columnas))}
          busqueda={lista.busqueda} onBuscar={lista.setBusqueda} orden={lista.orden} onOrdenar={lista.ordenar}
          porPagina={lista.parametros.porPagina} onCambiarPorPagina={lista.setPorPagina} onCambiarPagina={lista.setPagina} />
      </Widget>
      {pdf && <ReportePdfModal titulo={pdf === 'reporte' ? 'Cierres de caja' : `Caja N.º ${numero(pdf.id)} · ${pdf.cajero}`}
        nombreArchivo={pdf === 'reporte' ? nombreConFecha('cierres-caja') + '.pdf' : `caja_${pdf.id}.pdf`}
        cargar={() => pdf === 'reporte' ? exportar(ruta + '/exportar', 'pdf', params) : turnosApi.ticket(pdf.id)}
        onCerrar={() => setPdf(null)} />}
    </>
  );
}
