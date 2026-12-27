# Runs as postgres inside a networkless container. All data is ephemeral.
export PGHOST=/exercise PGUSER=postgres RECOVERY_ISOLATED=yes
cd /exercise
mkdir archive
initdb -D primary -A trust --no-locale >/dev/null
cat >> primary/postgresql.conf <<'CONF'
listen_addresses = ''
unix_socket_directories = '/exercise'
track_commit_timestamp = on
archive_mode = on
archive_command = 'test ! -f /exercise/archive/%f && cp %p /exercise/archive/%f'
archive_timeout = 60
CONF
pg_ctl -D primary -l primary.log -w start
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'CREATE TABLE synthetic (id int PRIMARY KEY); INSERT INTO synthetic VALUES (1)'
dump_database postgres /exercise/daily.dump
restore_database /exercise/daily.dump recovery_daily
test "$(psql -XAt -d recovery_daily -c 'SELECT sum(id) FROM synthetic')" = 1
echo 'Logical restore passed'
# Keep the verified backup separate from the cluster built after the outage.
pg_basebackup -D base -X stream --checkpoint=fast
pg_verifybackup base
sql() { psql -XAt -v ON_ERROR_STOP=1 -d postgres -c "$1"; }
uptime_seconds() { awk '{print $1}' /proc/uptime; }
sql 'INSERT INTO synthetic VALUES(2)'
commit_sql="SELECT (extract(epoch FROM pg_xact_commit_timestamp(xmin))*1000000)::bigint FROM synthetic WHERE id=2"
committed=$(sql "$commit_sql")
sql "SELECT pg_create_restore_point('lamma_checkpoint')" >/dev/null
sql 'INSERT INTO synthetic VALUES(4)'
segment=$(sql 'SELECT pg_walfile_name(pg_switch_wal())')
# Only completed archives survive the simulated primary failure.
tries=0
until test -f "primary/pg_wal/archive_status/$segment.done"; do
  tries=$((tries + 1))
  test "$tries" -lt 30 || exit 1
  sleep 1
done
start=$(uptime_seconds)
outage=$(sql 'SELECT (extract(epoch FROM clock_timestamp())*1000000)::bigint')
pg_ctl -D primary -m immediate -w stop
cp -a base recovery
cat >> recovery/postgresql.conf <<'CONF'
archive_mode = off
restore_command = 'cp /exercise/archive/%f %p'
recovery_target_name = 'lamma_checkpoint'
recovery_target_action = 'promote'
CONF
touch recovery/recovery.signal
pg_ctl -D recovery -l recovery.log -w start || { tail -8 recovery.log; exit 1; }
test "$(sql 'SELECT array_agg(id ORDER BY id) FROM synthetic')" = '{1,2}'
test "$(sql 'SELECT pg_is_in_recovery()')" = f
test "$(sql "$commit_sql")" = "$committed"
sql 'CREATE TABLE recovery_write_probe (id int PRIMARY KEY); INSERT INTO recovery_write_probe VALUES (1)'
test "$(sql 'SELECT count(*) FROM recovery_write_probe')" = 1
finish=$(uptime_seconds)
echo 'PITR passed including pre-target insert and excluding post-target insert'
echo "Recovered commit epoch_us=$committed outage epoch_us=$outage"
awk -v loss_us="$((outage - committed))" -v start="$start" -v finish="$finish" '
  BEGIN {
    elapsed = finish - start
    printf "Database RPO %.6f s (limit 900 s), RTO %.2f s (limit 14400 s)\n", loss_us/1000000, elapsed
    if (loss_us < 0 || loss_us > 900000000 || elapsed <= 0 || elapsed > 14400) exit 1
  }'
pg_ctl -D recovery -w stop
