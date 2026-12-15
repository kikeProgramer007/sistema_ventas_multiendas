import {useQuery} from '@tanstack/react-query';
import {http} from '@/shared/api/http';
export type Version={etiqueta:string;modelo:{nombre:string;marca:{nombre:string}}|null;motor:string|null;desde:number|null;hasta:number|null;aplicaciones:{repuesto:{producto:{codigo:string;descripcion:string;existencia:number}}}[]};
export function useVehiculos(){return useQuery({queryKey:['vehiculos'],queryFn:()=>http<Version[]>('/vehiculos')})}

/** Años de la versión: "2018–2022", "2018 en adelante", "hasta 2015" o vacío. */
export function rangoAnios(desde: number | null, hasta: number | null) {
  if (desde && hasta) return desde === hasta ? String(desde) : `${desde}–${hasta}`;
  if (desde) return `${desde} en adelante`;
  if (hasta) return `hasta ${hasta}`;
  return '';
}

/** "Volvo FH · 2018 en adelante · D13A 460": marca y modelo, años y motor. */
export function nombreVersion(v: Version) {
  if (!v.modelo) return v.etiqueta;
  return [`${v.modelo.marca.nombre} ${v.modelo.nombre}`, rangoAnios(v.desde, v.hasta), v.motor].filter(Boolean).join(' · ');
}
