import { Modal } from './Modal';

// Foto ampliada (ej: al hacer clic en la miniatura de un producto en la venta).
export function VisorImagen({ src, titulo, onCerrar }: { src: string; titulo: string; onCerrar: () => void }) {
  return (
    <Modal abierto tamano="sm" icono="picture-o" titulo={titulo} onCerrar={onCerrar}>
      <div className="visor-imagen">
        <img src={src} alt={titulo} />
      </div>
    </Modal>
  );
}
