import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';

/** Adaptadores que no sirven para que entren otras PCs (máquinas virtuales, WSL, VPN, Bluetooth…). */
const VIRTUALES = /vEthernet|VirtualBox|VMware|Hyper-V|WSL|Docker|Loopback|Bluetooth|vbox|virbr|veth|^br-|Tailscale|ZeroTier|VPN|TAP|TUN|Npcap/i;
/** Nombres típicos de la red real (se prueban primero). */
const PREFERIDOS = /Wi-?Fi|WLAN|Inal[aá]mbrica|Ethernet|^eth|^en\d|^wl/i;
/**
 * Rangos de adaptadores virtuales que Windows suele nombrar "Ethernet 2", "Ethernet 3"…
 * (VirtualBox Host-Only usa 192.168.56.x por defecto): se descartan, otras PCs no entran por ahí.
 */
const RANGOS_VIRTUALES = /^192\.168\.56\./;

export interface IpDeRed {
  adaptador: string;
  ip: string;
}

type Interfaces = ReturnType<typeof networkInterfaces>;

/**
 * IPv4 de esta PC por las que pueden entrar otras PCs de la red, la más probable primero.
 * Se descartan las internas (127.x), las automáticas sin red (169.254.x), los adaptadores virtuales
 * y el rango de VirtualBox Host-Only (192.168.56.x).
 */
export function ipsDeRed(interfaces: Interfaces = networkInterfaces(), principal?: string): IpDeRed[] {
  const lista: IpDeRed[] = [];
  for (const [adaptador, direcciones] of Object.entries(interfaces)) {
    if (VIRTUALES.test(adaptador)) continue;
    for (const d of direcciones ?? []) {
      if (d.family !== 'IPv4' || d.internal || d.address.startsWith('169.254.') || RANGOS_VIRTUALES.test(d.address)) continue;
      lista.push({ adaptador, ip: d.address });
    }
  }
  const puntaje = (r: IpDeRed) =>
    (r.ip === principal ? 2 : 0) + (PREFERIDOS.test(r.adaptador) ? 1 : 0);
  return lista.sort((a, b) => puntaje(b) - puntaje(a));
}

/**
 * IP de la red por la que esta PC sale hacia afuera (la del Wi-Fi o el cable de verdad).
 * No envía nada: "conectar" un socket UDP solo le pide al sistema la ruta a usar.
 * Sin red o sin ruta devuelve undefined.
 */
export function ipPrincipal(): Promise<string | undefined> {
  return new Promise((listo) => {
    const socket = createSocket('udp4');
    const terminar = (ip?: string) => {
      try {
        socket.close();
      } catch {
        /* ya cerrado */
      }
      listo(ip);
    };
    socket.on('error', () => terminar());
    try {
      socket.connect(53, '8.8.8.8', () => {
        try {
          terminar(socket.address().address);
        } catch {
          terminar();
        }
      });
    } catch {
      terminar();
    }
  });
}

/** "::ffff:172.30.4.205" -> "172.30.4.205" */
export function limpiarIp(direccion: string | undefined): string {
  return (direccion ?? '').replace(/^::ffff:/i, '');
}

export function esLocal(ip: string): boolean {
  return ip === '' || ip === '::1' || ip.startsWith('127.');
}

/** Arma "http://IP:PUERTO" (IPv6 va entre corchetes). */
export function origen(ip: string, puerto: number): string {
  return `http://${ip.includes(':') ? `[${ip}]` : ip}:${puerto}`;
}
