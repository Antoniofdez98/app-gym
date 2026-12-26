import { readEnv } from '../_shared/env.ts';
import { handle } from './handler.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

const env = {
  ...readEnv((name) => Deno.env.get(name)),
  repository: Deno.env.get('BACKUP_REPOSITORY_ID') ?? '',
  // La pone Supabase.
  databaseUrl: Deno.env.get('SUPABASE_DB_URL') ?? '',
};
Deno.serve((request) => handle(request, env));
