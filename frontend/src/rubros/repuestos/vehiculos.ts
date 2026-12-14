import {useQuery} from '@tanstack/react-query';
import {http} from '@/shared/api/http';
export type Version={etiqueta:string;modelo:{nombre:string;marca:{nombre:string}}|null;motor:string|null;desde:number|null;hasta:number|null;aplicaciones:{repuesto:{producto:{codigo:string;descripcion:string;existencia:number}}}[]};
export function useVehiculos(){return useQuery({queryKey:['vehiculos'],queryFn:()=>http<Version[]>('/vehiculos')})}
