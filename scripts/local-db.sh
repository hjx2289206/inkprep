#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
umask 077
root="$(pwd -P)/data"
cluster="$root/pg"
export PGHOST="$root" PGUSER=inkprep PGPORT=55481 PGDATABASE=postgres
unset PGSERVICE PGSERVICEFILE PGHOSTADDR

if ! command -v pg_ctl >/dev/null; then
  echo '请安装 PostgreSQL 18 并将其 bin 目录加入 PATH。' >&2
  exit 1
fi

check_cluster() {
  local current
  current="$(psql -XAt -c 'show data_directory')"
  if [[ "$current" != "$cluster" ]]; then
    echo '连接的数据库不属于当前工作区，已停止操作。' >&2
    exit 1
  fi
}

case "${1:-start}" in
  start)
    if [[ ! -f "$cluster/PG_VERSION" ]]; then
      mkdir -p "$root"
      initdb -D "$cluster" -U inkprep --locale=C --encoding=UTF8 --auth-local=trust --auth-host=reject
    fi
    if ! pg_ctl -D "$cluster" status >/dev/null; then
      # 仅监听当前工作区 Unix 套接字。
      printf -v socket '%q' "$root"
      pg_ctl -D "$cluster" -l "$root/pg.log" -o "-p 55481 -k $socket -c unix_socket_permissions=0700 -c listen_addresses=''" -w start
    fi
    check_cluster
    for db in inkprep_dev inkprep_trial_local inkprep_test inkprep_e2e_test; do
      if [[ "$(psql -XAt -c "select 1 from pg_database where datname='$db'")" != 1 ]]; then
        createdb "$db"
      fi
    done
    echo 'InkPrep 本机数据库已就绪。'
    ;;
  stop)
    if pg_ctl -D "$cluster" status >/dev/null; then
      check_cluster
      pg_ctl -D "$cluster" -m fast -w stop
    fi
    ;;
  *) echo "用法：$0 start | stop" >&2; exit 1 ;;
esac
