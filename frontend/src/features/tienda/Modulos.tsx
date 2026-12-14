import { Widget } from '@/shared/components/Widget';
import { Interruptor } from '@/shared/components/Interruptor';
import { useState } from 'react';
import { http } from '@/shared/api/http';
import { perfil, predeterminados } from './perfil';
import { modulos } from '@/config/modulos';
import { funcionalidades } from '@/config/funcionalidades';
const etiquetas = { ...modulos, ...funcionalidades };
type Clave = keyof typeof etiquetas;
export function Modulos({ otrosCambios }: { otrosCambios: boolean }) {
  const { rubro, ...inicial } = perfil;
  const [datos, set] = useState(inicial);
  const [error, avisar] = useState('');
  const [ocupado, esperar] = useState(false);
  async function guardar() {
    esperar(true);
    try {
      await http('/tienda', { method: 'PUT', body: datos });
      location.reload();
    } catch (e) {
      avisar((e as Error).message);
      esperar(false);
    }
  }
  const campo = (k: Clave) => (
    <div className="form-group" key={k}>
      <Interruptor
        id={'opcion-' + k}
        etiqueta={etiquetas[k]}
        checked={datos[k]}
        onChange={() => set({ ...datos, [k]: !datos[k] })}
      />
    </div>
  );
  const cambios = (Object.keys(datos) as (keyof typeof datos)[]).some((k) => datos[k] !== inicial[k]);
  return (
    <>
      <div className="row">
        <div className="col-sm-4">
          <Widget icono="th-large" titulo={'Módulos · ' + (rubro === 'REPUESTOS' ? 'Venta de repuestos' : 'Farmacia')}>
            {(Object.keys(modulos) as Clave[]).map(campo)}
          </Widget>
        </div>
        <div className="col-sm-4">
          <Widget icono="cubes" titulo="Productos e inventario">
            {campo('vencimientos')}
            {campo('empaques')}
            {rubro === 'REPUESTOS' && campo('vehiculos')}
          </Widget>
        </div>
        <div className="col-sm-4">
          <Widget icono="file-text-o" titulo="Cotizaciones">
            {datos.cotizaciones ? (
              <>
                {campo('sinStock')}
                <label htmlFor="validez-cot">Validez inicial en días</label>
                <input
                  id="validez-cot"
                  className="form-control"
                  type="number"
                  min={1}
                  max={365}
                  value={datos.diasCotizacion || ''}
                  onChange={(e) => set({ ...datos, diasCotizacion: Number(e.target.value) })}
                />
              </>
            ) : (
              <p className="text-muted">Activa Cotizaciones para configurar la vigencia y el stock.</p>
            )}
          </Widget>
        </div>
      </div>
      {otrosCambios && (
        <p className="text-warning">
          Guarda o descarta los cambios de las otras pestañas antes de aplicar la personalización.
        </p>
      )}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <div className="form-actions-bar">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={
            !cambios ||
            otrosCambios ||
            ocupado ||
            !Number.isInteger(datos.diasCotizacion) ||
            datos.diasCotizacion < 1 ||
            datos.diasCotizacion > 365
          }
          onClick={() => void guardar()}
        >
          <i className="ace-icon fa fa-check" /> Guardar y recargar
        </button>
        <button type="button" className="btn btn-sm btn-default" onClick={() => set(predeterminados)}>
          <i className="ace-icon fa fa-undo" /> Restaurar valores del rubro
        </button>
        {cambios && (
          <button className="btn btn-sm btn-default" onClick={() => set(inicial)}>
            Descartar
          </button>
        )}
      </div>
    </>
  );
}
