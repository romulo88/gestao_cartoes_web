"use client";

import { useEffect, useRef } from "react";
import { renovarPeloAparelho, renovarSessao } from "./api";
import {
  aparelhoAtual,
  getSessaoSnapshot,
  guardarAcessoAte,
  guardarTokenRenovado,
  idadeDoTokenAtualMs,
  limparSessao,
  tokenAtual,
  VALIDADE_TOKEN_MS,
} from "./session";

/**
 * Sessão de 15 minutos de INATIVIDADE (mesmo controle do Commander/condomínio). O token do
 * servidor vale 15 minutos; enquanto a pessoa USA a tela, este hook renova. Só conta
 * atividade real (clique, tecla, toque, mouse, rolagem) - NÃO a simples existência de
 * chamadas de API, senão uma aba esquecida aberta nunca expiraria.
 *
 * Renova no máximo a cada `RENOVAR_APOS_MS` (não a cada clique): o prazo efetivo de
 * inatividade fica entre 12 e 15 minutos.
 */
const RENOVAR_APOS_MS = 3 * 60_000;
const VERIFICAR_A_CADA_MS = 30_000;

let renovando = false;

/** Renova o token se ele já tem `RENOVAR_APOS_MS` de idade. Falha silenciosa: se foi
 * expiração, a resposta 401 já derrubou a sessão em `api.ts`. */
async function renovarSessaoSeVelha(): Promise<void> {
  const idade = idadeDoTokenAtualMs();
  if (idade === null || idade < RENOVAR_APOS_MS || renovando) return;
  renovando = true;
  try {
    const sessao = getSessaoSnapshot();
    if (!sessao) return;
    const r = await renovarSessao(tokenAtual(sessao.token));
    guardarTokenRenovado(r.token);
    guardarAcessoAte(r.acessoAte);
  } catch {
    /* ver comentário acima */
  } finally {
    renovando = false;
  }
}

const EVENTOS_DE_ATIVIDADE = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel", "scroll"] as const;

/** Montado no `AppShell` (que envolve toda tela logada). Derruba a sessão quando o token passa
 * de 15 minutos sem renovar, e renova enquanto houver atividade. */
export function useRenovacaoSessao(): void {
  const ultimaAtividade = useRef(0);

  useEffect(() => {
    // Abrir/navegar para uma tela já conta como atividade (o AppShell remonta a cada navegação).
    ultimaAtividade.current = Date.now();
    const marcar = () => {
      ultimaAtividade.current = Date.now();
    };
    for (const evento of EVENTOS_DE_ATIVIDADE) {
      window.addEventListener(evento, marcar, { passive: true, capture: true });
    }

    function verificar() {
      const idade = idadeDoTokenAtualMs();
      if (idade === null) return;
      if (idade >= VALIDADE_TOKEN_MS) {
        // "Manter conectado": troca o token de aparelho por um novo em vez de deslogar.
        // Só desloga se o servidor recusar o aparelho (desconectado/vencido); sem rede, espera.
        if (aparelhoAtual()) {
          void renovarPeloAparelho().then((r) => {
            if (r === "recusado") limparSessao();
          });
        } else {
          limparSessao();
        }
        return;
      }
      // Houve atividade DEPOIS de o token atual ter sido obtido?
      if (Date.now() - ultimaAtividade.current < idade) void renovarSessaoSeVelha();
    }

    verificar();
    const intervalo = setInterval(verificar, VERIFICAR_A_CADA_MS);
    // Celular/aba em segundo plano: timers ficam parados - confere assim que a tela volta.
    const aoVoltar = () => {
      if (document.visibilityState === "visible") verificar();
    };
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      for (const evento of EVENTOS_DE_ATIVIDADE) {
        window.removeEventListener(evento, marcar, { capture: true });
      }
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);
}
