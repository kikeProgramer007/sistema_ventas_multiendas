#!/bin/sh
# Antes de arrancar aplica las migraciones pendientes y los datos iniciales (no duplica nada).
set -e
node dist/sistema/instalacion/preparar-base.js
exec "$@"
