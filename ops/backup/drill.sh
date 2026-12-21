# Runs as postgres inside a networkless container. All data is ephemeral.
export PGHOST=/exercise PGUSER=postgres RECOVERY_ISOLATED=yes
cd /exercise
mkdir archive
initdb -D primary -A trust --no-locale >/dev/null
cat >> primary/postgresql.conf <<'CONF'
listen_addresses = ''
unix_socket_directories = '/exercise'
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
pg_basebackup -D recovery -X stream --checkpoint=fast
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'INSERT INTO synthetic VALUES(2)'
psql -X -v ON_ERROR_STOP=1 -d postgres -c "SELECT pg_create_restore_point('lamma_checkpoint')"
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'INSERT INTO synthetic VALUES(4)'
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'SELECT pg_switch_wal()'
pg_ctl -D primary -w stop
cat >> recovery/postgresql.conf <<'CONF'
archive_mode = off
restore_command = 'cp /exercise/archive/%f %p'
recovery_target_name = 'lamma_checkpoint'
recovery_target_action = 'promote'
CONF
touch recovery/recovery.signal
pg_ctl -D recovery -l recovery.log -w start || { tail -8 recovery.log; exit 1; }
test "$(psql -XAt -d postgres -c 'SELECT sum(id) FROM synthetic')" = 3
test "$(psql -XAt -d postgres -c 'SELECT pg_is_in_recovery()')" = f
echo 'PITR passed including pre-target insert and excluding post-target insert'
pg_ctl -D recovery -w stop
