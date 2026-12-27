set -eu
umask 077
dump_database() {
  # The destination is an encrypted, isolated volume in operations.
  test ! -e "$2"
  pg_dump -Fc --no-owner --no-acl -d "$1" -f "$2.partial"
  pg_restore --list "$2.partial" >/dev/null
  mv "$2.partial" "$2"
}
restore_database() {
  # Refuse an existing target, a live endpoint or a restore over the original.
  case "$PGHOST" in /*) ;; *) return 2 ;; esac
  case "$2" in recovery_[a-z0-9_]*) ;; *) return 2 ;; esac
  test "${RECOVERY_ISOLATED:-}" = yes
  createdb -T template0 "$2"
  pg_restore --exit-on-error --single-transaction --no-owner --no-privileges -d "$2" "$1"
}
case "${1:-}" in
  dump) dump_database "$2" "$3" ;;
  restore) restore_database "$2" "$3" ;;
  drill) ;;
  *) exit 2 ;;
esac
