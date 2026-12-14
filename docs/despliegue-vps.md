# Demo en el VPS (Ubuntu + Nginx + HTTPS)

El sistema corre igual que en la PC del cliente: **un solo proceso de Node** sirve la API,
el tiempo real (Socket.IO) y las pantallas. Nginx queda delante para el HTTPS.

## 1. Requisitos (una sola vez)

```bash
# Node 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx
sudo npm install -g npm@11
# Certificado gratuito
sudo apt install -y certbot python3-certbot-nginx
```

## 2. Código y compilación

```bash
sudo mkdir -p /opt/farmacia && sudo chown $USER /opt/farmacia
git clone -b v2-node-react <URL-DEL-REPO> /opt/farmacia
cd /opt/farmacia/frontend && npm ci && npm run build
cd /opt/farmacia/backend  && npm ci && npx prisma generate && npm run build
```

## 3. Configuración (`/opt/farmacia/backend/.env`)

```ini
PORT=3000
DATABASE_URL="file:./farmacia.db"
JWT_SECRET="<pega aquí: openssl rand -base64 48>"
SEED_ADMIN_PASSWORD="<contraseña inicial del admin de la demo>"
SWAGGER=false
# Detrás de Nginx: la IP real llega en X-Forwarded-For (límite de intentos del login)
TRUST_PROXY=true
RESPALDOS_DIR="./respaldos"
RESPALDOS_CONSERVAR=30
```

```bash
cd /opt/farmacia/backend && npm run preparar-base   # crea las tablas y los datos iniciales
cd /opt/farmacia/backend && npm run cargar-demo     # SOLO en la demo: 54 productos con lotes, clientes y vendedor/Vendedor123
```

## 4. Servicio (systemd)

`/etc/systemd/system/farmacia.service`:

```ini
[Unit]
Description=Sistema de Farmacia
After=network.target

[Service]
WorkingDirectory=/opt/farmacia/backend
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=3
User=www-data
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data /opt/farmacia/backend
sudo systemctl daemon-reload && sudo systemctl enable --now farmacia
curl http://localhost:3000/api/salud    # {"estado":"ok",...}
```

## 5. Nginx (con WebSockets para el tiempo real)

`/etc/nginx/sites-available/farmacia`:

```nginx
server {
    listen 80;
    server_name demo-farmacia.tudominio.com;

    client_max_body_size 5m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        # Tiempo real (Socket.IO)
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/farmacia /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d demo-farmacia.tudominio.com
```

## 6. Actualizar la demo

```bash
cd /opt/farmacia && git pull
cd frontend && npm ci && npm run build
cd ../backend && npm ci && npx prisma generate && npm run build && npm run preparar-base
sudo systemctl restart farmacia
```

## Por qué antes era lento y ahora no

- Un solo proceso de Node con SQLite en el mismo disco: no hay conexión de red a MySQL
  (ni la demora de resolución de nombres que suele tener `localhost` en PHP/MySQL).
- Las pantallas se descargan una vez y quedan en caché; luego solo viajan datos (JSON).
- El tiempo real usa una sola conexión WebSocket en lugar de recargar páginas.
