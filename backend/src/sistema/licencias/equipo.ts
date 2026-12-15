import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const ejecutar = promisify(execFile);

/**
 * Código de equipo: XXXX-XXXX-XXXX-XXXX.
 * Sale del identificador de la placa madre (no cambia al formatear Windows ni al actualizar el sistema).
 * Es una huella: no revela el identificador original.
 */
export async function codigoEquipo(): Promise<string> {
  const id = process.env.LICENCIA_EQUIPO || (await identificadorDelEquipo());
  const hex = createHash('sha256').update(`bitsys|${id.trim().toUpperCase()}`).digest('hex').slice(0, 16).toUpperCase();
  return hex.match(/.{4}/g)!.join('-');
}

/** UUID que algunos fabricantes dejan sin configurar (igual en miles de PCs): no sirve para identificar. */
function uuidGenerico(uuid: string) {
  const u = uuid.toUpperCase();
  return u.length < 32 || /^[F-]+$/.test(u) || /^[0-]+$/.test(u) || u === '03000200-0400-0500-0006-000700080009';
}

async function identificadorDelEquipo(): Promise<string> {
  if (process.platform === 'win32') {
    const uuid = await uuidPlacaWindows();
    if (!uuidGenerico(uuid)) return `uuid:${uuid}`;
    // Placa sin UUID propio: identificador de la instalación de Windows.
    const { stdout } = await ejecutar('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { windowsHide: true, timeout: 15_000 });
    const guid = /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(stdout)?.[1];
    if (guid) return `guid:${guid}`;
    throw new Error('No se pudo leer el identificador del equipo');
  }
  // Linux (demo en el VPS)
  for (const archivo of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try {
      const id = (await readFile(archivo, 'utf8')).trim();
      if (id) return `machine-id:${id}`;
    } catch {
      /* probar el siguiente */
    }
  }
  throw new Error('No se pudo leer el identificador del equipo');
}

/** UUID de la placa (SMBIOS): primero con PowerShell; si falla, con wmic (Windows más antiguos). */
async function uuidPlacaWindows(): Promise<string> {
  try {
    const { stdout } = await ejecutar(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance -ClassName Win32_ComputerSystemProduct).UUID'],
      { windowsHide: true, timeout: 20_000 },
    );
    if (stdout.trim()) return stdout.trim();
  } catch {
    /* se prueba con wmic */
  }
  const { stdout } = await ejecutar('wmic', ['csproduct', 'get', 'uuid'], { windowsHide: true, timeout: 20_000 });
  const uuid = stdout.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[0-9A-F-]{32,}$/i.test(l));
  if (!uuid) throw new Error('No se pudo leer el UUID de la placa');
  return uuid;
}
