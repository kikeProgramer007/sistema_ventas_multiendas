# Publicar en multirubros.bitsys.com.bo (VPS Contabo, Docker + Nginx)

Puerto elegido: **3010** (libres en tu VPS: no lo usan 3001-3003, 4000, 4010, 5050 ni 8081-8084).
Verifícalo antes: `ss -ltnp | grep 3010` no debe mostrar nada.

## 0. DNS (una sola vez)
En el panel del dominio crea un registro **A**: `multirubros` → IP del VPS (la misma que `bitsys.com.bo`).
Comprueba: `dig +short multirubros.bitsys.com.bo` debe devolver la IP del VPS.

## 1. Clonar main
```bash
cd /opt/projects
git clone https://github.com/kikeProgramer007/sistema_ventas_multiendas.git pos_multitiendas
cd pos_multitiendas
```

## 2. Configuración
```bash
cp .env.example .env
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" .env
sed -i "s|^LICENCIA_EQUIPO=.*|LICENCIA_EQUIPO=$(cat /proc/sys/kernel/random/uuid)|" .env
nano .env        # pon SEED_ADMIN_PASSWORD
mkdir -p datos && chown 1000:1000 datos   # el contenedor corre como usuario node (uid 1000)
```

## 3. Construir y levantar
```bash
docker compose up -d --build
docker compose logs -f --tail=50     # Ctrl+C para salir
curl http://127.0.0.1:3010/api/salud   # {"estado":"ok",...}
```

## 4. Crear la tienda y el administrador
El registro desde el navegador solo funciona desde localhost en la PC del cliente, así que en el VPS se hace con el script:
```bash
echo '{"rubro":"REPUESTOS","tienda":"Multirubros Demo","nombre":"Administrador","usuario":"admin","clave":"CAMBIA-ESTA-CLAVE","direccion":"Santa Cruz","telefono":"","nit":""}' \
  | docker compose exec -T app npm run -s crear-tienda
```
`rubro` puede ser `REPUESTOS` o `FARMACIA`. Clave mínima 8 caracteres.

## 5. Nginx (solo en bitsys.com.bo)
```bash
cp /etc/nginx/sites-available/bitsys.com.bo /etc/nginx/sites-available/bitsys.com.bo.bak-$(date +%F)
cat deploy/nginx-multirubros.conf >> /etc/nginx/sites-available/bitsys.com.bo
nginx -t && systemctl reload nginx
```

## 6. HTTPS
```bash
certbot --nginx -d multirubros.bitsys.com.bo
nginx -t && systemctl reload nginx
```
Abre https://multirubros.bitsys.com.bo

## Actualizar después de cada cambio en main
```bash
cd /opt/projects/pos_multitiendas
cp datos/tienda.db datos/tienda.db.antes-$(date +%F-%H%M)
git pull
docker compose up -d --build     # al arrancar aplica las migraciones pendientes
docker image prune -f
```

## Datos
- Base: `/opt/projects/pos_multitiendas/datos/tienda.db`
- Respaldos automáticos: `/opt/projects/pos_multitiendas/datos/respaldos/`
