import { describe, expect, it } from 'vitest';
import { esLocal, ipsDeRed, limpiarIp, origen } from './red.js';

const ip = (address: string, internal = false) =>
  ({ address, family: 'IPv4', internal, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: `${address}/24` }) as const;

describe('ipsDeRed', () => {
  it('descarta internas, 169.254 y adaptadores virtuales; el Wi-Fi va primero', () => {
    const lista = ipsDeRed({
      'Loopback Pseudo-Interface 1': [ip('127.0.0.1', true)],
      'VirtualBox Host-Only Network': [ip('192.168.56.1')],
      'vEthernet (WSL (Hyper-V firewall))': [ip('172.21.160.1')],
      'Conexión de área local* 2': [ip('169.254.10.4')],
      'Red corporativa': [ip('10.176.172.30')],
      'Wi-Fi': [ip('172.30.4.205')],
    });
    expect(lista.map((r) => r.ip)).toEqual(['172.30.4.205', '10.176.172.30']);
  });

  it('VirtualBox con nombre genérico ("Ethernet 2") se descarta; la de la ruta principal va primero', () => {
    const interfaces = {
      'Ethernet 2': [ip('192.168.56.1')],
      'Wi-Fi': [ip('172.30.4.205')],
      'Ethernet 3': [ip('10.176.172.30')],
    };
    expect(ipsDeRed(interfaces).map((r) => r.ip)).toEqual(['172.30.4.205', '10.176.172.30']);
    expect(ipsDeRed(interfaces, '10.176.172.30')[0].ip).toBe('10.176.172.30');
  });
});

describe('utilidades de dirección', () => {
  it('limpia IPv4 mapeadas en IPv6 y reconoce localhost', () => {
    expect(limpiarIp('::ffff:172.30.4.205')).toBe('172.30.4.205');
    expect(esLocal('127.0.0.1')).toBe(true);
    expect(esLocal('::1')).toBe(true);
    expect(esLocal('172.30.4.205')).toBe(false);
  });

  it('arma la dirección (IPv6 entre corchetes)', () => {
    expect(origen('172.30.4.205', 3000)).toBe('http://172.30.4.205:3000');
    expect(origen('fe80::1', 3080)).toBe('http://[fe80::1]:3080');
  });
});
