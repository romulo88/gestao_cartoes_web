// Subcaminho onde o app é servido em produção ("/minhasfinancas"). Mesmo valor do `basePath`
// do next.config.ts, injetado em build via NEXT_PUBLIC_BASE_PATH (mesmo esquema do Commander,
// que usa "/commander"). Vazio em dev local.
// `next/link` e `next/navigation` já aplicam o prefixo sozinhos; fetch(), manifest e links
// montados à mão com window.location não - esses precisam usar esta constante.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
