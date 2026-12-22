CREATE TABLE "resume_compiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_id" uuid NOT NULL,
	"source_rev" integer NOT NULL,
	"compiler" text DEFAULT 'tectonic' NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"duration_ms" integer,
	"error_count" integer DEFAULT 0 NOT NULL,
	"warning_count" integer DEFAULT 0 NOT NULL,
	"diagnostics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"log" text DEFAULT '' NOT NULL,
	"synctex" jsonb,
	"pdf_data" "bytea",
	"pdf_size_bytes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resume_project_blobs" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resume_project_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_id" uuid NOT NULL,
	"path" text NOT NULL,
	"kind" text DEFAULT 'file' NOT NULL,
	"mime_type" text DEFAULT 'text/x-tex' NOT NULL,
	"text_content" text,
	"is_binary" boolean DEFAULT false NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resume_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_id" uuid NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT 'auto' NOT NULL,
	"source_rev" integer NOT NULL,
	"manifest" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "mode" text DEFAULT 'latex' NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "compiler" text DEFAULT 'tectonic' NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "main_file_path" text DEFAULT 'main.tex' NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "auto_compile" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "current_rev" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "resume_docs" ADD COLUMN "last_compile_id" uuid;--> statement-breakpoint
ALTER TABLE "resume_compiles" ADD CONSTRAINT "resume_compiles_doc_id_resume_docs_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."resume_docs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resume_project_blobs" ADD CONSTRAINT "resume_project_blobs_file_id_resume_project_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."resume_project_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resume_project_files" ADD CONSTRAINT "resume_project_files_doc_id_resume_docs_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."resume_docs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resume_versions" ADD CONSTRAINT "resume_versions_doc_id_resume_docs_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."resume_docs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "resume_compiles_doc_created_idx" ON "resume_compiles" USING btree ("doc_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "resume_project_files_doc_path_key" ON "resume_project_files" USING btree ("doc_id","path");--> statement-breakpoint
CREATE INDEX "resume_project_files_doc_idx" ON "resume_project_files" USING btree ("doc_id");--> statement-breakpoint
CREATE INDEX "resume_versions_doc_created_idx" ON "resume_versions" USING btree ("doc_id","created_at");