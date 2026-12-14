import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { Infobox } from '@/shared/components/Infobox';
import { Widget } from '@/shared/components/Widget';
import { AlertaError } from '@/shared/components/AlertaError';
import { CampoPeriodo } from '@/shared/components/CampoPeriodo';
import { GraficoLineas } from '@/shared/components/graficos/GraficoLineas';
import { GraficoTorta } from '@/shared/components/graficos/GraficoTorta';
import { PERIODOS, textoPeriodo, type Periodo } from '@/shared/utils/periodos';
import { useTableroVentas, type AlcanceTablero, type TableroVentas } from './tablero';

const COLOR_PAGO = { efectivo: '#68BC31', qr: '#2091CF' } as const;
const NOMBRE_PAGO = { efectivo: 'Efectivo', qr: 'QR' } as const;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

const dos = (n: number) => String(n).padStart(2, '0');
const fechaCorta = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });

// El administrador inicia con el día completo aunque tenga caja propia.
export function FlujoVentas() {
  const { puede, usuario } = useAuth();
  const verTodo = puede('ventas') || puede('arqueo');
  const [periodo, setPeriodo] = useState<Periodo>(() => PERIODOS.hoy());
  const [alcance, setAlcance] = useState<AlcanceTablero>(() =>
    usuario?.esAdmin ? { alcance: 'periodo', ...periodo } : { alcance: 'caja' },
  );
  const { data: t, error, isFetching } = useTableroVentas(alcance, true);

  const elegirPeriodo = (p: Periodo) => {
    setPeriodo(p);
    const hoy = PERIODOS.hoy().hasta;
    setAlcance({ alcance: 'periodo', desde: p.desde || '2020-01-01', hasta: p.hasta || hoy });
  };

  return (
    <>
      <div className="flujo-encabezado">
        <h4 className="header smaller lighter blue flujo-titulo">
          <i className="ace-icon fa fa-line-chart" aria-hidden="true" /> Flujo de ventas
          <small>{t ? ` ${descripcion(t, periodo)}` : ''}</small>
          {isFetching && <i className="ace-icon fa fa-spinner fa-spin text-muted margin-left-5" aria-hidden="true" />}
        </h4>
        {verTodo && (
          <div className="flujo-selector">
            <button type="button" className={`btn btn-sm ${alcance.alcance === 'caja' ? 'btn-primary' : 'btn-white btn-default'}`} aria-pressed={alcance.alcance === 'caja'} onClick={() => setAlcance({ alcance: 'caja' })}>
              <i className="ace-icon fa fa-inbox" aria-hidden="true" /> Caja actual
            </button>
            <div className={`flujo-periodo${alcance.alcance === 'periodo' ? ' activo' : ''}`}>
              <CampoPeriodo valor={alcance.alcance === 'periodo' ? periodo : { desde: '', hasta: '' }} onCambiar={elegirPeriodo} />
            </div>
          </div>
        )}
      </div>

      {error && <AlertaError error={error} />}
      {t?.aviso && (
        <div className="alert alert-info alerta-compacta">
          <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> {t.aviso}
        </div>
      )}

      <div className="infobox-container fila-indicadores">
        <Infobox
          color="green"
          barras={t && { valores: t.tendencia.map((d) => Number(d.total)), titulos: t.tendencia.map((d) => `${DIAS[new Date(`${d.dia}T12:00`).getDay()]} ${fechaCorta(d.dia)}: Bs ${d.total}`) }}
          icono="money"
          valor={t && `Bs ${t.resumen.total}`}
          titulo="Vendido"
          ayuda="Total vendido en el período."
        />
        <Infobox color="blue" icono="shopping-cart" valor={t?.resumen.ventas} titulo={t?.resumen.anuladas ? `Ventas (${t.resumen.anuladas} anuladas)` : 'Ventas'} ayuda="Cantidad de ventas del período." />
        <Infobox color="orange" icono="ticket" valor={t && `Bs ${t.resumen.ticketPromedio}`} titulo="Ticket promedio" ayuda="Promedio por venta." />
        <Infobox color="blue2" icono="money" valor={t && `Bs ${t.resumen.cobradoEfectivo}`} titulo="Cobrado en efectivo" ayuda="Todo lo cobrado en efectivo, incluida la parte en efectivo de las ventas mixtas." />
        <Infobox color="purple" icono="qrcode" valor={t && `Bs ${t.resumen.cobradoQr}`} titulo="Cobrado por QR" ayuda="Todo lo cobrado por QR, incluida la parte por QR de las ventas mixtas." />
      </div>

      <div className="row">
        <div className="col-md-8">
          <Widget titulo={t?.agrupado === 'dia' ? 'Ventas por día' : 'Ventas por hora'} icono="signal">
            {t ? (
              t.resumen.ventas === 0 ? (
                <p className="grafico-vacio">Todavía no hay ventas {t.tipo === 'caja' ? 'en esta caja' : 'en este período'}.</p>
              ) : (
                <GraficoLineas
                  puntos={t.serie.map((p) => {
                    const [dia, hora] = p.clave.split('T');
                    return {
                      etiqueta: t.agrupado === 'hora' ? `${hora}:00` : fechaCorta(dia),
                      detalle: t.agrupado === 'hora' ? `${fechaCorta(dia)} de ${hora}:00 a ${dos(Number(hora) + 1)}:00` : `${DIAS[new Date(`${dia}T12:00`).getDay()]} ${fechaCorta(dia)}`,
                      valor: Number(p.total),
                      extra: `${p.ventas} venta${p.ventas === 1 ? '' : 's'}`,
                    };
                  })}
                />
              )
            ) : (
              <div className="grafico-cargando" />
            )}
          </Widget>
        </div>
        <div className="col-md-4">
          <Widget titulo="Formas de pago" icono="pie-chart">
            {t ? (
              <GraficoTorta
                porciones={t.porPago.map((p) => ({
                  etiqueta: NOMBRE_PAGO[p.metodo],
                  valor: Number(p.total),
                  color: COLOR_PAGO[p.metodo],
                  detalle: `${p.ventas} venta${p.ventas === 1 ? '' : 's'}${p.mixtas ? ` (${p.mixtas} mixta${p.mixtas === 1 ? '' : 's'})` : ''}`,
                }))}
              />
            ) : (
              <div className="grafico-cargando" />
            )}
          </Widget>
        </div>
      </div>
    </>
  );
}

function descripcion(t: TableroVentas, periodo: Periodo) {
  if (t.tipo === 'caja') {
    return t.cajas.length === 1
      ? `· Caja de ${t.cajas[0].usuario}, abierta a las ${horaDe(t.cajas[0].abiertaEn)} (fondo Bs ${t.cajas[0].fondo})`
      : `· ${t.cajas.length} cajas abiertas (${t.cajas.map((c) => c.usuario).join(', ')})`;
  }
  if (t.tipo === 'hoy') return '· Hoy';
  return `· ${textoPeriodo(periodo)} (todas las cajas)`;
}
