CREATE TABLE "call_outcomes" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"disposition" text NOT NULL,
	"ptp_date" date,
	"ptp_amount_inr" integer,
	"csat" integer,
	"nps" integer,
	"sentiment" text DEFAULT 'neu' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"next_action" text DEFAULT '' NOT NULL,
	"persona_consistency" real
);
--> statement-breakpoint
CREATE TABLE "call_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"twilio_call_sid" text,
	"mode" text NOT NULL,
	"scenario_id" text NOT NULL,
	"persona_id" text NOT NULL,
	"customer_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"duration_s" integer,
	"end_reason" text,
	"handoff_chain" text[] DEFAULT '{}' NOT NULL,
	"caller_ip_hash" text,
	"identity_verified" boolean DEFAULT false NOT NULL,
	"language_final" text,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "call_sessions_twilio_call_sid_unique" UNIQUE("twilio_call_sid")
);
--> statement-breakpoint
CREATE TABLE "callbacks" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid,
	"customer_id" uuid,
	"scheduled_for" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compliance_flags" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"turn_idx" integer NOT NULL,
	"rule" text NOT NULL,
	"severity" text NOT NULL,
	"source" text DEFAULT 'agent' NOT NULL,
	"detail" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"preferred_language" text DEFAULT 'en-IN' NOT NULL,
	"phone_masked" text NOT NULL,
	"dob_year" integer NOT NULL,
	"mobile_last4" text NOT NULL,
	"segment" text NOT NULL,
	"risk_score" real DEFAULT 0.5 NOT NULL,
	"risk_band" text DEFAULT 'med' NOT NULL,
	"collections_paused" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_usage" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"ip_hash" text NOT NULL,
	"day" date NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"text_sessions" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"product" text NOT NULL,
	"account_last4" text NOT NULL,
	"principal_inr" integer NOT NULL,
	"outstanding_inr" integer NOT NULL,
	"emi_inr" integer NOT NULL,
	"emi_due_day" integer NOT NULL,
	"days_past_due" integer DEFAULT 0 NOT NULL,
	"last_bounce_date" date,
	"bounce_charge_inr" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"fd_maturity_date" date,
	"kyc_due_date" date
);
--> statement-breakpoint
CREATE TABLE "payment_links" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid,
	"loan_id" uuid,
	"amount_inr" integer NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promises_to_pay" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid,
	"loan_id" uuid,
	"promise_date" date NOT NULL,
	"amount_inr" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_cooldowns" (
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "provider_cooldowns_provider_model_pk" PRIMARY KEY("provider","model")
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid,
	"customer_id" uuid,
	"type" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turns" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"idx" integer NOT NULL,
	"role" text NOT NULL,
	"persona_id" text,
	"text" text DEFAULT '' NOT NULL,
	"tool_name" text,
	"tool_args" jsonb,
	"tool_result" jsonb,
	"tool_call_id" text,
	"interrupted" boolean DEFAULT false NOT NULL,
	"model" text,
	"fallback_used" boolean DEFAULT false NOT NULL,
	"t_prompt_ms" integer,
	"t_first_token_ms" integer,
	"t_total_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "call_outcomes" ADD CONSTRAINT "call_outcomes_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "callbacks" ADD CONSTRAINT "callbacks_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "callbacks" ADD CONSTRAINT "callbacks_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compliance_flags" ADD CONSTRAINT "compliance_flags_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promises_to_pay" ADD CONSTRAINT "promises_to_pay_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promises_to_pay" ADD CONSTRAINT "promises_to_pay_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "call_sessions_started_idx" ON "call_sessions" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "call_sessions_persona_idx" ON "call_sessions" USING btree ("persona_id");--> statement-breakpoint
CREATE UNIQUE INDEX "demo_usage_ip_day_idx" ON "demo_usage" USING btree ("ip_hash","day");--> statement-breakpoint
CREATE INDEX "turns_session_idx" ON "turns" USING btree ("session_id","idx");