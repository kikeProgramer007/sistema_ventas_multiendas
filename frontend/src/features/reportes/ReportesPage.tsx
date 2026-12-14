import {ReporteCotizaciones} from './ReporteCotizaciones';
import {perfil} from '../tienda/perfil';
import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { ReporteCierres } from './ReporteCierres';
import { ReporteVentas } from './ReporteVentas';
import { ReporteMensual } from './ReporteMensual';
import { ReporteHoras } from './ReporteHoras';
import { ReporteRotacion } from './ReporteRotacion';
import { ReporteInventario } from './ReporteInventario';
import { ReporteProductosVendidos } from './ReporteProductosVendidos';
import { ReporteDetalleVentas } from './ReporteDetalleVentas';

const PESTANAS = [
  {id:'cotizaciones',icono:'file-text-o',texto:'Cotizaciones',componente:ReporteCotizaciones},
  { id: 'ventas', icono: 'line-chart', texto: 'Ventas', componente: ReporteVentas },
  { id: 'detalle', icono: 'list-ol', texto: 'Reporte de ventas', componente: ReporteDetalleVentas },
  { id: 'cierres', icono: 'lock', texto: 'Cierres de caja', componente: ReporteCierres },
  { id: 'vendidos', icono: 'list-alt', texto: 'Vendidos', componente: ReporteProductosVendidos },
  { id: 'mensual', icono: 'calendar', texto: 'Por mes', componente: ReporteMensual },
  { id: 'horas', icono: 'clock-o', texto: 'Hora pico', componente: ReporteHoras },
  { id: 'rotacion', icono: 'refresh', texto: 'Rotación', componente: ReporteRotacion },
  { id: 'inventario', icono: 'cubes', texto: 'Inventario', componente: ReporteInventario },
] as const;

type Pestana = (typeof PESTANAS)[number]['id'];

// Reportes con pestañas (nav-tabs de Ace).
export function ReportesPage() {
  const [pestana, setPestana] = useState<Pestana>('ventas');
  const { puede } = useAuth();
  const visibles = PESTANAS.filter(p=>p.id==='cotizaciones'?perfil.cotizaciones&&puede('cotizaciones'):p.id!=='cierres'||puede('arqueo'));
  const activa = visibles.find((p) => p.id === pestana) ?? visibles[0];
  const Actual = activa.componente;
  return (
    <>
      <ul className="nav nav-tabs pestanas-reporte" role="tablist">
        {visibles.map(({ id, icono, texto }) => (
          <li key={id} className={activa.id === id ? 'active' : undefined} role="presentation">
            <a href={`#${id}`} role="tab" aria-label={texto} aria-selected={activa.id === id} onClick={(e) => { e.preventDefault(); setPestana(id); }}>
              <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> <span className="texto-pestana">{texto}</span>
            </a>
          </li>
        ))}
      </ul>
      <div className="contenido-pestana" role="tabpanel">
        <Actual />
      </div>
    </>
  );
}
