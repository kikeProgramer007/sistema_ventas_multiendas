import { descargarCsv } from '@/shared/utils/csv';
import { GraficoColumnas } from '@/shared/components/GraficoColumnas';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { useReporteHoras } from './hooks';
import { SelectorPeriodo } from './SelectorPeriodo';
import { usePeriodo } from './usePeriodo';
import { AlertaError } from '@/shared/components/AlertaError';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const rangoHora = (h: number) => `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`;

/** Color del mapa de calor: un solo tono (azul de Ace), más oscuro = más ventas. */
function colorCelda(valor: number, maximo: number) {
  if (!valor || !maximo) return undefined;
  const t = valor / maximo;
  return { background: `rgba(39, 123, 182, ${0.12 + t * 0.78})`, color: t > 0.55 ? '#fff' : '#1d3d57' };
}

// Hora pico: a qué horas y qué días se vende más (para decidir cuándo poner un ayudante).
export function ReporteHoras() {
  const periodo = usePeriodo('30dias');
  const { data, isFetching, error } = useReporteHoras(periodo.desde, periodo.hasta);

  // Solo las horas con movimiento (y al menos de 7 a 21) para que el mapa sea legible.
  const conVentas = data?.horas.filter((h) => h.ventas > 0).map((h) => h.hora) ?? [];
  const desdeH = Math.min(7, ...conVentas);
  const hastaH = Math.max(21, ...conVentas);
  const horas = Array.from({ length: hastaH - desdeH + 1 }, (_, i) => desdeH + i);
  const maximo = Math.max(0, ...(data?.matriz.flat() ?? []));

  return (
    <>
      <SelectorPeriodo estado={periodo} cargando={isFetching} />
      {error && <AlertaError error={error} />}

      <div className="infobox-container fila-indicadores">
        <Infobox color="orange" icono="clock-o" valor={data?.pico ? rangoHora(data.pico.hora) : data ? '—' : undefined}
          titulo={data?.pico ? `Hora pico · ${data.pico.promedioVentas} ventas por día` : 'Hora pico'}
          ayuda="Hora con más ventas." />
        <Infobox color="blue" icono="calendar" valor={data?.diaPico ? DIAS[data.diaPico.dia] : data ? '—' : undefined}
          titulo={data?.diaPico ? `Día más movido · ${data.diaPico.promedio} ventas en promedio` : 'Día más movido'}
          ayuda="Día con más movimiento." />
        <Infobox color="grey" icono="shopping-cart" valor={data?.totalVentas} titulo={`Ventas en ${data?.periodo.dias ?? '…'} días`} ayuda="Ventas en el período." />
      </div>

      <Widget titulo="Ventas por día de la semana y hora" icono="th" sinRelleno
        acciones={
          <button type="button" className="btn-enlace" disabled={!data}
            onClick={() => data && descargarCsv(`hora_pico_${periodo.desde}_a_${periodo.hasta}`, ['Día', ...horas.map(rangoHora)], data.matriz.map((fila, d) => [DIAS[d], ...horas.map((h) => fila[h])]))}>
            <i className="ace-icon fa fa-download" aria-hidden="true" /> CSV
          </button>
        }>
        <div className="table-responsive">
          <table className="mapa-calor" aria-label="Cantidad de ventas por día y hora">
            <thead>
              <tr><th />{horas.map((h) => <th key={h} scope="col">{h}h</th>)}</tr>
            </thead>
            <tbody>
              {DIAS.map((dia, d) => (
                <tr key={dia}>
                  <th scope="row">{dia.slice(0, 3)}</th>
                  {horas.map((h) => {
                    const v = data?.matriz[d][h] ?? 0;
                    return (
                      <td key={h} style={colorCelda(v, maximo)} title={`${dia} ${rangoHora(h)}: ${v} ${v === 1 ? 'venta' : 'ventas'}`}>
                        {v || ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nota-arqueo text-muted">Más oscuro = más ventas. Pasa el mouse sobre una celda para ver el detalle.</p>
      </Widget>

      <Widget titulo="Promedio de ventas por hora (por día)" icono="bar-chart" sinRelleno>
        <div className="padding-grafico">
          {data && (
            <GraficoColumnas
              descripcion="Promedio de ventas por hora del día"
              alto={200}
              formatoEje={(v) => (Math.round(v * 10) / 10).toString()}
              datos={horas.map((h) => {
                const x = data.horas[h];
                return { clave: String(h), etiqueta: `${h}h`, valor: x.promedioVentas, detalle: `${rangoHora(h)} · ${x.promedioVentas} ventas por día · Bs ${x.total} en el período` };
              })}
            />
          )}
        </div>
      </Widget>
    </>
  );
}
