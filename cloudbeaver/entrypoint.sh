#!/bin/sh
# Preconfigure the LevelUp Postgres connection, then start CloudBeaver.
# First workspace init copies conf/initial-data-sources.conf into the volume;
# later restarts keep existing workspace datasources.
set -e
cd /opt/cloudbeaver

json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g'
}

PG_USER=$(json_escape "${POSTGRES_USER:-levelup}")
PG_PASSWORD=$(json_escape "${POSTGRES_PASSWORD:-levelup}")
PG_DB=$(json_escape "${POSTGRES_DB:-levelup}")

cat > /opt/cloudbeaver/conf/initial-data-sources.conf <<EOF
{
  "folders": {},
  "connections": {
    "levelup-postgres": {
      "provider": "postgresql",
      "driver": "postgres-jdbc",
      "name": "LevelUp Postgres",
      "save-password": true,
      "configuration": {
        "host": "db",
        "port": "5432",
        "database": "${PG_DB}",
        "user": "${PG_USER}",
        "password": "${PG_PASSWORD}",
        "url": "jdbc:postgresql://db:5432/${PG_DB}",
        "type": "dev",
        "provider-properties": {
          "@dbeaver-show-non-default-db@": "true"
        }
      }
    }
  }
}
EOF

# CloudBeaver 25+/26 images use launch-product.sh (ENTRYPOINT). Older images used run-server.sh.
if [ -f ./launch-product.sh ]; then
  exec ./launch-product.sh
fi
if [ -f ./run-server.sh ]; then
  exec ./run-server.sh
fi
echo "CloudBeaver start script not found in /opt/cloudbeaver" >&2
ls -la /opt/cloudbeaver >&2
exit 127
