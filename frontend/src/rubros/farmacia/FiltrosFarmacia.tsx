import { CampoFiltro } from '@/shared/components/BarraFiltros';
import { MultiSelect } from '@/shared/components/MultiSelect';
import { useLaboratorios } from '@/features/catalogos/hooks';
export function FiltrosFarmacia({ valor, onCambiar }: { valor: number[]; onCambiar: (v: number[]) => void }) {
  const laboratorios = useLaboratorios();
  return (
    <CampoFiltro etiqueta="Laboratorio" id="f-laboratorio" ancho="md">
      <MultiSelect
        id="f-laboratorio"
        valor={valor}
        onCambiar={onCambiar}
        opciones={laboratorios.data?.map((l) => ({ valor: l.id, texto: l.nombre }))}
        cargando={laboratorios.isLoading}
      />
    </CampoFiltro>
  );
}
