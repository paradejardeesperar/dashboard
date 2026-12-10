/* Datos publicos del proyecto de Supabase. La llave "anon"/"publishable" esta hecha para ir
   en el navegador: lo que protege tus datos es el login y las reglas RLS de la tabla, no esta llave.
   NUNCA pongas aqui la llave secreta (service_role / sb_secret_...). */
window.MESA_CONFIG = {
  url: "https://smcacexkrhadtdcaulif.supabase.co",
  anonKey: "sb_publishable_nIYOV4NajjpJwz_90NCtVg_FNK6el65",
  allowSignup: false   // true solo la primera vez, para crear tu usuario
};
