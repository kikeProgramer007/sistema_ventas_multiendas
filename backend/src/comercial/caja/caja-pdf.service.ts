import { Injectable } from '@nestjs/common';
import { dibujarTicketCaja } from './ticket-caja.service.js';
import { CajaService } from './caja.service.js';
import { TurnosService } from './turnos.service.js';
import type { UsuarioSesion } from '../../core/auth/auth.types.js';
import { ConfiguracionService } from '../../sistema/configuracion/configuracion.service.js';
import { DocumentoCarta } from '../../shared/utilidades/pdf/documento-carta.js';
import { aMonto } from '../../shared/utilidades/dinero.js';
import type { ArqueoQuery } from './caja.schemas.js';

/** Arqueo de caja imprimible (tamaño carta), para firmar al cerrar el turno. */
@Injectable()
export class CajaPdfService {
  constructor(
    private readonly caja: CajaService,
    private readonly turnos: TurnosService,
    private readonly configuracion: ConfiguracionService,
  ) {}

  /** Logo de la farmacia para el encabezado del PDF (null si no tiene). */
  private async logo() {
    return (await this.configuracion.logo())?.datos ?? null;
  }

  /** Comprobante de cierre de un turno de caja, para firmar. */
  async cierre(id: number, usuario: UsuarioSesion): Promise<Buffer> {
    const [t, farmacia] = await Promise.all([this.turnos.obtener(id, usuario), this.configuracion.obtener()]);
    const hora = (iso: string) => new Date(iso).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });
    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: `${t.abierta ? 'Estado' : 'Cierre'} de caja N° ${String(t.id).padStart(5, '0')}`,
      subtitulo: `${t.usuario.nombre} · Abierta ${hora(t.abiertaEn)}${t.cerradaEn ? ` · Cerrada ${hora(t.cerradaEn)}` : ' · Todavía abierta'}`,
      generadoPor: usuario.nombre,
    });
    pdf.resumen([
      { etiqueta: 'Total esperado', valor: `Bs ${miles(t.esperadoTotal)}` },
      { etiqueta: 'Fondo inicial total', valor: `Bs ${miles(t.fondoInicialTotal)}` },
      { etiqueta: 'Ventas', valor: String(t.ventas) },
      { etiqueta: 'Total vendido', valor: `Bs ${miles(t.total)}` },
      { etiqueta: 'Cobrado por QR', valor: `Bs ${miles(t.qr)}` },
      { etiqueta: 'Anuladas', valor: t.anuladas.cantidad ? `${t.anuladas.cantidad} (Bs ${miles(t.anuladas.total)})` : '0' },
    ]);
    pdf.seccion('Efectivo');
    const columnas = [{ titulo: 'Concepto', ancho: 0.7 }, { titulo: 'Monto (Bs)', ancho: 0.3, alinear: 'right' as const }];
    const filas = [
      ['Fondo inicial en efectivo', miles(t.montoInicial)],
      ['Ventas en efectivo', miles(t.efectivo)],
      ...(t.gastos.cantidad ? [[`Gastos pagados de la caja (${t.gastos.cantidad})`, `-${miles(t.gastos.total)}`]] : []),
      ...(t.compras.cantidad ? [[`Compras pagadas de la caja (${t.compras.cantidad})`, `-${miles(t.compras.total)}`]] : []),
      ['Efectivo esperado', miles(t.esperado)],
      ...(t.contado !== null ? [['Efectivo contado', miles(t.contado)]] : []),
    ];
    const dif = t.diferencia === null ? null : Number(t.diferencia);
    pdf.tabla(
      columnas,
      filas,
      dif === null ? undefined : [dif === 0 ? 'Cuadra exacto' : dif > 0 ? 'Sobrante' : 'Faltante', miles(Math.abs(dif).toFixed(2))],
    );
    const q = t.cuentaQr;
    pdf.seccion('Cuenta QR', 'Referencia: el dueño puede retirar de la cuenta cuando quiera.');
    pdf.tabla(
      columnas,
      [
        ['Saldo QR al abrir', miles(q.inicial)],
        ['Ventas por QR', miles(q.ventas)],
        ...(Number(q.otrosIngresos) ? [['Otros ingresos por QR', miles(q.otrosIngresos)]] : []),
        ...(Number(q.gastos) ? [['Gastos pagados por QR', `-${miles(q.gastos)}`]] : []),
        ...(Number(q.compras) ? [['Compras pagadas por QR', `-${miles(q.compras)}`]] : []),
      ],
      ['QR que debe haber en la cuenta', miles(q.esperado)],
    );
    if (t.observacion) pdf.parrafo(`Observación: ${t.observacion}`);
    pdf.firmas(['Entregué conforme', 'Recibí conforme']);
    return pdf.terminar();
  }

  async arqueo(query: ArqueoQuery, usuario: UsuarioSesion): Promise<Buffer> {
    const generadoPor = usuario.nombre;
    const [{ resumen: a, tablas, contado }, farmacia] = await Promise.all([this.caja.arqueoDetallado(query, usuario), this.configuracion.obtener()]);
    const vendedor = query.usuarioId ? a.porVendedor.find((v) => v.id === query.usuarioId)?.nombre : null;
    const [anio, mes, dia] = query.fecha.split('-').map(Number);
    const fechaTexto = new Date(anio, mes - 1, dia).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const pdf = new DocumentoCarta({
      farmacia,
      logo: await this.logo(),
      titulo: 'Arqueo de caja',
      subtitulo: a.caja
        ? `Caja N° ${String(a.caja.id).padStart(5, '0')} · ${a.caja.usuario.nombre}${a.caja.cerradaEn ? ' · Cerrada' : ' · Abierta'}`
        : `${fechaTexto}${vendedor ? ` · Vendedor: ${vendedor}` : ' · Todas las cajas'}`,
      generadoPor,
    });

    const { ingresos, egresos, saldo } = a.resumen;
    pdf.ticketLateral((doc) => dibujarTicketCaja(doc, {
      ultimoTicket: a.caja?.ultimoTicket ?? null,
      turno: {
        id: a.caja?.id ?? 0, usuario: a.caja?.usuario ?? usuario,
        abierta: !a.caja?.cerradaEn, abiertaEn: a.caja?.abiertaEn ?? null, cerradaEn: a.caja?.cerradaEn ?? null,
        ventas: a.ventas, anuladas: a.anuladas, fondoInicialTotal: ingresos.fondo.total,
        esperado: saldo.efectivo, esperadoTotal: saldo.total, cuentaQr: { esperado: saldo.cuentas },
        contado: contado === null ? null : aMonto(contado),
        diferencia: contado === null ? null : aMonto(contado - Math.round(Number(saldo.efectivo) * 100)),
        observacion: '',
      },
      ingresos: { ...ingresos, fondo: ingresos.fondo.efectivo, fondoQr: ingresos.fondo.qr },
      egresos, saldo,
    }, farmacia.nombre, true));

    for (const tabla of tablas) {
      const { columnas, filas, titulo, total } = tabla;
      const fondos = tabla.tipo === 'fondos';
      const venta = tabla.tipo === 'ventas';
      const compra = tabla.tipo === 'compras';
      if (venta) {
        pdf.seccion('Ventas por tipo');
        pdf.tabla(
          [{ titulo: 'Tipo', ancho: 0.7 }, { titulo: 'Total (Bs)', ancho: 0.3, alinear: 'right' }],
          [['Productos', a.productos], ['Servicios', a.servicios]],
          ['Total vendido', total],
        );
      }
      const encabezados = fondos || venta ? columnas.map((c) => c.titulo)
        : [compra ? 'Compra' : 'Fecha', compra ? 'Proveedor' : 'Concepto', 'Pago', 'Total (Bs)'];
      const anchos = fondos ? [0.12, 0.31, 0.19, 0.18, 0.2]
        : venta ? [0.14, 0.24, 0.19, 0.23, 0.20] : [0.21, 0.34, 0.24, 0.21];
      pdf.seccion(titulo);
      pdf.tabla(
        encabezados.map((nombre, i) => ({ titulo: nombre, ancho: anchos[i],
          alinear: i === encabezados.length - 1 || ((fondos || venta) && i >= 2) ? 'right' : 'left' })),
        filas.map((v) => {
          if (fondos || venta) return v;
          if (compra) return [v[0], v[2], v[3], v[5]];
          return [v[0], [v[1], v[2]].filter(Boolean).join(' · '), v[3], v[5]];
        }),
        venta ? ['Total', '', a.qr, a.efectivo, total]
          : ['Total', ...Array<string>(encabezados.length - 2).fill(''), total],
      );
    }
    pdf.terminarLateral();
    pdf.firmas(['Entregué conforme', 'Recibí conforme']);
    return pdf.terminar();
  }
}

function miles(monto: string): string {
  const [entero, decimales] = monto.split('.');
  return `${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimales ?? '00'}`;
}
