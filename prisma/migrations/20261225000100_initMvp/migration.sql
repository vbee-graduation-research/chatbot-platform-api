BEGIN;

CREATE SCHEMA IF NOT EXISTS "app";
REVOKE ALL ON SCHEMA "app" FROM PUBLIC;

CREATE TYPE "app"."run_status" AS ENUM ('running', 'succeeded', 'failed');

CREATE TABLE "app"."workflows" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "current_revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflows_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflows_current_revision_positive" CHECK ("current_revision" > 0)
);

CREATE TABLE "app"."workflow_versions" (
    "id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_versions_revision_positive" CHECK ("revision" > 0),
    CONSTRAINT "workflow_versions_config_object" CHECK (jsonb_typeof("config") = 'object'),
    CONSTRAINT "workflow_versions_config_snapshot" CHECK (
        "config" ?& ARRAY['title', 'graph']
        AND jsonb_typeof("config" -> 'title') = 'string'
        AND jsonb_typeof("config" -> 'graph') = 'object'
    )
);

CREATE TABLE "app"."workflow_runs" (
    "id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" "app"."run_status" NOT NULL DEFAULT 'running',
    "input" JSONB NOT NULL,
    "output" JSONB,
    "error" JSONB,
    "trace" JSONB NOT NULL DEFAULT '[]',
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_runs_revision_positive" CHECK ("revision" > 0),
    CONSTRAINT "workflow_runs_input_object" CHECK (jsonb_typeof("input") = 'object'),
    CONSTRAINT "workflow_runs_trace_array" CHECK (jsonb_typeof("trace") = 'array'),
    CONSTRAINT "workflow_runs_lifecycle" CHECK (
        ("status" = 'running' AND "finished_at" IS NULL)
        OR ("status" IN ('succeeded', 'failed') AND "finished_at" IS NOT NULL)
    ),
    CONSTRAINT "workflow_runs_time_order" CHECK ("finished_at" >= "started_at"),
    CONSTRAINT "workflow_runs_failed_error" CHECK (
        "status" <> 'failed' OR ("error" IS NOT NULL AND "error" <> 'null'::jsonb)
    )
);

CREATE TABLE "app"."node_types" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "config_schema" JSONB NOT NULL,
    "default_config" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "node_types_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "node_types_version_positive" CHECK ("version" > 0),
    CONSTRAINT "node_types_type_not_blank" CHECK (length(btrim("type")) > 0),
    CONSTRAINT "node_types_name_not_blank" CHECK (length(btrim("name")) > 0),
    CONSTRAINT "node_types_schema_object" CHECK (jsonb_typeof("config_schema") = 'object'),
    CONSTRAINT "node_types_defaults_object" CHECK (jsonb_typeof("default_config") = 'object')
);

CREATE TABLE "app"."models" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "models_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "models_id_not_blank" CHECK (length(btrim("id")) > 0),
    CONSTRAINT "models_provider_not_blank" CHECK (length(btrim("provider")) > 0),
    CONSTRAINT "models_name_not_blank" CHECK (length(btrim("name")) > 0)
);

CREATE UNIQUE INDEX "workflow_versions_workflow_id_revision_key"
ON "app"."workflow_versions"("workflow_id", "revision");
CREATE INDEX "workflows_created_at_id_idx"
ON "app"."workflows"("created_at" DESC, "id" DESC);
CREATE INDEX "workflow_runs_workflow_id_started_at_id_idx"
ON "app"."workflow_runs"("workflow_id", "started_at" DESC, "id" DESC);
CREATE INDEX "workflow_runs_workflow_id_status_idx"
ON "app"."workflow_runs"("workflow_id", "status");
CREATE INDEX "workflow_runs_workflow_id_revision_idx"
ON "app"."workflow_runs"("workflow_id", "revision");
CREATE UNIQUE INDEX "node_types_type_version_key"
ON "app"."node_types"("type", "version");

ALTER TABLE "app"."workflow_versions"
ADD CONSTRAINT "workflow_versions_workflow_id_fkey"
FOREIGN KEY ("workflow_id") REFERENCES "app"."workflows"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "app"."workflow_runs"
ADD CONSTRAINT "workflow_runs_workflow_id_revision_fkey"
FOREIGN KEY ("workflow_id", "revision")
REFERENCES "app"."workflow_versions"("workflow_id", "revision")
ON DELETE CASCADE ON UPDATE RESTRICT;

COMMIT;
