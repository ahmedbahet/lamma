set -eu
: "${STORAGE_ENDPOINT:?private storage endpoint required}" "${STORAGE_BUCKET:?environment bucket required}"
case "$STORAGE_ENDPOINT" in https://*) ;; *) exit 2 ;; esac
aws --endpoint-url "$STORAGE_ENDPOINT" s3api put-bucket-versioning --bucket "$STORAGE_BUCKET" --versioning-configuration Status=Enabled
test "$(aws --endpoint-url "$STORAGE_ENDPOINT" s3api get-bucket-versioning --bucket "$STORAGE_BUCKET" --query Status --output text)" = Enabled
