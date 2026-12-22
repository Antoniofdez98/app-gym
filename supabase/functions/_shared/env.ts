/** Lo que necesitan las funciones. Las pruebas ponen su propio Stripe. */
export type Env = {
  supabaseUrl: string;
  secretKey: string;
  stripeKey: string;
  stripeUrl: string;
  webhookSecret: string;
  /** La dirección de la web, a la que vuelven las páginas de Stripe. */
  webUrl: string;
};

export function readEnv(get: (name: string) => string | undefined): Env {
  return {
    supabaseUrl: get('SUPABASE_URL') ?? '',
    // Supabase da las claves nuevas en un JSON; las instalaciones locales y las antiguas, sueltas.
    secretKey: JSON.parse(get('SUPABASE_SECRET_KEYS') || '{}').default
      ?? get('SUPABASE_SECRET_KEY') ?? get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    stripeKey: get('STRIPE_SECRET_KEY') ?? '',
    stripeUrl: get('STRIPE_API_URL') || 'https://api.stripe.com',
    webhookSecret: get('STRIPE_WEBHOOK_SECRET') ?? '',
    webUrl: (get('WEB_URL') ?? '').replace(/\/$/, ''),
  };
}
