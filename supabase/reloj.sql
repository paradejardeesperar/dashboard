-- El reloj de los avisos y los precios. Se pega una vez en Supabase → SQL Editor → Run.
-- Cada 10 minutos la base le pide a la función mesa-avisos que mire si hay algo que hacer. La función decide sola:
-- se calla de noche, no repite avisos y solo busca precios con la bolsa abierta. No lleva claves ni datos.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'mesa-avisos',
  '*/10 * * * *',
  $$ select net.http_post(
       url := 'https://smcacexkrhadtdcaulif.supabase.co/functions/v1/mesa-avisos',
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ) $$
);

-- Para apagarlo: select cron.unschedule('mesa-avisos');
