import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import type { ProductoForm } from '@/features/productos/schema';
import { Campo } from '@/shared/components/Campo';
import { perfil } from '@/features/tienda/perfil';
import { Compatibilidades } from './Compatibilidades';
import { CodigosEquivalentes } from './CodigosEquivalentes';
import './formulario-repuesto.css';

/** Partes comunes del formulario de producto que la ficha de Repuestos acomoda a su manera. */
interface Props {
  foto: ReactNode;
  codigo: ReactNode;
  nombre: ReactNode;
  tipo: ReactNode;
  presentacion: ReactNode;
  /** Precio de compra, precio de venta, ganancia y stock mínimo, en ese orden. */
  precios: ReactNode[];
  /** Lo que va debajo de los precios (ej. venta por empaque), si corresponde. */
  extra?: ReactNode;
}

// "parte" es el código de producto (ej. FJK-Q1).
const INFORMACION = [
  {
    key: 'parte',
    label: 'Código de producto',
    placeholder: 'Ej. FJK-Q1',
    max: 500,
  },
  {
    key: 'oem',
    label: 'Código OEM',
    placeholder: 'Código del fabricante original',
    max: 500,
  },
  { key: 'marca', label: 'Marca', placeholder: 'Ej. Fras-le', max: 500 },
  {
    key: 'medidas',
    label: 'Medidas internas (opcional)',
    placeholder: 'Ej. DIAMETRO 127 MM.',
    max: 200,
  },
  {
    key: 'procedencia',
    label: 'Procedencia',
    placeholder: 'Ej. Brasil',
    max: 500,
  },
] as const;

// Marca y procedencia van lado a lado: así la columna no obliga a bajar en una laptop.
const PAREJA: readonly string[] = ['marca', 'procedencia'];

function Panel({ icono, titulo, className = '', children }: { icono: string; titulo: string; className?: string; children: ReactNode }) {
  return (
    <section className={`formulario-repuesto-panel ${className}`}>
      <h5 className="formulario-repuesto-titulo">
        <i className={`ace-icon fa fa-${icono}`} aria-hidden="true" /> {titulo}
      </h5>
      {children}
    </section>
  );
}

/**
 * Ficha de un repuesto en tres columnas que entran en la pantalla de una laptop sin bajar:
 * foto y datos rápidos · información del producto · logística y compatibilidad; abajo, precios y stock.
 */
export function FormularioRepuesto({ foto, codigo, nombre, tipo, presentacion, precios, extra }: Props) {
  const { register } = useFormContext<ProductoForm>();
  const campo = ({ key, label, placeholder, max }: (typeof INFORMACION)[number]) => (
    <Campo key={key} id={`repuesto-${key}`} etiqueta={label}>
      <input id={`repuesto-${key}`} maxLength={max} placeholder={placeholder} className="form-control" {...register(`repuesto.${key}`)} />
    </Campo>
  );
  return (
    <div className="formulario-repuesto">
      <div className="formulario-repuesto-columnas">
        <div className="formulario-repuesto-panel formulario-repuesto-rapidos">
          <div className="formulario-repuesto-foto">{foto}</div>
          <h5 className="formulario-repuesto-titulo">
            <i className="ace-icon fa fa-bolt" aria-hidden="true" /> Datos rápidos
          </h5>
          {codigo}
          {tipo}
          {presentacion}
        </div>

        <Panel icono="cube" titulo="Información del producto">
          {nombre}
          {INFORMACION.filter((c) => !PAREJA.includes(c.key)).map(campo)}
          <div className="formulario-repuesto-pareja">{INFORMACION.filter((c) => PAREJA.includes(c.key)).map(campo)}</div>
        </Panel>

        <Panel icono="truck" titulo="Logística y compatibilidad">
          <Campo id="repuesto-ubicacion" etiqueta="Estante / ubicación">
            <input
              id="repuesto-ubicacion"
              maxLength={500}
              placeholder="Ej. Estante A2"
              className="form-control"
              {...register('repuesto.ubicacion')}
            />
          </Campo>
          <CodigosEquivalentes register={register} />
          {perfil.vehiculos ? <Compatibilidades /> : <input type="hidden" {...register('repuesto.aplicaciones')} />}
          <Campo id="repuesto-articulo" etiqueta="Descripción del artículo">
            <textarea
              id="repuesto-articulo"
              rows={3}
              maxLength={2000}
              className="form-control"
              placeholder="Descripción completa de la pieza: material, posición, características…"
              {...register('repuesto.articulo')}
            />
          </Campo>
        </Panel>
      </div>

      <Panel icono="archive" titulo="Precios y stock" className="formulario-repuesto-precios">
        <div className="formulario-repuesto-fila">
          {precios.map((p, i) => (
            <div key={i}>{p}</div>
          ))}
        </div>
        {extra}
      </Panel>
    </div>
  );
}
