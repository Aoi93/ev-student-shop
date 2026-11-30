#!/usr/bin/env bash
# Đồng bộ thư mục site/ lên S3 và làm mới cache CloudFront.
set -euo pipefail
cd "$(dirname "$0")"
PROFILE="${AWS_PROFILE:-evshop}"
TF="${TERRAFORM:-terraform}"
BUCKET=$($TF -chdir=infra output -raw site_bucket)
DIST=$($TF -chdir=infra output -raw distribution_id)
aws s3 sync site/ "s3://$BUCKET/" --delete --profile "$PROFILE"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --profile "$PROFILE" --query 'Invalidation.Id' --output text
