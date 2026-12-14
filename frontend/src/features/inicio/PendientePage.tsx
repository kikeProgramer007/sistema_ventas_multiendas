// Pantallas que todavía no se migraron al sistema nuevo.
export function PendientePage() {
  return (
    <div className="alert alert-info">
      <i className="fa fa-wrench" aria-hidden="true" /> Esta sección se está migrando al sistema nuevo.
      Pronto estará disponible.
    </div>
  );
}

export function NoEncontradaPage() {
  return (
    <div className="alert alert-warning">
      <i className="fa fa-question-circle" aria-hidden="true" /> La página que buscas no existe.
    </div>
  );
}
