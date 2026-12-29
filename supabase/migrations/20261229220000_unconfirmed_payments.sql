-- Un gimnasio desconecta su cuenta de Stripe con pagos en curso.
--
--   * De esa cuenta ya no llega nada: un pago «en curso» se quedaba así para siempre. La tarifa no salía
--     como pendiente (`is_owed`), y la app no dejaba anotar que se había cobrado de otra forma.
--   * Ahora pasa a «unknown»: puede que el banco lo cobre y puede que no. No se da por rechazado. La tarifa
--     sigue valiendo y sale como pendiente, para que el gimnasio lo mire en su Stripe y lo anote.
alter table public.payments drop constraint payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('processing', 'paid', 'failed', 'refunded', 'disputed', 'unknown'));

create or replace function public.stripe_disconnect(p_account text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_gym uuid := private.gym_of_account(p_account);
  v_sub uuid;
begin
  update public.gyms set online_payments = false where id = v_gym;
  for v_sub in
    update public.subscriptions set status = 'disconnected' where gym_id = v_gym and private.is_live(status) returning id
  loop
    perform private.settle_subscription(v_sub);
  end loop;
  -- Después de lo anterior, que retira las tarifas sin pagar salvo las que tienen un pago en curso.
  update public.payments set status = 'unknown' where gym_id = v_gym and status = 'processing';
  delete from public.payment_customers where private.gym_of_profile(profile_id) = v_gym;
  delete from public.gym_payment_accounts where gym_id = v_gym;
end;
$$;

-- Los que ya se hubieran quedado así.
update public.payments p set status = 'unknown'
where status = 'processing' and not exists (select 1 from public.gym_payment_accounts a where a.gym_id = p.gym_id);
