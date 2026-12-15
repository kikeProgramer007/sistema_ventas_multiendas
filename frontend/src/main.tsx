import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Plantilla Ace Admin 1.4 (Bootstrap 3) + estilos propios de la farmacia.
import './styles/ace/css/bootstrap.min.css';
import './styles/ace/font-awesome/css/font-awesome.min.css';
import './styles/ace/css/bootstrap-datepicker3.min.css';
import './styles/ace/css/ace.min.css';
import './styles/ace/css/ace-skins.min.css';
import './styles/ace/css/ace-rtl.min.css';
import './styles/farmacia.css';
import './styles/app.css';
import './styles/tema-compacto.css';
import './styles/ajustes-ace.css';
import './styles/tema-verde.css';
import './styles/modo-oscuro.css';
import './styles/responsivo.css';
import { cargarPerfil } from './features/tienda/perfil';
import { Registro } from './features/instalacion/Registro';
import { LimiteError } from './shared/components/LimiteError';
import { aplicarTema, temaGuardado } from './shared/utils/tema';
import { aplicarSkin, leerAjustes } from './shared/utils/ajustesAce';
import { aplicarIconoPestana } from './features/configuracion/iconoPestana';

// El tema se aplica antes de dibujar, para que no "parpadee" en blanco al abrir.
aplicarTema(temaGuardado());
aplicarSkin(leerAjustes().skin);

const root = createRoot(document.getElementById('root')!);
async function iniciar() {
  try {
    if (!(await cargarPerfil())) {
      aplicarIconoPestana(null);
      root.render(<Registro />);
      return;
    }
    const { App } = await import('./app/App');
    root.render(
      <StrictMode>
        <LimiteError>
          <App />
        </LimiteError>
      </StrictMode>,
    );
  } catch {
    root.render(
      <main className="alta">
        <div>
          <h3>No se pudo iniciar el sistema</h3>
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>
      </main>,
    );
  }
}
void iniciar();
