import type { MetadataRoute } from "next";
import { BASE_PATH } from "@/lib/base-path";
import { NOME_PRODUTO } from "@/lib/marca";

/** PWA: "Adicionar à tela de início" no Android/iPhone abre em tela cheia direto no painel. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOME_PRODUTO,
    short_name: "Minhas finanças",
    id: `${BASE_PATH}/painel`,
    start_url: `${BASE_PATH}/painel`,
    scope: `${BASE_PATH}/`,
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f172a",
    lang: "pt-BR",
  };
}
