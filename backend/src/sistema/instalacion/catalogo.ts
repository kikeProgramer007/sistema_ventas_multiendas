/** Formato del archivo que generan exportar-catalogo e importar-catalogo. */
export interface Catalogo {
  formato: 1;
  exportado: string;
  versiones: { etiqueta: string; marca: string | null; modelo: string | null; motor: string | null; desde: number | null; hasta: number | null }[];
  marcas: string[];
  ubicaciones: string[];
  productos: {
    codigo: string;
    descripcion: string;
    precioCentavos: number;
    precioCompraCentavos: number;
    existencia: number;
    stockMinimo: number;
    unidadesPorTira: number;
    precioTiraCentavos: number | null;
    empaque: string;
    presentacion: { nombre: string; nombreCorto: string };
    tipo: string;
    imagen: { tipo: string; base64: string } | null;
    repuesto: {
      marca: string | null;
      ubicacion: string | null;
      parte: string;
      oem: string;
      procedencia: string;
      medidas: string;
      articulo: string;
      referencias: string[];
      aplicaciones: string[];
    } | null;
  }[];
}
