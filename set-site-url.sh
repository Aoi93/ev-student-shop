#!/usr/bin/env bash
# Đổi địa chỉ gốc của site (canonical, og, sitemap, robots) và bật/tắt domain riêng.
# Ví dụ: ./set-site-url.sh https://xedientg.com
set -euo pipefail
cd "$(dirname "$0")"
NEW="${1:-}"
[[ "$NEW" =~ ^https://[a-z0-9.-]+(/[A-Za-z0-9._~/-]*)?$ ]] || { echo "Dùng: $0 https://ten-mien.com"; exit 1; }
NEW="${NEW%/}"
OLD="$(cat site-url.txt)"
[ "$OLD" = "$NEW" ] && { echo "Không đổi: $NEW"; exit 0; }
for f in site/index.html site/sitemap.xml site/robots.txt; do
  sed -i.bak "s|$OLD|$NEW|g" "$f" && rm -f "$f.bak"
done
sed -i.bak -E "s|<lastmod>[^<]*</lastmod>|<lastmod>$(date +%F)</lastmod>|" site/sitemap.xml && rm -f site/sitemap.xml.bak
echo "$NEW" > site-url.txt
host="${NEW#https://}"
if [[ "$host" == *"/"* || "$host" == *.github.io ]]; then
  rm -f site/CNAME   # đang dùng github.io, không cần CNAME
else
  echo "$host" > site/CNAME
fi
echo "Đã đổi $OLD -> $NEW"
echo "Nhớ cập nhật extra_origins trong infra/main.tf rồi chạy terraform apply (CORS cho Lambda)."
