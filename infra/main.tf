terraform {
  required_version = ">= 1.5"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.0" }
  }
}

provider "aws" {
  region  = var.region
  profile = var.aws_profile
  default_tags {
    tags = { project = "ev-student-shop" }
  }
}

variable "region" {
  type    = string
  default = "ap-southeast-1"
}

variable "aws_profile" {
  type    = string
  default = "evshop"
}

# Các origin được phép gọi Function URL (CORS). Thêm domain riêng vào đây khi có.
variable "extra_origins" {
  type    = list(string)
  default = ["https://aoi93.github.io"]
}

# Tên tham số SSM đã tạo sẵn bằng tay (không để token trong state).
variable "ssm_token_name" {
  type    = string
  default = "/evshop/zalo-bot-token"
}

variable "ssm_chat_id_name" {
  type    = string
  default = "/evshop/zalo-chat-id"
}

variable "budget_email" {
  type        = string
  default     = ""
  description = "Email nhận cảnh báo chi phí. Để trống thì không tạo budget."
}

data "aws_caller_identity" "me" {}

resource "aws_dynamodb_table" "leads" {
  name         = "evshop-leads"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }
}

data "archive_file" "lambda" {
  type        = "zip"
  source_file = "${path.module}/../backend/handler.mjs"
  output_path = "${path.module}/build/lambda.zip"
}

resource "aws_iam_role" "lambda" {
  name = "evshop-lead-lambda"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "lambda" {
  name = "evshop-lead-lambda"
  role = aws_iam_role.lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["dynamodb:PutItem"]
        Resource = aws_dynamodb_table.leads.arn
      },
      {
        Effect = "Allow"
        Action = ["ssm:GetParameter", "ssm:GetParameters"]
        Resource = [
          "arn:aws:ssm:${var.region}:${data.aws_caller_identity.me.account_id}:parameter${var.ssm_token_name}",
          "arn:aws:ssm:${var.region}:${data.aws_caller_identity.me.account_id}:parameter${var.ssm_chat_id_name}",
        ]
      },
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.lambda.arn}:*"
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "lambda" {
  name              = "/aws/lambda/evshop-lead"
  retention_in_days = 14
}

resource "aws_lambda_function" "lead" {
  function_name    = "evshop-lead"
  role             = aws_iam_role.lambda.arn
  runtime          = "nodejs22.x"
  handler          = "handler.handler"
  filename         = data.archive_file.lambda.output_path
  source_code_hash = data.archive_file.lambda.output_base64sha256
  architectures    = ["arm64"]
  memory_size      = 128
  timeout          = 10

  environment {
    variables = {
      TABLE_NAME  = aws_dynamodb_table.leads.name
      SSM_TOKEN   = var.ssm_token_name
      SSM_CHAT_ID = var.ssm_chat_id_name
    }
  }

  depends_on = [aws_cloudwatch_log_group.lambda]
}

resource "aws_lambda_function_url" "lead" {
  function_name      = aws_lambda_function.lead.function_name
  authorization_type = "NONE"

  cors {
    allow_origins = var.extra_origins
    allow_methods = ["POST"]
    allow_headers = ["content-type"]
    max_age       = 3600
  }
}

# Từ 10/2025, Function URL công khai cần thêm quyền InvokeFunction,
# giới hạn chỉ khi gọi qua Function URL.
resource "aws_lambda_permission" "invoke_via_url" {
  statement_id             = "FunctionURLInvokeAllowPublicAccess"
  action                   = "lambda:InvokeFunction"
  function_name            = aws_lambda_function.lead.function_name
  principal                = "*"
  invoked_via_function_url = true
}

resource "aws_budgets_budget" "monthly" {
  count        = var.budget_email == "" ? 0 : 1
  name         = "evshop-monthly"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_email]
  }
}

output "lead_endpoint" {
  value = aws_lambda_function_url.lead.function_url
}
